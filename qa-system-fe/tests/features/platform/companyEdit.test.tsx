// @vitest-environment jsdom
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { RequirePermission } from '@/app/auth';
import type { Company } from '@/domain/schemas';
import { CompaniesPage } from '@/features/platform/CompaniesPage';
import { CompanyEditPage } from '@/features/platform/CompanyEditPage';
import { adwia } from '../../domain/fixtures';
import { renderFeature, userWith } from '../settings/harness';

// Plain recorder (not vi.fn): vitest would report the rejected promises of vi.fn() mocks as unhandled.
const rec = vi.hoisted(() => ({ saves: [] as Company[] }));
vi.mock('@/data/hooks', () => ({
  useCompany: () => ({ data: (globalThis as { __c?: Company }).__c, isPending: false, isError: false, error: null, refetch: () => Promise.resolve() }),
  useSaveCompany: () => ({ isPending: false, mutateAsync: (c: Company) => { rec.saves.push(c); return Promise.resolve(c); } }),
  useConsignments: () => ({ data: [], isPending: false, isError: false, error: null }),
  usePlatform: () => ({
    data: {
      revision: 1, users: [],
      companies: [{ id: 'adwia', name: 'ADWIA Pharmaceuticals', shortName: 'ADWIA', primaryColor: '#2F6FED', logoDataUrl: null, active: true }],
    },
    isPending: false, isError: false, error: null, refetch: () => Promise.resolve(),
  }),
}));

beforeEach(() => {
  rec.saves = [];
  (globalThis as { __c?: Company }).__c = adwia;
});

const openEdit = () => renderFeature(<CompanyEditPage />, { path: '/platform/companies/adwia/edit', mount: '/platform/companies/:companyId/edit', user: userWith('ADMIN') });

describe('BR-032 / F13: edit a company from the platform', () => {
  it('the Edit action is on every company and only platform admins reach the page', () => {
    const first = renderFeature(<RequirePermission perm="platform.manage"><CompaniesPage /></RequirePermission>, { path: '/platform/companies', mount: '/platform/*', user: userWith('ADMIN') });
    const links = screen.getAllByRole('link', { name: /^Edit: / });
    expect(links.length).toBeGreaterThan(0);
    expect(links[0]).toHaveAttribute('href', '/platform/companies/adwia/edit');
    first.unmount();
    renderFeature(<RequirePermission perm="platform.manage"><CompaniesPage /></RequirePermission>, { path: '/platform/companies', mount: '/platform/*', user: userWith('QA_MANAGER') });
    expect(screen.queryByRole('link', { name: /^Edit: / })).toBeNull();
  });

  it('shows the company id read-only with the data-folder note, and the template link', () => {
    openEdit();
    expect(screen.getByTestId('company-id')).toHaveTextContent('adwia');
    expect(screen.getAllByText(/names the data folder and cannot be changed/i).length).toBeGreaterThan(0);
    expect(screen.getByRole('link', { name: /Open the template editor/ })).toHaveAttribute('href', '/c/adwia/settings/template');
    const idInput = screen.getAllByDisplayValue('adwia').find((e) => e.tagName === 'INPUT')!;
    expect(idInput).toBeDisabled();
  });

  it('saves name and department changes through useSaveCompany', async () => {
    openEdit();
    const panel = within(screen.getByRole('tabpanel', { name: 'Details' }));
    fireEvent.change(panel.getByLabelText(/^Company name/), { target: { value: 'ADWIA Pharma Ltd' } });
    fireEvent.change(panel.getByLabelText(/^Department/), { target: { value: 'Quality Control' } });
    fireEvent.click(panel.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(rec.saves).toHaveLength(1));
    expect(rec.saves[0]).toMatchObject({ id: 'adwia', name: 'ADWIA Pharma Ltd', department: 'Quality Control' });
  });

  it('Save stays disabled until something changes', () => {
    openEdit();
    expect(within(screen.getByRole('tabpanel', { name: 'Details' })).getByRole('button', { name: 'Save changes' })).toBeDisabled();
  });

  it('deactivating asks for confirmation first', async () => {
    openEdit();
    fireEvent.click(screen.getByLabelText(/^Company is active/));
    expect(await screen.findByText(/Users of this company can no longer open it/)).toBeInTheDocument();
    expect(rec.saves).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: 'Deactivate' }));
    await waitFor(() => expect(rec.saves).toHaveLength(1));
    expect(rec.saves[0]).toMatchObject({ id: 'adwia', active: false });
  });
});
