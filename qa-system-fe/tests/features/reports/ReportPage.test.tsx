// @vitest-environment jsdom
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ReportPage, ReportsIndexPage } from '@/features/reports/ReportsPages';
import { adwia, adwiaConsignments, adwiaSuppliers } from '../../domain/fixtures';
import { exportXlsx } from '@/lib/exportXlsx';
import { renderAt, state } from '../suppliers/harness';

vi.mock('@/lib/exportXlsx', () => ({ exportXlsx: vi.fn(async () => undefined) }));
vi.mock('@/data/hooks', async () => (await import('../suppliers/harness')).hooksMock);

const route = '/c/:companyId/reports/:report';
const open = (report: string) => renderAt(<ReportPage />, { route, path: `/c/adwia/reports/${report}` });

describe('Reports (BR-014)', () => {
  beforeEach(() => {
    state.company = adwia;
    state.consignments = adwiaConsignments;
    state.suppliers = adwiaSuppliers;
  });

  it('index lists the four reports', () => {
    renderAt(<ReportsIndexPage />, { route: '/c/:companyId/reports', path: '/c/adwia/reports' });
    expect(screen.getAllByRole('link')).toHaveLength(4);
  });

  it.each([
    ['rejects', 'Rejects and holds'],
    ['expiry', 'Expiry'],
    ['ranking', 'Supplier ranking'],
    ['incomplete', 'Incomplete evaluations'],
  ])('%s report renders its title, filters and table', (key, title) => {
    open(key);
    expect(screen.getByRole('heading', { level: 1, name: title })).toBeInTheDocument();
    expect(screen.getByRole('search')).toBeInTheDocument();
    expect(screen.getByRole('table')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Export to Excel' })).toBeEnabled();
  });

  it('unknown report shows not found', () => {
    open('nope');
    expect(screen.getByText('Page not found')).toBeInTheDocument();
  });

  it('QA-26: Excel export passes the filtered rows and a dated .xlsx name', async () => {
    const user = userEvent.setup();
    const mock = vi.mocked(exportXlsx);
    mock.mockClear();
    open('ranking');
    await user.click(screen.getByRole('button', { name: 'Export to Excel' }));
    await waitFor(() => expect(mock).toHaveBeenCalledTimes(1));
    const arg = mock.mock.calls[0]![0] as { fileName: string; rows: unknown[]; columns: { header: string }[]; rtl?: boolean };
    expect(arg.fileName).toMatch(/^adwia-supplier-ranking-\d{8}\.xlsx$/);
    expect(arg.rows.length).toBeGreaterThan(screen.getAllByRole('row').length - 1); // all filtered rows, not just the visible page
    expect(arg.columns.map((c) => c.header)).toContain('Supplier');
    expect(arg.rtl).toBe(false);
  });

  it('QA-26: a failed export shows an error toast', async () => {
    const user = userEvent.setup();
    vi.mocked(exportXlsx).mockRejectedValueOnce(new Error('boom'));
    open('rejects');
    await user.click(screen.getByRole('button', { name: 'Export to Excel' }));
    expect(await screen.findByText('Could not create the Excel file')).toBeInTheDocument();
  });
});
