// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SupplierDetailPage } from '@/features/suppliers/SupplierDetailPage';
import { SuppliersListPage } from '@/features/suppliers/SuppliersListPage';
import { adwia, adwiaConsignments, adwiaSuppliers } from '../../domain/fixtures';
import { renderAt, state } from './harness';

vi.mock('@/data/hooks', async () => (await import('./harness')).hooksMock);
vi.mock('@/data/hooks/collection', async () => (await import('./harness')).collectionMock);
vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });

describe('Suppliers list', () => {
  beforeEach(() => {
    state.company = adwia;
    state.consignments = adwiaConsignments;
    state.suppliers = adwiaSuppliers;
  });

  it('QA-17: shows tiles and flags suppliers that are not in the ERP master', () => {
    state.suppliers = [...adwiaSuppliers, { id: 'sup-x', erpCode: null, name: 'Local Trader', street: null, city: null, country: null, inErpMaster: false, active: true }];
    renderAt(<SuppliersListPage />, { route: '/c/:companyId/suppliers', path: '/c/adwia/suppliers' });
    expect(screen.getByRole('heading', { level: 1, name: 'Suppliers' })).toBeInTheDocument();
    expect(screen.getAllByText('Not in ERP master').length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: 'Add supplier' })).toBeInTheDocument();
  });

  it('filters by search text', async () => {
    const user = userEvent.setup();
    renderAt(<SuppliersListPage />, { route: '/c/:companyId/suppliers', path: '/c/adwia/suppliers' });
    await user.type(screen.getByRole('searchbox'), 'AARTI');
    const rows = within(screen.getByRole('table')).getAllByRole('row').slice(1);
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((r) => /aarti/i.test(r.textContent ?? ''))).toBe(true);
  });

  it('a viewer cannot add suppliers (supplier.manage)', () => {
    renderAt(<SuppliersListPage />, { route: '/c/:companyId/suppliers', path: '/c/adwia/suppliers', role: 'VIEWER' });
    expect(screen.queryByRole('button', { name: 'Add supplier' })).toBeNull();
  });
});

describe('Supplier detail', () => {
  const lotSupplier = adwiaConsignments[0]!.supplierId;
  const open = (role: 'QA_MANAGER' | 'VIEWER' = 'QA_MANAGER') => renderAt(<SupplierDetailPage />, { route: '/c/:companyId/suppliers/:supplierId', path: `/c/adwia/suppliers/${lotSupplier}`, role });

  it('shows the header with ERP badge, tabs and a disabled delete for a supplier with lots (QA-18)', () => {
    open();
    expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument();
    expect(screen.getByText('In ERP master')).toBeInTheDocument();
    expect(screen.getAllByRole('tab')).toHaveLength(4);
    expect(screen.getByRole('button', { name: /Delete/ })).toBeDisabled();
  });

  it('materials tab links to start an evaluation with query params', async () => {
    const user = userEvent.setup();
    open();
    await user.click(screen.getByRole('tab', { name: /Materials/ }));
    const link = screen.getAllByRole('link', { name: 'Start evaluation' })[0]!;
    expect(link.getAttribute('href')).toMatch(new RegExp(`^/c/adwia/evaluations/new\\?supplierId=${lotSupplier}&rmCode=`));
  });

  it('unknown supplier shows not found', () => {
    renderAt(<SupplierDetailPage />, { route: '/c/:companyId/suppliers/:supplierId', path: '/c/adwia/suppliers/nope' });
    expect(screen.getByText('Page not found')).toBeInTheDocument();
  });
});
