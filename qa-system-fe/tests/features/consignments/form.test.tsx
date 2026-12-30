// @vitest-environment jsdom
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { adwia, adwiaConsignments } from '../../domain/fixtures';
import { mutation, query, renderAt, userOf } from './helpers';
import { ConsignmentFormPage } from '@/features/consignments/ConsignmentFormPage';

const saved = vi.hoisted(() => ({ calls: [] as unknown[] }));
vi.mock('@/data/hooks', async () => {
  const f = await import('../../domain/fixtures');
  const list = f.adwiaConsignments.slice(0, 40);
  return {
    useConsignments: () => query(list),
    useConsignment: (_c: string, id?: string) => query(list.find((c) => c.id === id)),
    useSuppliers: () => query(f.adwiaSuppliers),
    useEvaluations: () => query([]),
    useSaveConsignment: () => mutation((v) => { saved.calls.push(v); return v; }),
  };
});

const lot = adwiaConsignments[0]!;
const open = (url: string, routePath: string) =>
  renderAt(<ConsignmentFormPage />, { company: adwia, user: userOf('QA_OFFICER'), url, routePath });

async function toScoreStep(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'Next' }));
  await screen.findByLabelText(/Mfg\. date/);
  await user.click(screen.getByRole('button', { name: 'Next' }));
  await screen.findByTestId('live-points');
}

describe('consignment form', () => {
  it('QA-1: a new consignment proposes the next free QC number', () => {
    open('/c/adwia/consignments/new', 'consignments/new');
    const value = (screen.getByLabelText(/QC no\./) as HTMLInputElement).value;
    expect(value).toMatch(/^R \d+\/\d{2}$/);
    expect(adwiaConsignments.slice(0, 40).map((c) => c.qcNo)).not.toContain(value);
  });

  it('QA-1: a QC number that is already used blocks step 1', async () => {
    const user = userEvent.setup();
    open('/c/adwia/consignments/new', 'consignments/new');
    const qc = screen.getByLabelText(/QC no\./);
    await user.clear(qc);
    await user.type(qc, lot.qcNo);
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(await screen.findByText('This QC number is already used.')).toBeInTheDocument();
    expect(screen.getByLabelText(/QC no\./)).toBeInTheDocument();
  });

  it('QA-3 and QA-5: the decision locks its linked criterion and the live total follows the choices', async () => {
    const user = userEvent.setup();
    open(`/c/adwia/consignments/${lot.id}/edit`, 'consignments/:id/edit');
    await toScoreStep(user);

    // seed lot: CONFORM, only Quality PASS (50) scored
    expect(screen.getByTestId('live-points')).toHaveTextContent('50 / 100');
    const quality = () => Array.from(document.querySelectorAll<HTMLInputElement>('input[name="crit-quality"]'));
    expect(quality().every((r) => r.disabled)).toBe(true);
    expect(quality().find((r) => r.checked)?.value).toBe('PASS');

    await user.click(screen.getByRole('radio', { name: /On time/ }));
    expect(screen.getByTestId('live-points')).toHaveTextContent('75 / 100');

    await user.click(screen.getByRole('radio', { name: /Reject/ }));
    expect(quality().every((r) => r.disabled)).toBe(true);
    expect(quality().find((r) => r.checked)?.value).toBe('FAIL');
    expect(screen.getByTestId('live-points')).toHaveTextContent('25 / 100');

    await user.click(screen.getByRole('radio', { name: /Hold/ }));
    expect(quality().some((r) => r.checked)).toBe(false);
    expect(screen.getByTestId('live-points')).toHaveTextContent('25 / 100');
    expect(screen.getByText(/leaves the criterion not scored|this decision leaves/i)).toBeInTheDocument();
  });

  it('QA-3: saving persists the scores after the decision link', async () => {
    const user = userEvent.setup();
    saved.calls.length = 0;
    open(`/c/adwia/consignments/${lot.id}/edit`, 'consignments/:id/edit');
    await toScoreStep(user);
    await user.click(screen.getByRole('radio', { name: /Reject/ }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(saved.calls).toHaveLength(1));
    const rec = saved.calls[0] as { decision: string; scores: Record<string, string | null>; id: string };
    expect(rec.id).toBe(lot.id);
    expect(rec.decision).toBe('REJECT');
    expect(rec.scores.quality).toBe('FAIL');
  });
});
