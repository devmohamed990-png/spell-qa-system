// @vitest-environment jsdom
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { adwia } from '../../domain/fixtures';
import type { PerformanceEvaluation, Role } from '@/domain/schemas';
import { mutation, query, renderAt, userOf } from '../consignments/helpers';
import { EvaluationDetailPage } from '@/features/evaluations/EvaluationDetailPage';
import { EvaluationPrintPage } from '@/features/evaluations/EvaluationPrintPage';

const state = vi.hoisted(() => ({ ev: null as unknown, saved: [] as Record<string, unknown>[] }));
vi.mock('@/data/hooks', async () => {
  const sup = { id: 's1', erpCode: null, name: 'Alpha Pharma', street: 'Main St 1', city: 'Cairo', country: 'Egypt', inErpMaster: true, active: true };
  return {
    useEvaluation: () => query(state.ev),
    useSuppliers: () => query([sup]),
    useSaveEvaluation: () => mutation((v) => { state.saved.push(v as Record<string, unknown>); return v; }),
    useDeleteEvaluation: () => mutation(),
    usePlatform: () => query({ users: [] }),
  };
});

const make = (status: PerformanceEvaluation['status']): PerformanceEvaluation => ({
  id: 'e1', number: 'PE-2026-0001', supplierId: 's1', rmCode: null, periodFrom: null, periodTo: null, includeUnscored: true, templateVersion: 1,
  lines: [
    { consignmentId: 'a', qcNo: 'R 1/26', rmName: 'Gabapentin', batchNo: 'B1', points: 75, percent: 75, complete: false },
    { consignmentId: 'b', qcNo: 'R 2/26', rmName: 'Ibuprofen', batchNo: 'B2', points: 85, percent: 85, complete: true },
  ],
  sumPercent: 160, batches: 2, average: 80, bandKey: 'ACCEPTED', status, preparedBy: 'u-officer', preparedAt: '2026-12-01T10:00:00.000Z',
  reviewedBy: null, reviewedAt: null, reviewComment: null,
});
const open = (role: Role) =>
  renderAt(<EvaluationDetailPage />, { company: adwia, user: userOf(role), url: '/c/adwia/evaluations/e1', routePath: 'evaluations/:id' });

beforeEach(() => { state.saved.length = 0; });

describe('evaluation approval flow', () => {
  it('QA-15: only the QA manager sees Approve and Return on a submitted evaluation', () => {
    state.ev = make('SUBMITTED');
    const mgr = open('QA_MANAGER');
    expect(screen.getByRole('button', { name: 'Approve' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Return' })).toBeInTheDocument();
    mgr.unmount();
    const off = open('QA_OFFICER');
    expect(screen.queryByRole('button', { name: 'Approve' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Return' })).not.toBeInTheDocument();
    off.unmount();
    open('VIEWER');
    expect(screen.queryByRole('button', { name: 'Approve' })).not.toBeInTheDocument();
  });

  it('QA-15: an approved evaluation is read-only (no edit, submit, approve, return or delete)', () => {
    state.ev = make('APPROVED');
    open('QA_MANAGER');
    for (const name of ['Approve', 'Return', 'Submit', 'Delete']) expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Edit' })).not.toBeInTheDocument();
    expect(screen.getByText('This evaluation is approved and read-only.')).toBeInTheDocument();
  });

  it('QA-15: Return needs a comment, then saves the evaluation as Returned', async () => {
    const user = userEvent.setup();
    state.ev = make('SUBMITTED');
    open('QA_MANAGER');
    await user.click(screen.getByRole('button', { name: 'Return' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Return' }));
    expect(await within(dialog).findByText('A comment is required to return an evaluation.')).toBeInTheDocument();
    expect(state.saved).toHaveLength(0);
    await user.type(within(dialog).getByRole('textbox'), 'Add the March lots');
    await user.click(within(dialog).getByRole('button', { name: 'Return' }));
    await waitFor(() => expect(state.saved).toHaveLength(1));
    expect(state.saved[0]).toMatchObject({ status: 'RETURNED', reviewComment: 'Add the March lots', reviewedBy: 'u-qa_manager' });
  });

  it('QA-15: Approve asks for confirmation and saves the evaluation as Approved', async () => {
    const user = userEvent.setup();
    state.ev = make('SUBMITTED');
    open('QA_MANAGER');
    await user.click(screen.getByRole('button', { name: 'Approve' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Approve' }));
    await waitFor(() => expect(state.saved).toHaveLength(1));
    expect(state.saved[0]).toMatchObject({ status: 'APPROVED' });
  });

  it('QA-15: an officer can edit, resubmit and delete drafts; a returned evaluation can be resubmitted', async () => {
    state.ev = make('DRAFT');
    const d = open('QA_OFFICER');
    expect(screen.getByRole('button', { name: 'Delete' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Edit' })).toBeInTheDocument();
    d.unmount();
    state.ev = { ...make('RETURNED'), reviewComment: 'Fix period' };
    open('QA_OFFICER');
    expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument();
    expect(screen.getAllByText('Fix period').length).toBeGreaterThan(0);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Resubmit' }));
    await waitFor(() => expect(state.saved[0]).toMatchObject({ status: 'SUBMITTED', reviewComment: null }));
  });

  it('QA-14: the saved sheet shows the snapshot values', () => {
    state.ev = make('SUBMITTED');
    open('VIEWER');
    expect(screen.getByTestId('sheet-sum')).toHaveTextContent('160');
    expect(screen.getByTestId('sheet-batches')).toHaveTextContent('2');
    expect(screen.getByTestId('sheet-average')).toHaveTextContent('80%');
  });
});

describe('supplier performance print sheet', () => {
  it('reproduces the form: supplier address, lines, totals and the band table', () => {
    state.ev = make('APPROVED');
    renderAt(<EvaluationPrintPage />, { company: adwia, user: userOf('VIEWER'), url: '/c/adwia/evaluations/e1/print', routePath: 'evaluations/:id/print' });
    expect(screen.getAllByText(adwia.forms.performance.title).length).toBeGreaterThan(0);
    expect(screen.getByText('Main St 1, Cairo, Egypt')).toBeInTheDocument();
    const sum = screen.getByText('Sum of individual scores').closest('tr')!;
    expect(sum).toHaveTextContent('160');
    expect(screen.getByText('Total number of batches').closest('tr')).toHaveTextContent('2');
    expect(screen.getByText('Average').closest('tr')).toHaveTextContent('80%');
    expect(document.querySelector('tr[data-active]')).toHaveTextContent('Accepted Performance');
  });
});
