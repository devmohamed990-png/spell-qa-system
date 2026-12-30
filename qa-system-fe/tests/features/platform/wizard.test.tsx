// @vitest-environment jsdom
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { buildBody, suggestSlug, validateSlug, type WizardDraft } from '@/features/platform/lib';
import { libraryTemplate } from '@/domain/templates/library';
import { createCompanyBodySchema } from '@/domain/schemas';
import { renderFeature, userWith } from '../settings/harness';

const hooks = vi.hoisted(() => ({ create: vi.fn() }));
vi.mock('@/data/hooks', () => ({
  usePlatform: () => ({
    data: {
      revision: 1,
      companies: [{ id: 'adwia', name: 'ADWIA', shortName: 'A', primaryColor: '#2F6FED', logoDataUrl: null, active: true }],
      users: [{ id: 'u-nadia', name: 'Nadia', title: 'QA Manager', platformAdmin: false, memberships: [{ companyId: 'adwia', role: 'QA_MANAGER' }] }],
    },
    isPending: false, isError: false, error: null, refetch: vi.fn(),
  }),
  useCreateCompany: () => ({ mutateAsync: hooks.create, isPending: false }),
}));

describe('QA-28: company id slug', () => {
  it('validates the pattern and uniqueness', () => {
    expect(validateSlug('', [])).toBe('REQUIRED');
    expect(validateSlug('a', [])).toBe('INVALID');
    expect(validateSlug('Acme', [])).toBe('INVALID');
    expect(validateSlug('acme labs', [])).toBe('INVALID');
    expect(validateSlug('x'.repeat(41), [])).toBe('INVALID');
    expect(validateSlug('acme-2', ['acme-2'])).toBe('TAKEN');
    expect(validateSlug('acme-2', ['adwia'])).toBeNull();
  });
  it('suggests an id from the name', () => {
    expect(suggestSlug('Acme Pharma (Egypt) Ltd.')).toBe('acme-pharma-egypt-ltd');
    expect(suggestSlug('شركة')).toBe('');
  });
});

const draft = (): WizardDraft => ({
  name: ' Acme Labs ', shortName: 'Acme', id: 'acme-labs', idTouched: false, department: 'QA', qcNoPattern: 'QC {n}/{yy}', expiryWarningDays: 90,
  logoDataUrl: null, primaryColor: '#1D5FB5', libraryId: 'BLANK', template: libraryTemplate('BLANK'),
  forms: { consignment: { title: 'C', code: 'C-1', issueNo: '1', issueDate: '2026-01-01' }, performance: { title: 'P', code: 'P-1', issueNo: '1', issueDate: '2026-01-01' } },
  members: [
    { userId: 'u-nadia', role: 'VIEWER' },
    { userId: 'u-new', role: 'QA_MANAGER', newUser: { id: 'u-new', username: 'new.one', name: 'New One', title: 'QA', platformAdmin: false, active: true, memberships: [] } },
  ],
});

describe('create-company body', () => {
  it('matches the server schema: memberships for all, newUsers only for created users', () => {
    const body = buildBody(draft(), new Date('2026-12-30T00:00:00Z'));
    expect(createCompanyBodySchema.safeParse(body).success).toBe(true);
    expect(body.company.name).toBe('Acme Labs');
    expect(body.company.templates).toHaveLength(1);
    expect(body.company.activeTemplateVersion).toBe(1);
    expect(body.memberships).toEqual([{ userId: 'u-nadia', role: 'VIEWER' }, { userId: 'u-new', role: 'QA_MANAGER' }]);
    expect(body.newUsers.map((u) => u.id)).toEqual(['u-new']);
  });
});

describe('new company wizard', () => {
  beforeEach(() => hooks.create.mockReset().mockResolvedValue({ id: 'acme', name: 'Acme' }));
  const open = async () => {
    const { routes } = await import('@/features/platform/routes');
    renderFeature(routes, { path: '/platform/companies/new', mount: '/platform/*', user: userWith('ADMIN') });
    return screen.findByTestId('wiz-name');
  };

  it('generates the id from the name and blocks Next for a taken or invalid id', async () => {
    const name = await open();
    fireEvent.change(name, { target: { value: 'Acme Labs' } });
    expect(screen.getByTestId('wiz-id')).toHaveValue('acme-labs');
    fireEvent.change(screen.getByTestId('wiz-short'), { target: { value: 'Acme' } });
    expect(screen.getByRole('button', { name: /Next/ })).toBeEnabled();

    fireEvent.change(screen.getByTestId('wiz-id'), { target: { value: 'adwia' } });
    expect(screen.getByText('A company with this id already exists.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Next/ })).toBeDisabled();

    fireEvent.change(screen.getByTestId('wiz-id'), { target: { value: 'Bad Id' } });
    expect(screen.getByText(/lowercase letters, digits and dashes/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Next/ })).toBeDisabled();
  });

  it('walks all steps, shows the review and creates the company', async () => {
    const name = await open();
    fireEvent.change(name, { target: { value: 'Acme Labs' } });
    fireEvent.change(screen.getByTestId('wiz-short'), { target: { value: 'Acme' } });
    const next = () => fireEvent.click(screen.getByRole('button', { name: /Next/ }));
    next(); // branding
    expect(await screen.findByTestId('brand-preview')).toBeInTheDocument();
    next(); // template
    expect(await screen.findByTestId('template-valid')).toBeInTheDocument();
    next(); // forms
    next(); // users
    expect(await screen.findByText('Add an existing user')).toBeInTheDocument();
    next(); // review
    expect(await screen.findByTestId('wizard-review')).toHaveTextContent('data/companies/acme-labs/');
    fireEvent.click(screen.getByRole('button', { name: 'Create company' }));
    await waitFor(() => expect(hooks.create).toHaveBeenCalledTimes(1));
    expect(hooks.create.mock.calls[0]![0].company.id).toBe('acme-labs');
  });
});
