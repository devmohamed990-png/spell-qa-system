import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, ClipboardPlus, MapPin } from 'lucide-react';
import { Can, useCan } from '@/app/auth';
import { PageContainer, useBreadcrumbs } from '@/app/layout';
import {
  Badge, BandBadge, ButtonLink, Card, CardHeader, DataTable, DecisionBadge, EmptyState, ErrorState, NotFoundState, Skeleton, StatCard, TabPanel, Tabs,
  useErrorMessage, useToast, type Column,
} from '@/components/ui';
import { DonutChart } from '@/components/charts';
import { useSaveSupplier } from '@/data/hooks';
import { isStale } from '@/data/errors';
import { fmtNum } from '@/domain/dates';
import type { PerformanceEvaluation } from '@/domain/schemas';
import { formatDate, useLocalText } from '@/i18n';
import { SupplierActions } from './SupplierActions';
import { SupplierEditor } from './SupplierEditor';
import { buildMaterialStats, decisionSplit, type LotInfo, type MaterialStat } from './stats';
import { useDeleteSupplier } from './hooks';
import { useQualityData } from './useQualityData';
import { ScoreRing } from '@/components/ui';

type TabKey = 'overview' | 'lots' | 'materials' | 'evaluations';

export function SupplierDetailPage() {
  const { supplierId } = useParams();
  const { t } = useTranslation('suppliers');
  const lt = useLocalText();
  const nav = useNavigate();
  const toast = useToast();
  const message = useErrorMessage();
  const canManage = useCan('supplier.manage');
  const q = useQualityData({ evaluations: true });
  const save = useSaveSupplier(q.companyId);
  const del = useDeleteSupplier(q.companyId);
  const [tab, setTab] = useState<TabKey>('overview');
  const [editing, setEditing] = useState(false);

  const stat = q.stats.find((s) => s.supplier.id === supplierId);
  const ownLots = useMemo(() => q.lots.filter((l) => l.c.supplierId === supplierId), [q.lots, supplierId]);
  const materials = useMemo(() => (q.company && supplierId ? buildMaterialStats(ownLots, supplierId, q.company) : []), [ownLots, supplierId, q.company]);
  const evaluations = useMemo(
    () => (q.evaluations ?? []).filter((e) => e.supplierId === supplierId).sort((a, b) => b.preparedAt.localeCompare(a.preparedAt)),
    [q.evaluations, supplierId],
  );
  useBreadcrumbs([{ label: t('title'), to: `/c/${q.companyId}/suppliers` }, ...(stat ? [{ label: stat.supplier.name }] : [])]);

  const back = (
    <Link to={`/c/${q.companyId}/suppliers`} className="mb-4 inline-flex items-center gap-1.5 text-[13px] font-medium text-fg-subtle hover:text-fg">
      <ArrowLeft className="size-4 rtl:rotate-180" aria-hidden />
      {t('backToList')}
    </Link>
  );

  if (q.error) return <PageContainer>{back}<ErrorState error={q.error} onRetry={q.refetch} /></PageContainer>;
  if (q.loading || !q.template) {
    return (
      <PageContainer>
        <div role="status" aria-busy aria-label={t('loading')} className="space-y-4">
          <Skeleton className="h-36 rounded-xl" />
          <Skeleton className="h-10 w-96" />
          <Skeleton className="h-72 rounded-xl" />
        </div>
      </PageContainer>
    );
  }
  if (!stat) return <PageContainer>{back}<NotFoundState actions={<ButtonLink to={`/c/${q.companyId}/suppliers`}>{t('backToList')}</ButtonLink>} /></PageContainer>;

  const { supplier } = stat;
  const base = `/c/${q.companyId}`;
  const setActive = async (active: boolean) => {
    try {
      await save.mutateAsync({ ...supplier, active });
      toast.success(active ? t('toast.activated', { name: supplier.name }) : t('toast.deactivated', { name: supplier.name }));
    } catch (e) {
      if (isStale(e)) toast.warning(t('toast.staleTitle'), t('toast.staleBody'));
      else toast.error(t('toast.failed'), message(e));
    }
  };
  const remove = async () => {
    try {
      await del.mutateAsync(supplier.id);
      toast.success(t('toast.deleted', { name: supplier.name }));
      nav(`${base}/suppliers`);
    } catch (e) {
      if (isStale(e)) toast.warning(t('toast.staleTitle'), t('toast.staleBody'));
      else toast.error(t('toast.failed'), message(e));
    }
  };

  const address = [supplier.street, supplier.city, supplier.country].filter(Boolean).join(', ');
  const split = decisionSplit(ownLots, q.template).filter((d) => d.value > 0);
  const lotColumns: Column<LotInfo>[] = [
    { key: 'qc', header: t('lots.qcNo'), cell: (l) => <Link to={`${base}/consignments/${l.c.id}`} className="tabular font-medium text-brand-ink hover:underline">{l.c.qcNo}</Link>, sortValue: (l) => l.c.serial },
    { key: 'rm', header: t('lots.material'), cell: (l) => <><span className="block font-medium text-fg">{l.c.rmName}</span><span className="tabular text-xs text-fg-subtle">{l.c.rmCode}</span></>, sortValue: (l) => l.c.rmName },
    { key: 'batch', header: t('lots.batch'), cell: (l) => <span className="tabular">{l.c.supplierBatchNo}</span>, hideBelow: 'md' },
    { key: 'mfg', header: t('lots.mfgDate'), cell: (l) => <span className="tabular">{formatDate(l.c.mfgDate)}</span>, sortValue: (l) => l.c.mfgDate, hideBelow: 'lg' },
    { key: 'decision', header: t('lots.decision'), cell: (l) => <DecisionBadge decision={l.decision} size="sm" />, sortValue: (l) => l.c.decision },
    { key: 'score', header: t('lots.score'), numeric: true, cell: (l) => `${fmtNum(l.percent, 1)}%`, sortValue: (l) => l.percent },
  ];
  const materialColumns: Column<MaterialStat>[] = [
    { key: 'rm', header: t('lots.material'), cell: (m) => <><Link to={`${base}/materials/${encodeURIComponent(m.rmCode)}`} className="block font-medium text-brand-ink hover:underline">{m.rmName}</Link><span className="tabular text-xs text-fg-subtle">{m.rmCode}</span></>, sortValue: (m) => m.rmName },
    { key: 'lots', header: t('col.lots'), numeric: true, cell: (m) => <span className="tabular">{m.lots}</span>, sortValue: (m) => m.lots },
    { key: 'rejects', header: t('col.rejects'), numeric: true, cell: (m) => <span className="tabular">{m.rejects}</span>, sortValue: (m) => m.rejects },
    { key: 'avg', header: t('col.average'), numeric: true, cell: (m) => (m.average === null ? '-' : `${fmtNum(m.average, 1)}%`), sortValue: (m) => m.average },
    { key: 'band', header: t('col.band'), cell: (m) => <BandBadge band={m.band ?? undefined} size="sm" />, sortValue: (m) => m.average },
    {
      key: 'eval', header: <span className="sr-only">{t('materials.evaluate')}</span>, align: 'end',
      cell: (m) => (
        <Can perm="evaluation.manage">
          <ButtonLink size="sm" variant="subtle" icon={<ClipboardPlus className="size-4" aria-hidden />} to={`${base}/evaluations/new?supplierId=${encodeURIComponent(supplier.id)}&rmCode=${encodeURIComponent(m.rmCode)}`}>
            {t('materials.evaluate')}
          </ButtonLink>
        </Can>
      ),
    },
  ];
  const bandOf = (e: PerformanceEvaluation) => q.template!.bands.find((b) => b.key === e.bandKey);
  const evalColumns: Column<PerformanceEvaluation>[] = [
    { key: 'number', header: t('evaluations.number'), cell: (e) => <Link to={`${base}/evaluations/${e.id}`} className="tabular font-medium text-brand-ink hover:underline">{e.number}</Link>, sortValue: (e) => e.number },
    { key: 'rm', header: t('lots.material'), cell: (e) => <span className="tabular">{e.rmCode ?? t('evaluations.allMaterials')}</span>, sortValue: (e) => e.rmCode },
    { key: 'period', header: t('evaluations.period'), cell: (e) => <span className="tabular">{[e.periodFrom, e.periodTo].map((d) => formatDate(d) || '…').join(' - ')}</span>, hideBelow: 'md' },
    { key: 'batches', header: t('col.lots'), numeric: true, cell: (e) => <span className="tabular">{e.batches}</span>, sortValue: (e) => e.batches },
    { key: 'avg', header: t('col.average'), numeric: true, cell: (e) => `${fmtNum(e.average, 1)}%`, sortValue: (e) => e.average },
    { key: 'band', header: t('col.band'), cell: (e) => <BandBadge band={bandOf(e)} size="sm" /> },
    { key: 'status', header: t('col.status'), cell: (e) => <Badge tone={e.status === 'APPROVED' ? 'success' : e.status === 'RETURNED' ? 'danger' : e.status === 'SUBMITTED' ? 'info' : 'neutral'} size="sm">{t(`evaluations.status.${e.status}`)}</Badge>, sortValue: (e) => e.status },
  ];

  return (
    <PageContainer className="space-y-6">
      <div>
        {back}
        <Card className="relative overflow-hidden">
          <div className="flex flex-wrap items-center gap-6">
            <ScoreRing value={stat.average ?? 0} tone={stat.band?.tone ?? 'neutral'} size={116} stroke={11} hideValue={stat.average === null} label={t('overall')} />
            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl font-semibold tracking-tight text-fg">{supplier.name}</h1>
                <Badge tone={supplier.inErpMaster ? 'success' : 'warning'} size="sm">{supplier.inErpMaster ? t('inErp') : t('notInErp')}</Badge>
                {!supplier.active && <Badge tone="neutral" size="sm">{t('status.inactive')}</Badge>}
              </div>
              <p className="tabular text-sm text-fg-muted">{supplier.erpCode ? t('erpCodeLine', { code: supplier.erpCode }) : t('noErpCode')}</p>
              <p className="flex items-center gap-1.5 text-sm text-fg-subtle"><MapPin className="size-4 shrink-0" aria-hidden />{address || t('noAddress')}</p>
              <div className="flex items-center gap-2 pt-1">
                <span className="text-xs font-medium uppercase tracking-wide text-fg-subtle">{t('overall')}</span>
                <BandBadge band={stat.band ?? undefined} />
                {stat.average !== null && <span className="tabular text-sm font-semibold text-fg">{fmtNum(stat.average, 1)}%</span>}
              </div>
            </div>
            {canManage && (
              <SupplierActions supplier={supplier} consignments={q.consignments ?? []} busy={save.isPending || del.isPending} onEdit={() => setEditing(true)} onSetActive={(a) => void setActive(a)} onDelete={() => void remove()} />
            )}
          </div>
        </Card>
      </div>

      <div>
        <Tabs
          idPrefix="supplier"
          aria-label={supplier.name}
          value={tab}
          onChange={(k) => setTab(k as TabKey)}
          tabs={[
            { key: 'overview', label: t('tabs.overview') },
            { key: 'lots', label: t('tabs.lots'), count: ownLots.length },
            { key: 'materials', label: t('tabs.materials'), count: materials.length },
            { key: 'evaluations', label: t('tabs.evaluations'), count: evaluations.length },
          ]}
        />
        <div className="mt-5">
          <TabPanel idPrefix="supplier" tabKey="overview" active={tab === 'overview'}>
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <StatCard label={t('kpi.lots')} value={fmtNum(stat.lots, 0)} tone="brand" />
                <StatCard label={t('kpi.rejects')} value={fmtNum(stat.rejects, 0)} tone="danger" />
                <StatCard label={t('kpi.unscored')} value={fmtNum(stat.holds, 0)} tone="warning" />
                <StatCard label={t('kpi.incomplete')} value={fmtNum(stat.incomplete, 0)} hint={stat.perf.linkedOnlyAverage === null ? undefined : t('kpi.linkedOnly', { value: fmtNum(stat.perf.linkedOnlyAverage, 1) })} tone="warning" />
              </div>
              <Card>
                <CardHeader title={t('overview.decisions')} description={t('overview.decisionsHint')} />
                <div className="h-56">
                  {split.length === 0 ? <EmptyState compact title={t('overview.noLots')} /> : (
                    <DonutChart data={split.map((d) => ({ name: lt(d.label), value: d.value, tone: d.tone }))} centerValue={stat.lots} centerLabel={t('kpi.lots')} />
                  )}
                </div>
              </Card>
            </div>
          </TabPanel>
          <TabPanel idPrefix="supplier" tabKey="lots" active={tab === 'lots'}>
            <DataTable caption={t('tabs.lots')} columns={lotColumns} rows={ownLots} rowKey={(l) => l.c.id} onRowClick={(l) => nav(`${base}/consignments/${l.c.id}`)} defaultSort={{ key: 'qc', dir: 'desc' }} empty={<EmptyState compact title={t('lots.empty')} />} />
          </TabPanel>
          <TabPanel idPrefix="supplier" tabKey="materials" active={tab === 'materials'}>
            <DataTable caption={t('tabs.materials')} columns={materialColumns} rows={materials} rowKey={(m) => m.rmCode} defaultSort={{ key: 'lots', dir: 'desc' }} empty={<EmptyState compact title={t('materials.empty')} />} />
          </TabPanel>
          <TabPanel idPrefix="supplier" tabKey="evaluations" active={tab === 'evaluations'}>
            <DataTable caption={t('tabs.evaluations')} columns={evalColumns} rows={evaluations} rowKey={(e) => e.id} onRowClick={(e) => nav(`${base}/evaluations/${e.id}`)} empty={<EmptyState compact title={t('evaluations.empty')} description={t('evaluations.emptyBody')} />} />
          </TabPanel>
        </div>
      </div>

      <SupplierEditor open={editing} onClose={() => setEditing(false)} supplier={supplier} />
    </PageContainer>
  );
}
