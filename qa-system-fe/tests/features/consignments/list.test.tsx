// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { adwia } from '../../domain/fixtures';
import { query, renderAt, userOf } from './helpers';
import { ConsignmentListPage } from '@/features/consignments/ConsignmentListPage';

const lots = vi.hoisted(() => ({ items: [] as unknown[] }));
vi.mock('@/data/hooks', async () => {
  const f = await import('../../domain/fixtures');
  lots.items = [
    f.mkLot({ id: 'a', serial: 1, qcNo: 'R 1/26', rmName: 'Gabapentin', supplierId: 's1', decision: 'CONFORM' }),
    f.mkLot({ id: 'b', serial: 2, qcNo: 'R 2/26', rmName: 'Ibuprofen', supplierId: 's2', decision: 'REJECT', scores: { delivery: null, price: null, quantity: null, quality: 'FAIL' } }),
    f.mkLot({ id: 'c', serial: 3, qcNo: 'R 3/26', rmName: 'Lactose', rmCode: '12000001', supplierId: 's1', decision: 'HOLD', scores: { delivery: null, price: null, quantity: null, quality: null } }),
  ];
  const sup = (id: string, name: string) => ({ id, erpCode: null, name, street: null, city: null, country: null, inErpMaster: true, active: true });
  return {
    useConsignments: () => query(lots.items),
    useSuppliers: () => query([sup('s1', 'Alpha Pharma'), sup('s2', 'Beta Chem')]),
  };
});

const open = (role: 'QA_MANAGER' | 'QA_OFFICER' | 'VIEWER', url = '/c/adwia/consignments') =>
  renderAt(<ConsignmentListPage />, { company: adwia, user: userOf(role), url, routePath: 'consignments' });

describe('consignment register', () => {
  it('shows decision tiles with counts per template decision', () => {
    open('QA_OFFICER');
    const summary = screen.getByRole('region', { name: 'Decision summary' });
    expect(within(summary).getByRole('button', { name: /Conform/ })).toHaveTextContent('1');
    expect(within(summary).getByRole('button', { name: /Reject/ })).toHaveTextContent('1');
    expect(within(summary).getByRole('button', { name: /Hold/ })).toHaveTextContent('1');
    expect(within(summary).getByRole('button', { name: /Incomplete/ })).toBeInTheDocument();
  });

  it('filters rows with the search box (QC no., RM, supplier)', async () => {
    const user = userEvent.setup();
    open('QA_OFFICER');
    expect(screen.getAllByRole('row').length).toBeGreaterThanOrEqual(4);
    await user.type(screen.getByRole('searchbox'), 'beta');
    const table = screen.getByRole('table');
    expect(within(table).getByText('Ibuprofen')).toBeInTheDocument();
    expect(within(table).queryByText('Gabapentin')).not.toBeInTheDocument();
  });

  it('applies a decision filter from the URL (?decision=HOLD)', () => {
    open('QA_OFFICER', '/c/adwia/consignments?decision=HOLD');
    const table = screen.getByRole('table');
    expect(within(table).getByText('Lactose')).toBeInTheDocument();
    expect(within(table).queryByText('Ibuprofen')).not.toBeInTheDocument();
  });

  it('QA-7: material type badge comes from the company prefixes', () => {
    open('QA_OFFICER');
    const row = screen.getByText('Lactose').closest('tr')!;
    expect(within(row).getByText('Excipient')).toBeInTheDocument();
    expect(within(screen.getByText('Gabapentin').closest('tr')!).getByText('API')).toBeInTheDocument();
  });

  it('QA-20: the New button needs consignment.manage', () => {
    const { unmount } = open('VIEWER');
    expect(screen.queryByRole('link', { name: /New consignment/ })).not.toBeInTheDocument();
    unmount();
    open('QA_OFFICER');
    expect(screen.getByRole('link', { name: /New consignment/ })).toBeInTheDocument();
  });

  it('has a CSV export action', () => {
    open('QA_OFFICER');
    expect(screen.getByRole('button', { name: /Export to Excel/ })).toBeEnabled();
  });
});
