// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DashboardPage } from '@/features/dashboard/DashboardPage';
import { adwia, adwiaConsignments, adwiaSuppliers, nova, novaConsignments } from '../../domain/fixtures';
import { hooksMock, renderAt, state } from '../suppliers/harness';

vi.mock('@/data/hooks', async () => (await import('../suppliers/harness')).hooksMock);
const charts = vi.hoisted(() => ({ trend: [] as { data: Record<string, unknown>[]; series: { key: string; tone?: string }[]; fullLabelKey?: string }[] }));
vi.mock('@/components/charts/TrendChart', () => ({
  TrendChart: (p: (typeof charts.trend)[number]) => {
    charts.trend.push(p);
    return <div data-testid="trend-chart" />;
  },
}));
vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });

describe('DashboardPage', () => {
  beforeEach(() => {
    charts.trend.length = 0;
    state.company = adwia;
    state.consignments = adwiaConsignments;
    state.suppliers = adwiaSuppliers;
  });

  it('F6: renders the KPI row, charts and the attention panel from the company data', () => {
    renderAt(<DashboardPage />);
    expect(hooksMock).toBeDefined();
    expect(screen.getByRole('heading', { level: 1, name: /ADWIA/i })).toBeInTheDocument();
    expect(screen.getAllByText('Lots').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Unscored decisions')[0]).toBeInTheDocument();
    expect(screen.getAllByText('Incomplete lots')[0]).toBeInTheDocument();
    expect(screen.getByText('Needs attention')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open incomplete report' })).toHaveAttribute('href', '/c/adwia/reports/incomplete');
    expect(screen.getAllByText('500').length).toBeGreaterThan(0);
  });

  it('is template-driven: a second company with a different template renders without ADWIA assumptions', () => {
    state.company = nova;
    state.consignments = novaConsignments;
    state.suppliers = [];
    renderAt(<DashboardPage />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(nova.name);
    expect(screen.getByText('Needs attention')).toBeInTheDocument();
  });

  it('shows an empty state when there are no consignments', () => {
    state.consignments = [];
    renderAt(<DashboardPage />);
    expect(screen.getByText('No data to analyse yet')).toBeInTheDocument();
  });

  it('top suppliers and origin countries use the same trend chart as the month card: Lots + Rejects', () => {
    renderAt(<DashboardPage />);
    expect(screen.getByText('Consignments and rejects per supplier')).toBeInTheDocument();
    expect(screen.getByText('Consignments and rejects per country of origin')).toBeInTheDocument();
    // month card, suppliers card, countries card
    expect(charts.trend).toHaveLength(3);
    const [, suppliers, countries] = charts.trend as [(typeof charts.trend)[number], (typeof charts.trend)[number], (typeof charts.trend)[number]];
    for (const c of [suppliers, countries]) {
      expect(c.series.map((s) => [s.key, s.tone])).toEqual([['Lots', 'brand'], ['Rejects', 'danger']]);
      expect(c.fullLabelKey).toBe('full');
    }
    expect(suppliers.data).toHaveLength(10);
    const lots = suppliers.data.map((r) => r['Lots'] as number);
    expect([...lots].sort((a, b) => b - a)).toEqual(lots);
    expect(suppliers.data.every((r) => String(r.name).length <= 14)).toBe(true);
    expect(countries.data.length).toBeLessThanOrEqual(11);
    if (countries.data.length === 11) expect(countries.data[10]!.full).toBe('Other');
  });
});
