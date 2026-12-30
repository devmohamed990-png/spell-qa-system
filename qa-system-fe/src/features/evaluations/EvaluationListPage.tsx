import { useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { CheckCheck, FileEdit, Plus, RotateCcw, Send } from 'lucide-react';
import { Can, useCompanyId } from '@/app/auth';
import { useCurrentCompany } from '@/app/company';
import { PageContainer, useBreadcrumbs } from '@/app/layout';
import { useEvaluations, useSuppliers } from '@/data/hooks';
import { fmtNum } from '@/domain/dates';
import type { PerformanceEvaluation } from '@/domain/schemas';
import {
  BandBadge, ButtonLink, Button, DataTable, EmptyState, ErrorState, FilterBar, PageHeader, Skeleton, StatCard, cn, type Column,
} from '@/components/ui';
import { makeResolver, useUserName } from '@/features/consignments/lib';
import { useLocalText } from '@/i18n';
import { STATUSES, StatusBadge } from './lib';

const ICON = { DRAFT: <FileEdit />, SUBMITTED: <Send />, APPROVED: <CheckCheck />, RETURNED: <RotateCcw /> } as const;

export function EvaluationListPage() {
  const { t } = useTranslation('evaluations');
  const lt = useLocalText();
  const nav = useNavigate();
  const companyId = useCompanyId();
  const company = useCurrentCompany();
  const evals = useEvaluations(companyId);
  const suppliers = useSuppliers(companyId);
  const userName = useUserName();
  const [params, setParams] = useSearchParams();
  useBreadcrumbs([{ label: t('title') }]);

  const set = (k: string, v: string) =>
    setParams((p) => {
      const n = new URLSearchParams(p);
      if (v) n.set(k, v);
      else n.delete(k);
      return n;
    }, { replace: true });
  const fStatus = params.get('status') ?? '';
  const fSupplier = params.get('supplier') ?? '';
  const fBand = params.get('band') ?? '';

  const names = useMemo(() => new Map((suppliers.data ?? []).map((s) => [s.id, s.name])), [suppliers.data]);
  const items = useMemo(() => evals.data ?? [], [evals.data]);
  const filtered = useMemo(
    () => items.filter((e) => (!fStatus || e.status === fStatus) && (!fSupplier || e.supplierId === fSupplier) && (!fBand || e.bandKey === fBand)),
    [items, fStatus, fSupplier, fBand],
  );

  if (!company) return <PageContainer><Skeleton className="h-64 w-full" /></PageContainer>;
  const { templateFor, active } = makeResolver(company);
  const bandOf = (e: PerformanceEvaluation) => templateFor(e.templateVersion).bands.find((b) => b.key === e.bandKey);
  const loading = evals.isPending || suppliers.isPending;
  const failed = evals.error ?? suppliers.error;
  const clear = () => setParams(new URLSearchParams(), { replace: true });

  const columns: Column<PerformanceEvaluation>[] = [
    { key: 'number', header: t('col.number'), cell: (e) => <span className="tabular font-medium text-fg">{e.number}</span>, sortValue: (e) => e.number, width: '8rem' },
    { key: 'supplier', header: t('col.supplier'), cell: (e) => names.get(e.supplierId) ?? e.supplierId, sortValue: (e) => names.get(e.supplierId) ?? '' },
    { key: 'rm', header: t('col.rmCode'), cell: (e) => <span className="tabular">{e.rmCode ?? t('list.allMaterials')}</span>, sortValue: (e) => e.rmCode ?? '', hideBelow: 'md' },
    { key: 'batches', header: t('col.batches'), cell: (e) => <span className="tabular">{e.batches}</span>, sortValue: (e) => e.batches, numeric: true, hideBelow: 'md' },
    { key: 'average', header: t('col.average'), cell: (e) => <span className="tabular font-medium">{fmtNum(e.average, 1)}%</span>, sortValue: (e) => e.average, numeric: true },
    { key: 'band', header: t('col.band'), cell: (e) => <BandBadge band={bandOf(e)} size="sm" />, sortValue: (e) => e.average },
    { key: 'status', header: t('col.status'), cell: (e) => <StatusBadge status={e.status} size="sm" />, sortValue: (e) => e.status },
    { key: 'by', header: t('col.preparedBy'), cell: (e) => userName(e.preparedBy) || '-', sortValue: (e) => userName(e.preparedBy), hideBelow: 'lg' },
  ];

  return (
    <PageContainer>
      <PageHeader
        title={t('title')}
        description={t('subtitle')}
        actions={
          <Can perm="evaluation.manage">
            <ButtonLink to={`/c/${companyId}/evaluations/new`} variant="primary" icon={<Plus className="size-4" aria-hidden />}>{t('list.new')}</ButtonLink>
          </Can>
        }
      />
      {failed ? (
        <ErrorState error={failed} onRetry={() => { void evals.refetch(); void suppliers.refetch(); }} />
      ) : (
        <div className="space-y-5">
          <section aria-label={t('list.summary')} className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            {STATUSES.map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={fStatus === s}
                onClick={() => set('status', fStatus === s ? '' : s)}
                className={cn('rounded-xl text-start focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/20', fStatus === s && 'ring-2 ring-brand')}
              >
                <StatCard label={t(`status.${s}`)} value={items.filter((e) => e.status === s).length} tone={s === 'APPROVED' ? 'success' : s === 'RETURNED' ? 'warning' : s === 'SUBMITTED' ? 'info' : 'neutral'} icon={ICON[s]} loading={loading} />
              </button>
            ))}
          </section>
          <FilterBar
            filters={[
              { key: 'status', label: t('filter.status'), value: fStatus, onChange: (v) => set('status', v), options: STATUSES.map((s) => ({ value: s, label: t(`status.${s}`) })) },
              {
                key: 'supplier', label: t('filter.supplier'), value: fSupplier, onChange: (v) => set('supplier', v),
                options: Array.from(new Set(items.map((e) => e.supplierId))).map((id) => ({ value: id, label: names.get(id) ?? id })).sort((a, b) => a.label.localeCompare(b.label)),
              },
              { key: 'band', label: t('filter.band'), value: fBand, onChange: (v) => set('band', v), options: active.bands.map((b) => ({ value: b.key, label: lt(b.label) })) },
            ]}
            onClear={clear}
            resultCount={loading ? undefined : filtered.length}
          />
          <DataTable
            caption={t('list.caption')}
            columns={columns}
            rows={filtered}
            rowKey={(e) => e.id}
            onRowClick={(e) => nav(`/c/${companyId}/evaluations/${e.id}`)}
            loading={loading}
            defaultSort={{ key: 'number', dir: 'desc' }}
            empty={
              items.length === 0 ? (
                <EmptyState compact title={t('list.emptyTitle')} description={t('list.emptyBody')} actions={<Can perm="evaluation.manage"><ButtonLink to={`/c/${companyId}/evaluations/new`} variant="primary">{t('list.new')}</ButtonLink></Can>} />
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
