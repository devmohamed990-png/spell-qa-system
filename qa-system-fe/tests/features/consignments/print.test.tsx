// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { adwia } from '../../domain/fixtures';
import { query, renderAt, userOf } from './helpers';
import { ConsignmentPrintPage } from '@/features/consignments/ConsignmentPrintPage';
import { ConsignmentDetailPage } from '@/features/consignments/ConsignmentDetailPage';

vi.mock('@/data/hooks', async () => {
  const f = await import('../../domain/fixtures');
  const lot = f.mkLot({ id: 'a', qcNo: 'R 7/26', rmName: 'Gabapentin', supplierId: 's1', decision: 'CONFORM', repeatGroupId: 'g1', scores: { delivery: 'ON_TIME', price: null, quantity: null, quality: 'PASS' } });
  const other = f.mkLot({ id: 'b', serial: 2, qcNo: 'R 8/26', supplierId: 's1', repeatGroupId: 'g1' });
  const sup = { id: 's1', erpCode: null, name: 'Alpha Pharma', street: null, city: null, country: null, inErpMaster: true, active: true };
  const ev = { id: 'e1', number: 'PE-2026-0001', status: 'APPROVED', average: 80, lines: [{ consignmentId: 'a' }] };
  return {
    useConsignment: () => query(lot),
    useConsignments: () => query([lot, other]),
    useSuppliers: () => query([sup]),
    useRepeatGroups: () => query([{ id: 'g1', serials: [1, 2], consignmentIds: ['a', 'b'] }]),
    useEvaluations: () => query([ev]),
    usePlatform: () => query({ users: [] }),
  };
});

describe('consignment print sheet', () => {
  it('reproduces the company form with the chosen option marked and the total score', () => {
    renderAt(<ConsignmentPrintPage />, { company: adwia, user: userOf('VIEWER'), url: '/c/adwia/consignments/a/print', routePath: 'consignments/:id/print' });
    expect(screen.getAllByText(adwia.forms.consignment.title).length).toBeGreaterThan(0);
    expect(screen.getAllByText(adwia.forms.consignment.code).length).toBeGreaterThan(0);
    const chosen = document.querySelectorAll('tr[data-chosen]');
    expect(chosen).toHaveLength(2); // delivery ON_TIME and quality PASS
    // QA-5: 25 + 50 of 100
    const total = screen.getByText(/Total score/).closest('tr')!;
    expect(within(total).getByText('75')).toBeInTheDocument();
    expect(within(total).getByText(/75%/)).toBeInTheDocument();
  });
});

describe('consignment detail', () => {
  it('QA-8 and evaluations: links to repeated lots and evaluations that include the lot', () => {
    renderAt(<ConsignmentDetailPage />, { company: adwia, user: userOf('VIEWER'), url: '/c/adwia/consignments/a', routePath: 'consignments/:id' });
    expect(screen.getByRole('link', { name: /R 8\/26/ })).toHaveAttribute('href', '/c/adwia/consignments/b');
    expect(screen.getByRole('link', { name: /PE-2026-0001/ })).toHaveAttribute('href', '/c/adwia/evaluations/e1');
    expect(screen.queryByRole('link', { name: /Edit/ })).not.toBeInTheDocument();
  });

  it('shows every option of every criterion and highlights the chosen ones', () => {
    renderAt(<ConsignmentDetailPage />, { company: adwia, user: userOf('QA_OFFICER'), url: '/c/adwia/consignments/a', routePath: 'consignments/:id' });
    expect(document.querySelectorAll('li[data-chosen]')).toHaveLength(2);
    expect(screen.getByText('Delay up to 1 month')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Edit/ })).toBeInTheDocument();
  });
});
