import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Link2, Pencil, Printer } from 'lucide-react';
import { Can, useCompanyId } from '@/app/auth';
import { useCurrentCompany } from '@/app/company';
import { PageContainer, useBreadcrumbs } from '@/app/layout';
import { useConsignment, useConsignments, useEvaluations, useRepeatGroups, useSuppliers } from '@/data/hooks';
import { fmtNum, formatDate, formatDateTime } from '@/domain/dates';
import {
  Badge, ButtonLink, Card, CardHeader, DecisionBadge, ErrorState, NotFoundState, PageHeader, ScoreRing, Skeleton,
} from '@/components/ui';
import { StatusBadge } from '@/features/evaluations/lib';
import { CriteriaBreakdown } from './CriteriaBreakdown';
import { buildRows, ExpiryBadge, scoreTone, today, TypeBadge, useUserName } from './lib';

function Item({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-medium text-fg-subtle">{label}</dt>
      <dd className="mt-0.5 break-words text-sm text-fg">{children || <span className="text-fg-subtle">-</span>}</dd>
    </div>
  );
}

export function ConsignmentDetailPage() {
  const { t } = useTranslation('consignments');
  const { id } = useParams();
  const companyId = useCompanyId();
  const company = useCurrentCompany();
  const q = useConsignment(companyId, id);
  const all = useConsignments(companyId);
  const suppliers = useSuppliers(companyId);
  const groups = useRepeatGroups(companyId);
  const evaluations = useEvaluations(companyId);
  const userName = useUserName();
  const c = q.data;
  useBreadcrumbs([{ label: t('title'), to: `/c/${companyId}/consignments` }, { label: c?.qcNo ?? '...' }]);

  if (q.isError) return <PageContainer><ErrorState error={q.error} onRetry={() => void q.refetch()} /></PageContainer>;
  if (!company || q.isPending || suppliers.isPending) {
    return (
      <PageContainer>
        <div className="space-y-4" role="status" aria-busy>
          <Skeleton className="h-10 w-72" />
          <Skeleton className="h-40 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      </PageContainer>
    );
  }
  if (!c) return <PageContainer><NotFoundState actions={<ButtonLink to={`/c/${companyId}/consignments`}>{t('detail.backToList')}</ButtonLink>} /></PageContainer>;

  const row = buildRows([c], suppliers.data ?? [], company, today())[0]!;
  const group = c.repeatGroupId ? groups.data?.find((g) => g.id === c.repeatGroupId) : undefined;
  const repeats = group ? (all.data ?? []).filter((x) => group.consignmentIds.includes(x.id) && x.id !== c.id) : [];
  const inEvaluations = (evaluations.data ?? []).filter((e) => e.lines.some((l) => l.consignmentId === c.id));
  const base = `/c/${companyId}`;

  return (
    <PageContainer>
      <PageHeader
        title={<span className="tabular">{c.qcNo}</span>}
        description={`${c.rmCode} · ${c.rmName}`}
        meta={<DecisionBadge decision={row.decision} />}
        actions={
          <>
            <ButtonLink to={`/c/${companyId}/consignments/${c.id}/print`} variant="secondary" icon={<Printer className="size-4" aria-hidden />}>{t('detail.print')}</ButtonLink>
            <Can perm="consignment.manage">
              <ButtonLink to={`/c/${companyId}/consignments/${c.id}/edit`} variant="primary" icon={<Pencil className="size-4" aria-hidden />}>{t('detail.edit')}</ButtonLink>
            </Can>
          </>
        }
      />

      <div className="space-y-5">
        <Card className="flex flex-col items-start gap-6 sm:flex-row sm:items-center">
          <ScoreRing value={row.summary.percent} tone={scoreTone(row.band)} size={132} stroke={12} label={t('detail.score')} />
          <div className="grid flex-1 grid-cols-2 gap-x-8 gap-y-4 sm:grid-cols-4">
            <Item label={t('detail.points')}><span className="tabular text-xl font-semibold">{row.summary.points} / {row.summary.max}</span></Item>
            <Item label={t('detail.percent')}><span className="tabular text-xl font-semibold">{fmtNum(row.summary.percent, 1)}%</span></Item>
            <Item label={t('detail.completeness')}>
              <span className="tabular">{row.summary.scored}/{row.summary.total}</span>{' '}
              <Badge tone={row.summary.complete ? 'success' : 'warning'} size="sm">{row.summary.complete ? t('detail.complete') : t('detail.incomplete')}</Badge>
            </Item>
            <Item label={t('detail.expiry')}>
              <span className="inline-flex flex-wrap items-center gap-2">
                <span className="tabular">{formatDate(c.expDate)}</span>
                <ExpiryBadge status={row.expiry} />
              </span>
            </Item>
          </div>
        </Card>

        <div className="grid gap-5 lg:grid-cols-3">
          <Card>
            <CardHeader title={t('detail.material')} />
            <dl className="grid grid-cols-2 gap-4">
              <Item label={t('field.rmCode')}><span className="tabular">{c.rmCode}</span></Item>
              <Item label={t('field.type')}><TypeBadge type={row.type} /></Item>
              <div className="col-span-2"><Item label={t('field.rmName')}>{c.rmName}</Item></div>
              <Item label={t('field.qcNo')}><span className="tabular">{c.qcNo}</span></Item>
              <Item label={t('field.templateVersion')}><span className="tabular">v{c.templateVersion}</span></Item>
              <Item label={t('field.supplierBatch')}><span className="tabular">{c.supplierBatchNo}</span></Item>
              <Item label={t('field.sapBatch')}><span className="tabular">{c.sapBatchNo}</span></Item>
            </dl>
          </Card>
          <Card>
            <CardHeader title={t('detail.sourcing')} />
            <dl className="grid grid-cols-2 gap-4">
              <div className="col-span-2">
                <Item label={t('field.supplier')}>
                  {row.supplier ? <Link className="font-medium text-brand-ink hover:underline" to={`${base}/suppliers/${row.supplier.id}`}>{row.supplier.name}</Link> : c.supplierId}
                </Item>
              </div>
              <div className="col-span-2"><Item label={t('field.manufacturer')}>{c.manufacturerName}</Item></div>
              <Item label={t('field.country')}>{c.manufacturerCountry}</Item>
              <Item label={t('field.decision')}><DecisionBadge decision={row.decision} size="sm" /></Item>
            </dl>
          </Card>
          <Card>
            <CardHeader title={t('detail.dates')} />
            <dl className="grid grid-cols-2 gap-4">
              <Item label={t('field.mfgDate')}><span className="tabular">{formatDate(c.mfgDate)}</span></Item>
              <Item label={t('field.expDate')}><span className="tabular">{formatDate(c.expDate)}</span></Item>
              <Item label={t('field.receivedDate')}><span className="tabular">{formatDate(c.receivedDate)}</span></Item>
              <Item label={t('field.remarks')}>{c.remarks}</Item>
              <Item label={t('detail.created')}><span className="text-xs">{userName(c.createdBy)} {formatDateTime(c.createdAt)}</span></Item>
              <Item label={t('detail.updated')}><span className="text-xs">{userName(c.updatedBy)} {formatDateTime(c.updatedAt)}</span></Item>
            </dl>
          </Card>
        </div>

        <Card>
          <CardHeader title={t('detail.breakdown')} description={t('detail.breakdownHint')} />
          <CriteriaBreakdown template={row.template} scores={c.scores} decision={c.decision} />
        </Card>

        <div className="grid gap-5 lg:grid-cols-2">
          <Card>
            <CardHeader title={t('detail.repeated')} description={t('detail.repeatedHint')} />
            {repeats.length === 0 ? (
              <p className="text-sm text-fg-subtle">{t('detail.noRepeated')}</p>
            ) : (
              <ul className="divide-y divide-line">
                {repeats.map((r) => (
                  <li key={r.id}>
                    <Link to={`${base}/consignments/${r.id}`} className="flex items-center justify-between gap-3 py-2.5 text-sm hover:text-brand-ink">
                      <span className="flex items-center gap-2"><Link2 className="size-4 text-fg-subtle" aria-hidden /><span className="tabular font-medium">{r.qcNo}</span><span className="text-fg-subtle">{r.supplierBatchNo}</span></span>
                      <span className="tabular text-xs text-fg-subtle">{formatDate(r.mfgDate)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card>
            <CardHeader title={t('detail.evaluations')} description={t('detail.evaluationsHint')} />
            {inEvaluations.length === 0 ? (
              <p className="text-sm text-fg-subtle">{t('detail.noEvaluations')}</p>
            ) : (
              <ul className="divide-y divide-line">
                {inEvaluations.map((e) => (
                  <li key={e.id}>
                    <Link to={`${base}/evaluations/${e.id}`} className="flex items-center justify-between gap-3 py-2.5 text-sm hover:text-brand-ink">
                      <span className="tabular font-medium">{e.number}</span>
                      <span className="flex items-center gap-3"><span className="tabular text-xs text-fg-subtle">{fmtNum(e.average, 1)}%</span><StatusBadge status={e.status} size="sm" /></span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </PageContainer>
  );
}
