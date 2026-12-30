// @vitest-environment jsdom
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { exportFileName, parseBundle } from '@/features/settings/lib';
import { adwia, adwiaSuppliers } from '../../domain/fixtures';
import { renderFeature } from './harness';

const hooks = vi.hoisted(() => ({ importFn: vi.fn(), resetFn: vi.fn(), exportFn: vi.fn(), hasSeed: true }));
const q = (data: unknown) => ({ data, isPending: false, isError: false, error: null, refetch: vi.fn() });
vi.mock('@/data/hooks', () => ({
  useCompany: () => q(adwia),
  useSaveCompany: () => ({ mutateAsync: vi.fn(), isPending: false }),
  usePlatform: () => q({ revision: 1, users: [], companies: [{ id: 'adwia', name: 'A', shortName: 'A', primaryColor: '#2F6FED', logoDataUrl: null, active: true, hasSeed: hooks.hasSeed }] }),
  useConsignments: () => q([]),
  useSuppliers: () => q(adwiaSuppliers.slice(0, 3)),
  useEvaluations: () => q([]),
  useRepeatGroups: () => q([]),
  useExportCompany: () => ({ mutateAsync: hooks.exportFn, isPending: false }),
  useImportCompany: () => ({ mutateAsync: hooks.importFn, isPending: false }),
  useResetCompany: () => ({ mutateAsync: hooks.resetFn, isPending: false }),
}));

const doc = { revision: 3 };
const bundle = (over: Record<string, unknown> = {}) => ({
  format: 'spell-qa-company-bundle', version: 1, exportedAt: '2026-12-30T10:00:00.000Z',
  company: { ...doc, company: adwia },
  consignments: { ...doc, items: [] }, suppliers: { ...doc, items: adwiaSuppliers.slice(0, 2) },
  evaluations: { ...doc, items: [] }, repeatGroups: { ...doc, items: [] }, ...over,
});
const file = (content: unknown, name = 'b.json') => new File([typeof content === 'string' ? content : JSON.stringify(content)], name, { type: 'application/json' });
const withText = (f: File) => Object.assign(f, { text: () => Promise.resolve(f.size >= 0 ? (f as unknown as { _t: string })._t : '') });
const pick = (content: unknown) => {
  const f = file(content);
  (f as unknown as { _t: string })._t = typeof content === 'string' ? content : JSON.stringify(content);
  return withText(f);
};

beforeEach(() => {
  hooks.importFn.mockReset().mockResolvedValue({ ok: true });
  hooks.resetFn.mockReset().mockResolvedValue({ ok: true });
  hooks.hasSeed = true;
});

describe('QA-19: import bundle validation (pure)', () => {
  it('rejects non-JSON, schema violations and another company\'s bundle', () => {
    expect(parseBundle('not json', 'adwia')).toMatchObject({ ok: false, reason: 'JSON' });
    expect(parseBundle(JSON.stringify({ format: 'x' }), 'adwia')).toMatchObject({ ok: false, reason: 'SCHEMA' });
    expect(parseBundle(JSON.stringify(bundle({ consignments: { revision: 1, items: [{ id: 1 }] } })), 'adwia')).toMatchObject({ ok: false, reason: 'SCHEMA' });
    expect(parseBundle(JSON.stringify(bundle()), 'nova-labs')).toMatchObject({ ok: false, reason: 'OTHER_COMPANY' });
    expect(parseBundle(JSON.stringify(bundle()), 'adwia')).toMatchObject({ ok: true });
  });
  it('names the export file <companyId>-YYYYMMDD.json', () => {
    expect(exportFileName('adwia', new Date(2026, 11, 5))).toBe('adwia-20261205.json');
  });
});

async function openData() {
  const { routes } = await import('@/features/settings/routes');
  renderFeature(routes, { path: '/c/adwia/settings/data' });
  return screen.findByTestId('data-folder');
}

describe('settings Data page', () => {
  it('shows the data folder and rejects an invalid bundle without calling import', async () => {
    expect(await openData()).toHaveTextContent('data/companies/adwia/');
    fireEvent.change(screen.getByTestId('bundle-input'), { target: { files: [pick({ format: 'nope' })] } });
    expect(await screen.findByTestId('bundle-rejected')).toHaveTextContent('Nothing was changed');
    expect(hooks.importFn).not.toHaveBeenCalled();
    expect(screen.queryByTestId('bundle-preview')).toBeNull();
  });

  it('previews counts, asks for confirmation, then imports', async () => {
    await openData();
    fireEvent.change(screen.getByTestId('bundle-input'), { target: { files: [pick(bundle())] } });
    const preview = await screen.findByTestId('bundle-preview');
    expect(within(preview).getByTestId('count-suppliers')).toHaveTextContent('2');
    fireEvent.click(within(preview).getByRole('button', { name: 'Replace company data' }));
    expect(hooks.importFn).not.toHaveBeenCalled();
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Replace company data' }));
    await waitFor(() => expect(hooks.importFn).toHaveBeenCalledTimes(1));
    expect(hooks.importFn.mock.calls[0]![0].company.company.id).toBe('adwia');
  });

  it('reset needs a confirmation and exists only when the company has a seed', async () => {
    await openData();
    fireEvent.click(screen.getByRole('button', { name: 'Reset to seed' }));
    expect(hooks.resetFn).not.toHaveBeenCalled();
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Reset to seed' }));
    await waitFor(() => expect(hooks.resetFn).toHaveBeenCalled());
  });

  it('hides reset when there is no seed', async () => {
    hooks.hasSeed = false;
    await openData();
    expect(screen.queryByRole('button', { name: 'Reset to seed' })).toBeNull();
  });
});
