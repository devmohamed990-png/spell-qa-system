import { useMemo, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  Activity, ArrowUpRight, CalendarClock, CircleAlert, ClipboardCheck, ClipboardList, Globe2, Hourglass, PackageCheck, Percent, ShieldAlert, Truck,
} from 'lucide-react';
import { useAuth, useCompanyId } from '@/app/auth';
import { PageContainer } from '@/app/layout';
import { ChartCard, DonutChart, TrendChart } from '@/components/charts';
import {
  Badge, ButtonLink, Card, CardHeader, DecisionBadge, EmptyState, ErrorState, Skeleton, StatCard, TONE_SOFT, cn, type ToneName,
} from '@/components/ui';
import { bandFor } from '@/domain/classification';
import { formatDate, useLocalText } from '@/i18n';
import { fmtNum } from '@/domain/dates';
import { useQualityData } from '@/features/suppliers/useQualityData';
import { lowestBand, type LotInfo } from '@/features/suppliers/stats';
import { computeDashboard, UNKNOWN_COUNTRY } from './analytics';

const pct = (n: number | null) => (n === null ? '-' : `${fmtNum(n, 1)}%`);
const MAX_ORIGINS = 10;

function Greeting({ name, company, scope }: { name: string; company: string; scope: ReactNode }) {
  const { t } = useTranslation('dashboard');
  const base = `/c/${useCompanyId()}`;
  const h = new Date().getHours();
  const part = h < 12 ? 'morning' : h < 18 ? 'afternoon' : 'evening';
  return (
    <section
      aria-labelledby="dash-title"
      className="relative overflow-hidden rounded-2xl border border-brand-soft-line bg-gradient-to-br from-brand-soft via-surface to-surface p-6 shadow-card"
    >
      <span aria-hidden className="pointer-events-none absolute -end-16 -top-16 size-56 rounded-full bg-brand/10 blur-3xl" />
      <div className="relative flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="text-[13px] font-medium text-brand-ink">{t('greeting.' + part, { name })}</p>
          <h1 id="dash-title" className="mt-1 text-2xl font-semibold tracking-tight text-fg sm:text-[28px]">
            {t('title', { company })}
          </h1>
          <p className="mt-1.5 text-sm text-fg-subtle">{scope}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <ButtonLink to={`${base}/reports`} variant="secondary" icon={<ClipboardList className="size-4" aria-hidden />}>
            {t('actions.reports')}
          </ButtonLink>
          <ButtonLink to={`${base}/consignments`} variant="primary" iconEnd={<ArrowUpRight className="size-4 rtl:-scale-x-100" aria-hidden />}>
            {t('actions.register')}
          </ButtonLink>
        </div>
      </div>
    </section>
  );
}

function AttentionColumn({ title, count, tone, icon, viewAll, children, empty }: { title: string; count: number; tone: ToneName; icon: ReactNode; viewAll?: { to: string; label: string }; children: ReactNode; empty: string }) {
  return (
    <section className="min-w-0" aria-label={title}>
      <div className="mb-3 flex items-center gap-2">
        <span className={cn('flex size-7 items-center justify-center rounded-lg border [&_svg]:size-4', TONE_SOFT[tone])} aria-hidden>
          {icon}
        </span>
        <h3 className="text-sm font-semibold text-fg">{title}</h3>
        <span className="tabular rounded-full bg-sunken px-1.5 py-0.5 text-[11px] font-medium leading-none text-fg-muted">{count}</span>
        {viewAll && (
          <Link to={viewAll.to} className="ms-auto text-xs font-medium text-brand-ink hover:underline">
            {viewAll.label}
          </Link>
        )}
      </div>
      {count === 0 ? <p className="rounded-lg border border-dashed border-line px-3 py-6 text-center text-[13px] text-fg-subtle">{empty}</p> : <ul className="divide-y divide-line">{children}</ul>}
    </section>
  );
}

function LotRow({ lot, trailing }: { lot: LotInfo; trailing: ReactNode }) {
  const base = `/c/${useCompanyId()}`;
  return (
    <li>
      <Link to={`${base}/consignments/${lot.c.id}`} className="flex items-center gap-3 rounded-md px-1 py-2 hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-brand">
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13px] font-medium text-fg">{lot.c.rmName}</span>
          <span className="tabular block truncate text-xs text-fg-subtle">{lot.c.qcNo} · {lot.c.supplierBatchNo}</span>
        </span>
        {trailing}
      </Link>
    </li>
  );
}

export function DashboardPage() {
  const { t } = useTranslation('dashboard');
  const lt = useLocalText();
  const { user } = useAuth();
  const q = useQualityData();
  const { company, template, lots, stats, today } = q;
  const base = `/c/${q.companyId}`;
  const nav = useNavigate();

  const dash = useMemo(
    () => (company && template ? computeDashboard(lots, stats, company, template, today) : null),
    [lots, stats, company, template, today],
  );

  if (q.error) {
    return (
      <PageContainer>
        <ErrorState error={q.error} onRetry={q.refetch} />
      </PageContainer>
    );
  }
  if (q.loading || !company || !template || !dash) {
    return (
      <PageContainer className="space-y-6" >
        <div role="status" aria-busy aria-label={t('loading')} className="space-y-6">
          <Skeleton className="h-32 w-full rounded-2xl" />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="h-28 rounded-xl" />)}
          </div>
          <div className="grid gap-4 lg:grid-cols-3">
            {Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-72 rounded-xl" />)}
          </div>
        </div>
      </PageContainer>
    );
  }

  const { totals } = dash;
  const conformDecision = template.decisions.find((d) => d.tone === 'success');
  const avgBand = bandFor(template, totals.avgPercent);
  const low = lowestBand(template);
  const firstName = user?.name ?? '';

  if (totals.lots === 0) {
    return (
      <PageContainer className="space-y-6">
        <Greeting name={firstName} company={company.name} scope={t('scopeEmpty')} />
        <EmptyState
          title={t('emptyTitle')}
          description={t('emptyBody')}
          actions={<ButtonLink to={`${base}/consignments`} variant="primary">{t('actions.register')}</ButtonLink>}
        />
      </PageContainer>
    );
  }

  const decisionData = dash.decisionSplit.filter((d) => d.value > 0).map((d) => ({ name: lt(d.label), value: d.value, tone: d.tone as ToneName }));
  const bandData = dash.bandSplit.map((d) => ({ name: lt(d.label), value: d.value, tone: d.tone as ToneName }));
  const typeTones: Record<string, ToneName> = { API: 'brand', EXCIPIENT: 'info', OTHER: 'neutral' };
  const typeData = dash.materialTypes.map((m) => ({ name: t(`materialType.${m.type}`), value: m.value, tone: typeTones[m.type] }));
  const short = (n: string) => (n.length > 14 ? `${n.slice(0, 13)}…` : n);
  const supplierData = dash.topSuppliers.map((s) => ({ id: s.id, name: short(s.name), full: s.name, [t('trend.lots')]: s.total, [t('trend.rejects')]: s.rejects }));
  const supplierMax = Math.max(1, ...dash.topSuppliers.map((s) => s.total));
  const countryRows = dash.originLots.map((o) => ({ ...o, name: o.name === UNKNOWN_COUNTRY ? t('unknownCountry') : o.name }));
  const countryTop = countryRows.slice(0, MAX_ORIGINS);
  const countryRest = countryRows.slice(MAX_ORIGINS);
  const countryAll = countryRest.length
    ? [...countryTop, { name: t('otherCountries'), lots: countryRest.reduce((x, o) => x + o.lots, 0), rejects: countryRest.reduce((x, o) => x + o.rejects, 0) }]
    : countryTop;
  const countryData = countryAll.map((o) => ({ name: short(o.name), full: o.name, [t('trend.lots')]: o.lots, [t('trend.rejects')]: o.rejects }));
  const countryMax = Math.max(1, ...countryAll.map((o) => o.lots));
  const monthData = dash.monthly.map((m) => ({ month: m.month, [t('trend.lots')]: m.lots, [t('trend.rejects')]: m.rejects }));
  const monthMax = Math.max(1, ...dash.monthly.map((m) => m.lots));
  const notRated = stats.filter((s) => s.lots === 0).length;
  const expiredCount = dash.expiry.expired.length;
  const expiringCount = dash.expiry.expiring.length;

  return (
    <PageContainer className="space-y-6">
      <Greeting
        name={firstName}
        company={company.name}
        scope={t('scope', { lots: totals.lots, suppliers: totals.suppliersEvaluated, version: template.version, days: company.expiryWarningDays })}
      />

      <section aria-label={t('kpi.section')} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 2xl:grid-cols-7">
        <StatCard label={t('kpi.lots')} value={fmtNum(totals.lots, 0)} hint={t('kpi.lotsHint')} icon={<PackageCheck />} tone="brand" />
        <StatCard
          label={conformDecision ? t('kpi.conformRate', { label: lt(conformDecision.label) }) : t('kpi.conformRateNone')}
          value={pct(totals.conformRate)}
          hint={t('kpi.ofLots', { count: totals.conform })}
          icon={<ClipboardCheck />}
          tone="success"
        />
        <StatCard label={t('kpi.rejects')} value={fmtNum(totals.rejects, 0)} hint={pct(totals.lots ? (totals.rejects / totals.lots) * 100 : null)} icon={<ShieldAlert />} tone="danger" />
        <StatCard label={t('kpi.unscored')} value={fmtNum(totals.unscored, 0)} hint={t('kpi.unscoredHint')} icon={<Hourglass />} tone="warning" />
        <StatCard label={t('kpi.average')} value={pct(totals.avgPercent)} hint={avgBand ? lt(avgBand.label) : t('kpi.noBand')} icon={<Percent />} tone={avgBand?.tone ?? 'neutral'} />
        <StatCard label={t('kpi.suppliers')} value={fmtNum(totals.suppliersEvaluated, 0)} hint={t('kpi.suppliersHint', { count: stats.length })} icon={<Truck />} tone="info" />
        <StatCard label={t('kpi.incomplete')} value={pct(totals.incompleteShare)} hint={t('kpi.ofLots', { count: totals.incomplete })} icon={<CircleAlert />} tone="warning" />
      </section>

      <div className="grid gap-4 lg:grid-cols-3">
        <ChartCard className="lg:col-span-2" title={t('charts.trend')} description={t('charts.trendHint')} height={280} empty={monthData.length === 0}>
          <TrendChart
            data={monthData}
            xKey="month"
            yDomain={[0, monthMax]}
            series={[
              { key: t('trend.lots'), name: t('trend.lots'), tone: 'brand' },
              { key: t('trend.rejects'), name: t('trend.rejects'), tone: 'danger' },
            ]}
          />
        </ChartCard>

        <Card>
          <CardHeader title={t('quality.title')} description={t('quality.hint')} />
          <div className="flex items-center gap-4">
            <div className="tabular text-4xl font-semibold tracking-tight text-fg">{pct(totals.lots > 0 ? ((totals.lots - totals.incomplete) / totals.lots) * 100 : null)}</div>
            <p className="text-[13px] text-fg-subtle">{t('quality.share', { count: totals.lots - totals.incomplete, total: totals.lots })}</p>
          </div>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-sunken" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(totals.incompleteShare ?? 0)} aria-label={t('kpi.incomplete')}>
            <div className="h-full rounded-full bg-warning" style={{ width: `${Math.min(100, totals.incompleteShare ?? 0)}%` }} />
          </div>
          <p className="mt-4 rounded-lg border border-warning-line bg-warning-soft px-3 py-2.5 text-[13px] text-warning-ink">{t('quality.notice')}</p>
          <ButtonLink to={`${base}/reports/incomplete`} variant="secondary" className="mt-4 w-full" iconEnd={<ArrowUpRight className="size-4 rtl:-scale-x-100" aria-hidden />}>
            {t('quality.open')}
          </ButtonLink>
        </Card>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <ChartCard title={t('charts.decisions')} description={t('charts.decisionsHint')} height={230}>
          <DonutChart data={decisionData} centerValue={fmtNum(totals.lots, 0)} centerLabel={t('kpi.lots')} />
        </ChartCard>
        <ChartCard title={t('charts.bands')} description={notRated ? t('charts.bandsHintNotRated', { count: notRated }) : t('charts.bandsHint')} height={230} empty={bandData.every((b) => b.value === 0)}>
          <DonutChart data={bandData.filter((b) => b.value > 0)} centerValue={fmtNum(totals.suppliersEvaluated, 0)} centerLabel={t('charts.suppliersShort')} />
        </ChartCard>
        <ChartCard className="md:col-span-2 xl:col-span-1" title={t('charts.materialTypes')} description={t('charts.materialTypesHint')} height={230} empty={typeData.length === 0}>
          <DonutChart data={typeData} centerValue={fmtNum(totals.lots, 0)} centerLabel={t('kpi.lots')} />
        </ChartCard>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard title={t('charts.topSuppliers')} description={t('charts.topSuppliersHint')} height={340} empty={supplierData.length === 0}>
          <TrendChart
            data={supplierData}
            xKey="name"
            fullLabelKey="full"
            tickAngle={-30}
            yDomain={[0, supplierMax]}
            series={[
              { key: t('trend.lots'), name: t('trend.lots'), tone: 'brand' },
              { key: t('trend.rejects'), name: t('trend.rejects'), tone: 'danger' },
            ]}
            onPointClick={(row) => nav(`${base}/suppliers/${encodeURIComponent(String(row.id))}`)}
          />
        </ChartCard>
        <ChartCard title={t('charts.origins')} description={t('charts.originsHint')} height={340} empty={countryData.length === 0} actions={<Globe2 className="size-4 text-fg-subtle" aria-hidden />}>
          <TrendChart
            data={countryData}
            xKey="name"
            fullLabelKey="full"
            tickAngle={-30}
            yDomain={[0, countryMax]}
            series={[
              { key: t('trend.lots'), name: t('trend.lots'), tone: 'brand' },
              { key: t('trend.rejects'), name: t('trend.rejects'), tone: 'danger' },
            ]}
          />
        </ChartCard>
      </div>

      <Card>
        <CardHeader title={t('attention.title')} description={t('attention.hint')} actions={<Activity className="size-4 text-fg-subtle" aria-hidden />} />
        <div className="grid gap-6 lg:grid-cols-3">
          <AttentionColumn title={t('attention.flagged')} count={dash.recentFlagged.length} tone="danger" icon={<ShieldAlert />} viewAll={{ to: `${base}/reports/rejects`, label: t('attention.viewAll') }} empty={t('attention.noneFlagged')}>
            {dash.recentFlagged.map((l) => (
              <LotRow key={l.c.id} lot={l} trailing={<DecisionBadge decision={l.decision} size="sm" />} />
            ))}
          </AttentionColumn>
          <AttentionColumn
            title={t('attention.expiry')}
            count={expiredCount + expiringCount}
            tone="warning"
            icon={<CalendarClock />}
            viewAll={{ to: `${base}/reports/expiry`, label: t('attention.viewAll') }}
            empty={t('attention.noneExpiry', { days: company.expiryWarningDays })}
          >
            {[...dash.expiry.expiring, ...dash.expiry.expired].slice(0, 6).map((l) => (
              <LotRow
                key={l.c.id}
                lot={l}
                trailing={
                  <span className="text-end">
                    <Badge tone={(l.daysLeft ?? 0) < 0 ? 'danger' : 'warning'} size="sm">
                      {(l.daysLeft ?? 0) < 0 ? t('attention.expired') : t('attention.expiring')}
                    </Badge>
                    <span className="tabular mt-0.5 block text-[11px] text-fg-subtle">{formatDate(l.c.expDate)}</span>
                  </span>
                }
              />
            ))}
          </AttentionColumn>
          <AttentionColumn
            title={low ? t('attention.lowBand', { band: lt(low.label) }) : t('attention.lowBandNone')}
            count={dash.lowestBandSuppliers.length}
            tone="danger"
            icon={<Truck />}
            viewAll={{ to: `${base}/reports/ranking`, label: t('attention.viewAll') }}
            empty={t('attention.noneLow')}
          >
            {dash.lowestBandSuppliers.map((s) => (
              <li key={s.supplier.id}>
                <Link to={`${base}/suppliers/${s.supplier.id}`} className="flex items-center gap-3 rounded-md px-1 py-2 hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-brand">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-medium text-fg">{s.supplier.name}</span>
                    <span className="tabular block text-xs text-fg-subtle">{t('attention.lotsCount', { count: s.lots })}</span>
                  </span>
                  <span className={cn('tabular rounded-full border px-2 py-1 text-xs font-semibold', TONE_SOFT[s.band?.tone ?? 'neutral'])}>{pct(s.average)}</span>
                </Link>
              </li>
            ))}
          </AttentionColumn>
        </div>
      </Card>
    </PageContainer>
  );
}
