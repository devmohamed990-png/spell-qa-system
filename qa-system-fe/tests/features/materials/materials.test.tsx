// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { adwia } from '../../domain/fixtures';
import { query, renderAt, userOf } from '../consignments/helpers';
import { MaterialListPage } from '@/features/materials/MaterialListPage';
import { MaterialDetailPage } from '@/features/materials/MaterialDetailPage';

vi.mock('@/data/hooks', async () => {
  const f = await import('../../domain/fixtures');
  const fail = { quality: 'FAIL', delivery: null, price: null, quantity: null };
  const lots = [
    f.mkLot({ id: 'a', serial: 1, qcNo: 'R 1/26', rmCode: '11000000', rmName: 'Gabapentin', supplierId: 's1' }),
    f.mkLot({ id: 'b', serial: 2, qcNo: 'R 2/26', rmCode: '11000000', rmName: 'Gabapentin', supplierId: 's2', decision: 'REJECT', scores: fail }),
    f.mkLot({ id: 'c', serial: 3, qcNo: 'R 3/26', rmCode: '12000001', rmName: 'Lactose', supplierId: 's1' }),
    f.mkLot({ id: 'd', serial: 4, qcNo: 'R 4/26', rmCode: '99000001', rmName: 'Misc', supplierId: 's1' }),
  ];
  const sup = (id: string, name: string) => ({ id, erpCode: null, name, street: null, city: null, country: null, inErpMaster: true, active: true });
  return { useConsignments: () => query(lots), useSuppliers: () => query([sup('s1', 'Alpha Pharma'), sup('s2', 'Beta Chem')]) };
});

describe('materials', () => {
  it('QA-7 and QA-5: derives materials with type, lots, suppliers, average score and reject count', () => {
    renderAt(<MaterialListPage />, { company: adwia, user: userOf('VIEWER'), url: '/c/adwia/materials', routePath: 'materials' });
    const row = screen.getByText('11000000').closest('tr')!;
    expect(within(row).getByText('API')).toBeInTheDocument();
    const cells = within(row).getAllByRole('cell').map((c) => c.textContent);
    expect(cells).toContain('2'); // lots and suppliers
    expect(cells.some((c) => c === '25%')).toBe(true); // (50 + 0) / 2
    expect(within(row).getByText('1')).toBeInTheDocument(); // one reject
    expect(within(screen.getByText('12000001').closest('tr')!).getByText('Excipient')).toBeInTheDocument();
    expect(within(screen.getByText('99000001').closest('tr')!).getByText('Other')).toBeInTheDocument();
  });

  it('detail lists the lots and suppliers and offers evaluations (evaluation.manage only)', () => {
    const { unmount } = renderAt(<MaterialDetailPage />, { company: adwia, user: userOf('QA_OFFICER'), url: '/c/adwia/materials/11000000', routePath: 'materials/:rmCode' });
    expect(screen.getByRole('link', { name: 'Alpha Pharma' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Start evaluation' })).toHaveAttribute('href', '/c/adwia/evaluations/new?rmCode=11000000');
    expect(screen.getAllByRole('link', { name: 'Evaluate' })[0]).toHaveAttribute('href', expect.stringContaining('supplierId=s1&rmCode=11000000'));
    unmount();
    renderAt(<MaterialDetailPage />, { company: adwia, user: userOf('VIEWER'), url: '/c/adwia/materials/11000000', routePath: 'materials/:rmCode' });
    expect(screen.queryByRole('link', { name: 'Start evaluation' })).not.toBeInTheDocument();
  });
});
