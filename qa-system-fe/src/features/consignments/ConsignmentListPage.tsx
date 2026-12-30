import { useMemo, useState, type ReactNode } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, CircleCheck, Clock, FileSpreadsheet, Plus, ShieldAlert } from 'lucide-react';
import { Can, useCompanyId } from '@/app/auth';
import { useCurrentCompany } from '@/app/company';
import { PageContainer, useBreadcrumbs } from '@/app/layout';
import { useConsignments, useSuppliers } from '@/data/hooks';
import { xlsxFileName } from '@/domain/xlsx';
import { exportXlsx } from '@/lib/exportXlsx';
import { fmtNum, formatDate } from '@/domain/dates';
import {
  ButtonLink, Button, CompletenessMeter, DataTable, DecisionBadge, EmptyState, ErrorState, FilterBar, PageHeader, ScoreRing, Skeleton,
  StatCard, cn, useToast, type Column,
} from '@/components/ui';
import { useLocalText } from '@/i18n';
import { canonicalCountries, countryKey } from '@/features/dashboard/countries';
import { buildRows, ExpiryBadge, makeResolver, norm, scoreTone, today, TypeBadge, type ConsignmentRow } from './lib';

const PARAMS = ['q', 'decision', 'supplier', 'country', 'completeness', 'expiry'] as const;

function Tile({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn('block h-full rounded-xl text-start transition-shadow focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/20', active && 'ring-2 ring-brand')}
    >
      {children}
    </button>
  );
}

function ExpiryDot({ status }: { status: ConsignmentRow['expiry'] }) {
  const { t } = useTranslation('consignments');
  if (status !== 'EXPIRED' && status !== 'EXPIRING') return null;
  const label = t(`expiry.${status}`);
  return (
    <span title={label} className={cn('inline-block size-2 shrink-0 rounded-full 2xl:hidden', status === 'EXPIRED' ? 'bg-danger' : 'bg-warning')}>
      <span className="sr-only">{label}</span>
    </span>
  );
}

export function ConsignmentListPage() {
  const { t, i18n } = useTranslation('consignments');
  const lt = useLocalText();
  const toast = useToast();
  const [exporting, setExporting] = useState(false);
  const nav = useNavigate();
  const companyId = useCompanyId();
  const company = useCurrentCompany();
  const consignments = useConsignments(companyId);
  const suppliers = useSuppliers(companyId);
  const [params, setParams] = useSearchParams();
  useBreadcrumbs([{ label: t('title') }]);

  const get = (k: (typeof PARAMS)[number]) => params.get(k) ?? '';
  const set = (k: (typeof PARAMS)[number], v: string) =>
    setParams(
      (p) => {
        const next = new URLSearchParams(p);
        if (v) next.set(k, v);
        else next.delete(k);
        return next;
      },
      { replace: true },
    );
  const clear = () => setParams(new URLSearchParams(), { replace: true });

  const rows = useMemo(
    () => (company && consignments.data && suppliers.data ? buildRows(consignments.data, suppliers.data, company, today()) : []),
    [company, consignments.data, suppliers.data],
  );

  const [fq, fDecision, fSupplier, fCountry, fCompleteness, fExpiry] = PARAMS.map((k) => params.get(k) ?? '');
  const filtered = useMemo(() => {
    const q = norm(fq).trim();
    return rows.filter((r) => {
      if (fDecision && r.c.decision !== fDecision) return false;
      if (fSupplier && r.c.supplierId !== fSupplier) return false;
      if (fCountry && countryKey(r.c.manufacturerCountry) !== countryKey(fCountry)) return false;
      if (fCompleteness === 'complete' && !r.summary.complete) return false;
      if (fCompleteness === 'incomplete' && r.summary.complete) return false;
      if (fExpiry && r.expiry !== fExpiry) return false;
      if (q) {
        const hay = [r.c.qcNo, r.c.rmCode, r.c.rmName, r.c.supplierBatchNo, r.c.sapBatchNo, r.supplier?.name, r.c.manufacturerName].map(norm).join(' ');
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [rows, fq, fDecision, fSupplier, fCountry, fCompleteness, fExpiry]);

  if (!company) return <PageContainer><Skeleton className="h-64 w-full" /></PageContainer>;
  const { active } = makeResolver(company);
  const loading = consignments.isPending || suppliers.isPending;
  const failed = consignments.error ?? suppliers.error;

  const countries = [...canonicalCountries(rows.map((r) => r.c.manufacturerCountry)).values()].sort((a, b) => a.localeCompare(b));
  const supplierOptions = Array.from(new Map(rows.map((r) => [r.c.supplierId, r.supplier?.name ?? r.c.supplierId])).entries())
    .map(([value, label]) => ({ value, label }))
    .sort((a, b) => a.label.localeCompare(b.label));
  const incomplete = rows.filter((r) => !r.summary.complete).length;
  const expiring = rows.filter((r) => r.expiry === 'EXPIRING').length;
  const expired = rows.filter((r) => r.expiry === 'EXPIRED').length;

  const exportExcel = async () => {
    setExporting(true);
    try {
      await exportXlsx<ConsignmentRow>({
        fileName: xlsxFileName(company.id, 'consignments', today()),
        sheetName: t('title'),
        rtl: i18n.language === 'ar',
        rows: filtered,
        columns: [
          { header: t('csv.qcNo'), value: (r) => r.c.qcNo },
          { header: t('csv.rmName'), value: (r) => r.c.rmName },
          { header: t('csv.rmCode'), value: (r) => r.c.rmCode },
          { header: t('csv.type'), value: (r) => t(`type.${r.type}`) },
          { header: t('csv.supplierBatch'), value: (r) => r.c.supplierBatchNo },
          { header: t('csv.sapBatch'), value: (r) => r.c.sapBatchNo },
          { header: t('csv.supplier'), value: (r) => r.supplier?.name ?? '' },
          { header: t('csv.country'), value: (r) => r.c.manufacturerCountry },
          { header: t('csv.manufacturer'), value: (r) => r.c.manufacturerName },
          { header: t('csv.mfg'), value: (r) => r.c.mfgDate, type: 'date' },
          { header: t('csv.exp'), value: (r) => r.c.expDate, type: 'date' },
          { header: t('csv.decision'), value: (r) => (r.decision ? lt(r.decision.label) : r.c.decision) },
          { header: t('csv.percent'), value: (r) => r.summary.percent / 100, type: 'percent' },
          { header: t('csv.complete'), value: (r) => (r.summary.total ? r.summary.scored / r.summary.total : null), type: 'percent' },
        ],
      });
    } catch {
      toast.error(t('list.exportFailed'));
    } finally {
      setExporting(false);
    }
  };

  const sub = 'block truncate text-xs text-fg-subtle';
  const columns: Column<ConsignmentRow>[] = [
    {
      key: 'qc',
      header: t('col.qcNo'),
      cell: (r) => (
        <div className="min-w-0">
          <span className="tabular block whitespace-nowrap font-semibold text-fg">{r.c.qcNo}</span>
          <span className={cn(sub, 'tabular')}>#{r.c.serial}</span>
        </div>
      ),
      sortValue: (r) => r.c.serial,
      width: '7rem',
    },
    {
      key: 'rm',
      header: t('col.material'),
      cell: (r) => (
        <div className="min-w-0">
          <p className="truncate font-semibold text-fg" title={r.c.rmName}>{r.c.rmName}</p>
          <p className="tabular flex items-center gap-1.5 text-xs text-fg-subtle">
            <span className="truncate">{r.c.rmCode}</span>
            <TypeBadge type={r.type} />
          </p>
        </div>
      ),
      sortValue: (r) => r.c.rmName.toLowerCase(),
    },
    {
      key: 'batch',
      header: t('col.batch'),
      cell: (r) => (
        <div className="min-w-0">
          <p className="tabular truncate" title={r.c.supplierBatchNo}>{r.c.supplierBatchNo || '-'}</p>
          {r.c.sapBatchNo && <p className={cn(sub, 'tabular')} title={r.c.sapBatchNo}>{r.c.sapBatchNo}</p>}
        </div>
      ),
      sortValue: (r) => r.c.supplierBatchNo,
      hideBelow: 'lg',
      width: '8.5rem',
    },
    {
      key: 'supplier',
      header: t('col.supplier'),
      cell: (r) => {
        const name = r.supplier?.name ?? r.c.supplierId;
        return (
          <div className="min-w-0">
            <p className="truncate" title={name}>{name}</p>
            {r.supplier?.country && <p className={sub}>{r.supplier.country}</p>}
          </div>
        );
      },
      sortValue: (r) => r.supplier?.name ?? '',
      hideBelow: 'xl+',
      width: '10rem',
    },
    {
      key: 'mfr',
      header: t('col.manufacturer'),
      cell: (r) => (
        <div className="min-w-0">
          <p className="truncate" title={r.c.manufacturerName}>{r.c.manufacturerName || '-'}</p>
          {r.c.manufacturerCountry && <p className={sub}>{r.c.manufacturerCountry}</p>}
        </div>
      ),
      sortValue: (r) => r.c.manufacturerName,
      hideBelow: '2xl',
      width: '11rem',
    },
    {
      key: 'dates',
      header: t('col.dates'),
      cell: (r) => (
        <div className="tabular min-w-0 whitespace-nowrap text-xs">
          <p>{formatDate(r.c.mfgDate) || '-'}</p>
          <p className="flex items-center gap-1.5 text-fg-subtle">
            {formatDate(r.c.expDate) || '-'}
            <span className="hidden 2xl:inline-flex"><ExpiryBadge status={r.expiry} /></span>
            <ExpiryDot status={r.expiry} />
          </p>
        </div>
      ),
      sortValue: (r) => r.c.expDate,
      hideBelow: 'md',
      width: '9rem',
    },
    { key: 'decision', header: t('col.decision'), cell: (r) => <DecisionBadge decision={r.decision} size="sm" />, sortValue: (r) => r.c.decision, width: '7rem' },
    {
      key: 'score',
      header: t('col.score'),
      cell: (r) => (
        <span className="inline-flex items-center gap-2 whitespace-nowrap">
          <ScoreRing value={r.summary.percent} tone={scoreTone(r.band)} size={28} stroke={3.5} hideValue label={t('col.score')} />
          <span className="tabular text-sm font-medium">{fmtNum(r.summary.percent, 1)}%</span>
        </span>
      ),
      sortValue: (r) => r.summary.percent,
      numeric: true,
      width: '7rem',
    },
    {
      key: 'complete',
      header: t('col.completeness'),
      cell: (r) => <CompletenessMeter done={r.summary.scored} total={r.summary.total} label={t('col.completeness')} />,
      sortValue: (r) => r.summary.scored / Math.max(1, r.summary.total),
      hideBelow: '2xl',
      width: '9rem',
    },
  ];

  return (
    <PageContainer>
      <PageHeader
        title={t('title')}
        description={t('subtitle')}
        actions={
          <>
            <Button variant="secondary" icon={<FileSpreadsheet className="size-4" aria-hidden />} onClick={() => void exportExcel()} loading={exporting} disabled={filtered.length === 0}>
              {t('list.export')}
            </Button>
            <Can perm="consignment.manage">
              <ButtonLink to={`/c/${companyId}/consignments/new`} variant="primary" icon={<Plus className="size-4" aria-hidden />}>
                {t('list.new')}
              </ButtonLink>
            </Can>
          </>
        }
      />

      {failed ? (
        <ErrorState error={failed} onRetry={() => { void consignments.refetch(); void suppliers.refetch(); }} />
      ) : (
        <div className="space-y-5">
          <section aria-label={t('list.summary')} className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
            {active.decisions.map((d) => (
              <Tile key={d.key} active={get('decision') === d.key} onClick={() => set('decision', get('decision') === d.key ? '' : d.key)}>
                <StatCard className="h-full" hint={' '} label={lt(d.label)} value={rows.filter((r) => r.c.decision === d.key).length} tone={d.tone} icon={d.tone === 'danger' ? <ShieldAlert /> : d.tone === 'success' ? <CircleCheck /> : <Clock />} loading={loading} />
              </Tile>
            ))}
            <Tile active={get('completeness') === 'incomplete'} onClick={() => set('completeness', get('completeness') === 'incomplete' ? '' : 'incomplete')}>
              <StatCard className="h-full" hint={' '} label={t('list.incomplete')} value={incomplete} tone="info" icon={<AlertTriangle />} loading={loading} />
            </Tile>
            <Tile active={get('expiry') === 'EXPIRING'} onClick={() => set('expiry', get('expiry') === 'EXPIRING' ? '' : 'EXPIRING')}>
              <StatCard className="h-full" label={t('list.expiring')} value={expiring} hint={expired > 0 ? t('list.expiredHint', { count: expired }) : ' '} tone="warning" icon={<Clock />} loading={loading} />
            </Tile>
          </section>

          <FilterBar
            search={{ value: get('q'), onChange: (v) => set('q', v), placeholder: t('list.search') }}
            filters={[
              { key: 'decision', label: t('filter.decision'), value: get('decision'), onChange: (v) => set('decision', v), options: active.decisions.map((d) => ({ value: d.key, label: lt(d.label) })) },
              { key: 'supplier', label: t('filter.supplier'), value: get('supplier'), onChange: (v) => set('supplier', v), options: supplierOptions },
              { key: 'country', label: t('filter.country'), value: get('country'), onChange: (v) => set('country', v), options: countries.map((c) => ({ value: c, label: c })) },
              {
                key: 'completeness', label: t('filter.completeness'), value: get('completeness'), onChange: (v) => set('completeness', v),
                options: [{ value: 'complete', label: t('filter.complete') }, { value: 'incomplete', label: t('filter.incomplete') }],
              },
              {
                key: 'expiry', label: t('filter.expiry'), value: get('expiry'), onChange: (v) => set('expiry', v),
                options: (['EXPIRED', 'EXPIRING', 'OK', 'UNKNOWN'] as const).map((s) => ({ value: s, label: t(`expiryFilter.${s}`) })),
              },
            ]}
            onClear={clear}
            resultCount={loading ? undefined : filtered.length}
          />

          <DataTable
            caption={t('list.caption')}
            columns={columns}
            rows={filtered}
            rowKey={(r) => r.c.id}
            onRowClick={(r) => nav(`/c/${companyId}/consignments/${r.c.id}`)}
            loading={loading}
            defaultSort={{ key: 'qc', dir: 'desc' }}
            relaxed
            densityKey="qa.density.consignments"
            pageSizeOptions={[25, 50, 100]}
            empty={
              rows.length === 0 ? (
                <EmptyState compact title={t('list.emptyTitle')} description={t('list.emptyBody')} />
              ) : (
                <EmptyState compact title={t('list.noMatchTitle')} description={t('list.noMatchBody')} actions={<Button onClick={clear}>{t('list.clearFilters')}</Button>} />
              )
            }
          />
        </div>
      )}
    </PageContainer>
  );
}
