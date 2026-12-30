// @vitest-environment jsdom
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { adwia } from '../../domain/fixtures';
import { mutation, query, renderAt, userOf } from '../consignments/helpers';
import { EvaluationFormPage } from '@/features/evaluations/EvaluationFormPage';

const saved = vi.hoisted(() => ({ calls: [] as Record<string, unknown>[] }));
vi.mock('@/data/hooks', async () => {
  const f = await import('../../domain/fixtures');
  const q = (v: Record<string, string | null>) => ({ delivery: null, price: null, quantity: null, quality: 'PASS', ...v });
  const lots = [
    f.mkLot({ id: 'a', serial: 1, qcNo: 'R 1/26', rmName: 'Gabapentin', supplierBatchNo: 'B1', supplierId: 's1', scores: q({ delivery: 'ON_TIME' }) }), // 75
    f.mkLot({ id: 'b', serial: 2, qcNo: 'R 2/26', rmName: 'Gabapentin', supplierBatchNo: 'B2', supplierId: 's1', scores: q({ delivery: 'ON_TIME', price: 'LOWER' }) }), // 85
    f.mkLot({ id: 'c', serial: 3, qcNo: 'R 3/26', rmName: 'Gabapentin', supplierBatchNo: 'B3', supplierId: 's1', decision: 'HOLD', scores: q({ quality: null }) }), // unscored, 0
    f.mkLot({ id: 'd', serial: 4, qcNo: 'R 4/26', supplierId: 's2' }),
  ];
  const sup = (id: string, name: string) => ({ id, erpCode: null, name, street: null, city: null, country: null, inErpMaster: true, active: true });
  return {
    useConsignments: () => query(lots),
    useSuppliers: () => query([sup('s1', 'Alpha Pharma'), sup('s2', 'Beta Chem')]),
    useEvaluations: () => query([]),
    useEvaluation: () => query(undefined),
    useSaveEvaluation: () => mutation((v) => { saved.calls.push(v as Record<string, unknown>); return v; }),
  };
});

const open = () =>
  renderAt(<EvaluationFormPage />, { company: adwia, user: userOf('QA_OFFICER'), url: '/c/adwia/evaluations/new?supplierId=s1', routePath: 'evaluations/new' });

describe('evaluation sheet (new)', () => {
  it('QA-10 and QA-12: unscored lots count with 0 by default; sum, batches and average are live', () => {
    open();
    expect(screen.getByTestId('sheet-sum')).toHaveTextContent('160');
    expect(screen.getByTestId('sheet-batches')).toHaveTextContent('3');
    expect(screen.getByTestId('sheet-average')).toHaveTextContent('53.3%');
    expect(screen.getAllByText('Rejected Performance').length).toBeGreaterThan(0);
  });

  it('QA-11: the band lower bound is inclusive (average 80 is Accepted) once unscored lots are excluded', async () => {
    const user = userEvent.setup();
    open();
    await user.click(screen.getByRole('checkbox', { name: /Include lots with an unscored decision/ }));
    expect(screen.getByTestId('sheet-batches')).toHaveTextContent('2');
    expect(screen.getByTestId('sheet-average')).toHaveTextContent('80%');
    expect(screen.getAllByText('Accepted Performance').length).toBeGreaterThan(1); // badge + band table
    expect(document.querySelector('tr[data-active]')).toHaveTextContent('Accepted Performance');
  });

  it('QA-13: shows the incomplete count and the decision-linked only value for information', () => {
    open();
    expect(screen.getByTestId('sheet-incomplete')).toHaveTextContent('3'); // delivery/price/quantity not all scored
    // quality PASS = 100%, PASS = 100%, HOLD = 0 -> 66.7%
    expect(screen.getByTestId('sheet-linked')).toHaveTextContent('66.7%');
  });

  it('QA-14: saving creates a draft snapshot numbered PE-yyyy-nnnn with lines, sum, batches, average and band', async () => {
    const user = userEvent.setup();
    saved.calls.length = 0;
    open();
    await user.click(screen.getByRole('button', { name: 'Save draft' }));
    await waitFor(() => expect(saved.calls).toHaveLength(1));
    const ev = saved.calls[0]!;
    expect(ev.number).toMatch(/^PE-\d{4}-0001$/);
    expect(ev.status).toBe('DRAFT');
    expect(ev.supplierId).toBe('s1');
    expect(ev.batches).toBe(3);
    expect(ev.sumPercent).toBe(160);
    expect(ev.bandKey).toBe('REJECTED');
    expect((ev.lines as unknown[]).length).toBe(3);
    expect(ev.templateVersion).toBe(1);
  });

  it('QA-15: Save and submit stores the evaluation as Submitted', async () => {
    const user = userEvent.setup();
    saved.calls.length = 0;
    open();
    await user.click(screen.getByRole('button', { name: 'Save and submit' }));
    await waitFor(() => expect(saved.calls).toHaveLength(1));
    expect(saved.calls[0]!.status).toBe('SUBMITTED');
  });

  it('QA-10: scope query params preselect the supplier', () => {
    open();
    expect(screen.getByText('Alpha Pharma')).toBeInTheDocument();
  });
});
