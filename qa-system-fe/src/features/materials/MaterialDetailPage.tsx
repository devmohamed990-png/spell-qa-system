import { useMemo } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ClipboardCheck, ShieldAlert } from 'lucide-react';
import { Can, useCompanyId } from '@/app/auth';
import { useCurrentCompany } from '@/app/company';
import { PageContainer, useBreadcrumbs } from '@/app/layout';
import { useConsignments, useSuppliers } from '@/data/hooks';
import { fmtNum, formatDate } from '@/domain/dates';
import {
  ButtonLink, Card, CardHeader, DataTable, DecisionBadge, ErrorState, NotFoundState, PageHeader, ScoreRing, Skeleton, StatCard, StatGrid, type Column,
} from '@/components/ui';
import { buildRows, ExpiryBadge, scoreTone, today, TypeBadge, type ConsignmentRow } from '@/features/consignments/lib';
import { deriveMaterials } from './lib';

export function MaterialDetailPage() {
  const { t } = useTranslation('materials');
  const { rmCode: raw } = useParams();
  const rmCode = decodeURIComponent(raw ?? '');
  const nav = useNavigate();
  const companyId = useCompanyId();
  const company = useCurrentCompany();
  const consignments = useConsignments(companyId);
  const suppliers = useSuppliers(companyId);
  useBreadcrumbs([{ label: t('title'), to: `/c/${companyId}/materials` }, { label: rmCode }]);

  const material = useMemo(
    () => (company && consignments.data ? deriveMaterials(buildRows(consignments.data, suppliers.data ?? [], company, today())).find((m) => m.rmCode === rmCode) : undefined),
    [company, consignments.data, suppliers.data, rmCode],
  );

  if (consignments.isError) return <PageContainer><ErrorState error={consignments.error} onRetry={() => void consignments.refetch()} /></PageContainer>;
  if (!company || consignments.isPending) return <PageContainer><div className="space-y-4" role="status" aria-busy><Skeleton className="h-10 w-64" /><Skeleton className="h-64 w-full" /></div></PageContainer>;
  if (!material) return <PageContainer><NotFoundState actions={<ButtonLink to={`/c/${companyId}/materials`}>{t('detail.backToList')}</ButtonLink>} /></PageContainer>;

  const names = new Map((suppliers.data ?? []).map((s) => [s.id, s.name]));
  const bySupplier = material.supplierIds
    .map((id) => {
      const lots = material.lots.filter((l) => l.c.supplierId === id);
      return { id, name: names.get(id) ?? id, lots: lots.length, average: lots.reduce((s, l) => s + l.summary.percent, 0) / lots.length, rejects: lots.filter((l) => l.decision?.tone === 'danger').length };
    })
    .sort((a, b) => a.name.localeCompare(b.name));

  const columns: Column<ConsignmentRow>[] = [
    { key: 'qc', header: t('lots.qcNo'), cell: (r) => <span className="tabular font-medium">{r.c.qcNo}</span>, sortValue: (r) => r.c.serial },
    { key: 'batch', header: t('lots.batch'), cell: (r) => <span className="tabular">{r.c.supplierBatchNo || '-'}</span>, sortValue: (r) => r.c.supplierBatchNo, hideBelow: 'sm' },
    { key: 'supplier', header: t('lots.supplier'), cell: (r) => r.supplier?.name ?? r.c.supplierId, sortValue: (r) => r.supplier?.name ?? '', hideBelow: 'md' },
    {
      key: 'exp', header: t('lots.exp'), sortValue: (r) => r.c.expDate, hideBelow: 'md',
      cell: (r) => <span className="tabular inline-flex items-center gap-1.5">{formatDate(r.c.expDate) || '-'}<ExpiryBadge status={r.expiry} /></span>,
    },
    { key: 'decision', header: t('lots.decision'), cell: (r) => <DecisionBadge decision={r.decision} size="sm" />, sortValue: (r) => r.c.decision },
    { key: 'score', header: t('lots.score'), cell: (r) => <span className="tabular font-medium">{fmtNum(r.summary.percent, 1)}%</span>, sortValue: (r) => r.summary.percent, numeric: true },
  ];

  return (
    <PageContainer>
      <PageHeader
        title={material.rmName}
        description={<span className="inline-flex items-center gap-2"><span className="tabular">{material.rmCode}</span><TypeBadge type={material.type} /></span>}
        actions={
          <Can perm="evaluation.manage">
            <ButtonLink to={`/c/${companyId}/evaluations/new?rmCode=${encodeURIComponent(material.rmCode)}`} variant="primary" icon={<ClipboardCheck className="size-4" aria-hidden />}>
              {t('detail.startEvaluation')}
            </ButtonLink>
          </Can>
        }
      />
      <div className="space-y-5">
        <div className="grid items-stretch gap-5 lg:grid-cols-[auto_1fr]">
          <Card className="flex items-center justify-center">
            <ScoreRing value={material.average ?? 0} tone={scoreTone(material.lots[0]?.band ?? null)} size={120} stroke={11} label={t('col.average')} />
          </Card>
          <StatGrid className="xl:grid-cols-3">
            <StatCard label={t('col.lots')} value={material.lots.length} />
            <StatCard label={t('col.suppliers')} value={material.supplierIds.length} tone="info" />
            <StatCard label={t('col.rejects')} value={material.rejects} tone="danger" icon={<ShieldAlert />} />
          </StatGrid>
        </div>

        <Card>
          <CardHeader title={t('detail.suppliers')} description={t('detail.suppliersHint')} />
          <ul className="divide-y divide-line">
            {bySupplier.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <Link to={`/c/${companyId}/suppliers/${s.id}`} className="font-medium text-fg hover:text-brand-ink hover:underline">{s.name}</Link>
                  <p className="tabular text-xs text-fg-subtle">{t('detail.supplierStats', { lots: s.lots, average: fmtNum(s.average, 1), rejects: s.rejects })}</p>
                </div>
                <Can perm="evaluation.manage">
                  <ButtonLink size="sm" to={`/c/${companyId}/evaluations/new?supplierId=${encodeURIComponent(s.id)}&rmCode=${encodeURIComponent(material.rmCode)}`}>{t('detail.evaluateSupplier')}</ButtonLink>
                </Can>
              </li>
            ))}
          </ul>
        </Card>

        <div>
          <h2 className="mb-3 text-[15px] font-semibold text-fg">{t('detail.lots')}</h2>
          <DataTable caption={t('detail.lots')} columns={columns} rows={material.lots} rowKey={(r) => r.c.id} onRowClick={(r) => nav(`/c/${companyId}/consignments/${r.c.id}`)} defaultSort={{ key: 'qc', dir: 'desc' }} />
        </div>
      </div>
    </PageContainer>
  );
}
