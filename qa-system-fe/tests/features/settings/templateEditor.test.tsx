// @vitest-environment jsdom
import { useState } from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import '@/i18n';
import type { EvaluationTemplate } from '@/domain/schemas';
import { libraryTemplate } from '@/domain/templates/library';
import { applyTemplateEdit } from '@/domain/templateValidation';
import { TemplateEditor } from '@/features/settings/TemplateEditor';
import { bandTable, leavesNoManager, moveItem, templateProblems } from '@/features/settings/lib';
import { adwia, mkLot } from '../../domain/fixtures';
import { ok, renderFeature, userWith } from './harness';

const hooks = vi.hoisted(() => ({ company: null as unknown, lots: [] as unknown[], save: vi.fn() }));
vi.mock('@/data/hooks', () => ({
  useCompany: () => ({ data: hooks.company, isPending: false, isError: false, error: null, refetch: vi.fn() }),
  useSaveCompany: () => ({ mutateAsync: hooks.save, isPending: false }),
  useConsignments: () => ({ data: hooks.lots, isPending: false, isError: false, error: null, refetch: vi.fn() }),
}));


function Host({ initial }: { initial: EvaluationTemplate }) {
  const [t, setT] = useState(initial);
  return <TemplateEditor value={t} onChange={setT} />;
}

describe('QA-27: template validation in the editor', () => {
  it('the library templates are valid and show the valid message with max points', () => {
    render(<Host initial={libraryTemplate('PHARMA_RM_STANDARD_100')} />);
    expect(screen.getByTestId('template-valid')).toBeInTheDocument();
    expect(screen.getByTestId('max-points')).toHaveTextContent('100');
  });

  it('a zero weight is flagged live and an option above the weight is out of range', () => {
    render(<Host initial={libraryTemplate('BLANK')} />);
    fireEvent.change(screen.getByTestId('criterion-0-weight'), { target: { value: '0' } });
    const list = screen.getByTestId('template-problems');
    expect(within(list).getAllByRole('listitem').map((li) => li.getAttribute('data-code'))).toEqual(expect.arrayContaining(['WEIGHT_NOT_POSITIVE', 'OPTION_OUT_OF_RANGE']));
    fireEvent.change(screen.getByTestId('criterion-0-weight'), { target: { value: '100' } });
    expect(screen.getByTestId('template-valid')).toBeInTheDocument();
  });

  it('adding a band that duplicates a minimum, and an empty label, are reported', () => {
    render(<Host initial={libraryTemplate('BLANK')} />);
    fireEvent.click(screen.getByRole('button', { name: 'Add band' }));
    const codes = () => within(screen.getByTestId('template-problems')).getAllByRole('listitem').map((li) => li.getAttribute('data-code'));
    expect(codes()).toEqual(expect.arrayContaining(['BANDS_DUPLICATE_MIN', 'LABEL_EMPTY']));
  });

  it('removing the linked option clears the decision link instead of leaving it dangling', () => {
    render(<Host initial={libraryTemplate('BLANK')} />);
    fireEvent.click(screen.getByRole('button', { name: /^Remove: Pass/ }));
    expect(screen.queryByTestId('template-problems')?.querySelector('[data-code="BAD_DECISION_LINK"]') ?? null).toBeNull();
  });

  it('templateProblems reports every QA-27 rule', () => {
    const t = libraryTemplate('BLANK');
    t.criteria = [];
    t.decisions = [];
    t.bands = [];
    expect(templateProblems(t).map((p) => p.code)).toEqual(expect.arrayContaining(['NO_CRITERIA', 'NO_DECISIONS', 'BANDS_EMPTY']));
    const noZero = libraryTemplate('BLANK');
    noZero.bands = noZero.bands.filter((b) => b.minPercent > 0);
    expect(templateProblems(noZero).map((p) => p.code)).toContain('NO_ZERO_BAND');
  });

  it('bandTable gives high-to-low ranges and moveItem reorders', () => {
    const rows = bandTable(libraryTemplate('PHARMA_RM_STANDARD_100'));
    expect(rows.map((r) => [r.from, r.to])).toEqual([[80, null], [60, 80], [0, 60]]);
    expect(moveItem([1, 2, 3], 0, 1)).toEqual([2, 1, 3]);
    expect(moveItem([1, 2, 3], 0, -1)).toEqual([1, 2, 3]);
  });
});

describe('QA-22: saving a template creates a new version when scored consignments exist', () => {
  const edited = () => {
    const t = structuredClone(adwia.templates[0]!);
    t.criteria[0]!.label = { en: 'Delivery time', ar: 'وقت التسليم' };
    return t;
  };
  it('domain: bump when lots use the active version, in place otherwise', () => {
    const bumped = applyTemplateEdit(adwia, edited(), [mkLot({ templateVersion: 1 })]);
    expect(bumped.activeTemplateVersion).toBe(2);
    expect(bumped.templates).toHaveLength(2);
    const inPlace = applyTemplateEdit(adwia, edited(), []);
    expect(inPlace.activeTemplateVersion).toBe(1);
    expect(inPlace.templates).toHaveLength(1);
  });

  it('Template page: shows the version notice and saves a new active version', async () => {
    const { routes } = await import('@/features/settings/routes');
    hooks.company = adwia;
    hooks.lots = [mkLot({ templateVersion: 1 })];
    hooks.save.mockImplementation(async (c: unknown) => c);
    renderFeature(routes, { path: '/c/adwia/settings/template' });
    fireEvent.change(await screen.findByTestId('criterion-0-label-en'), { target: { value: 'Delivery time' } });
    expect(screen.getByTestId('version-bump')).toHaveTextContent('version 2');
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await vi.waitFor(() => expect(hooks.save).toHaveBeenCalled());
    const saved = hooks.save.mock.calls[0]![0] as typeof adwia;
    expect(saved.activeTemplateVersion).toBe(2);
    expect(saved.templates.map((t) => t.version)).toEqual([1, 2]);
    expect(saved.templates[0]!.criteria[0]!.label.en).toBe('Delivery');
    void ok;
  });

  it('a viewer sees the editor disabled and no save bar', async () => {
    const { routes } = await import('@/features/settings/routes');
    hooks.company = adwia;
    hooks.lots = [];
    renderFeature(routes, { path: '/c/adwia/settings/template', user: userWith('VIEWER') });
    expect(await screen.findByTestId('view-only')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save changes' })).toBeNull();
    expect(screen.getByTestId('criterion-0-weight')).toBeDisabled();
  });
});

describe('last QA_MANAGER rule (helper)', () => {
  const u = (id: string, role: 'QA_MANAGER' | 'VIEWER') => ({ id, name: id, title: '', username: 'u', active: true, platformAdmin: false, memberships: [{ companyId: 'adwia', role }] });
  it('refuses to remove or demote the only manager but allows it when another exists', () => {
    const one = [u('a', 'QA_MANAGER'), u('b', 'VIEWER')];
    expect(leavesNoManager(one, 'adwia', { userId: 'a', role: null })).toBe(true);
    expect(leavesNoManager(one, 'adwia', { userId: 'a', role: 'VIEWER' })).toBe(true);
    expect(leavesNoManager(one, 'adwia', { userId: 'b', role: null })).toBe(false);
    const two = [u('a', 'QA_MANAGER'), u('c', 'QA_MANAGER')];
    expect(leavesNoManager(two, 'adwia', { userId: 'a', role: null })).toBe(false);
  });
});
