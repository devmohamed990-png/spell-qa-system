import { useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useCompanyId } from '@/app/auth';
import { useCurrentCompany } from '@/app/company';
import { useBreadcrumbs } from '@/app/layout';
import { useEvaluation, useSuppliers } from '@/data/hooks';
import { fmtNum, formatDate } from '@/domain/dates';
import { ErrorState, NotFoundState, Skeleton } from '@/components/ui';
import { PrintLayout } from '@/components/print';
import { makeResolver, useUserName } from '@/features/consignments/lib';
import { useLocalText } from '@/i18n';
import { bandRanges, RangeText } from './lib';

/** Supplier Performance Evaluation Sheet (company form `forms.performance`). */
export function EvaluationPrintPage() {
  const { t } = useTranslation('evaluations');
  const lt = useLocalText();
  const { id } = useParams();
  const companyId = useCompanyId();
  const company = useCurrentCompany();
  const q = useEvaluation(companyId, id);
  const suppliers = useSuppliers(companyId);
  const userName = useUserName();
  useBreadcrumbs([{ label: t('title'), to: `/c/${companyId}/evaluations` }, { label: q.data?.number ?? '...', to: `/c/${companyId}/evaluations/${id}` }, { label: t('print.title') }]);

  if (q.isError) return <div className="mx-auto max-w-xl p-10"><ErrorState error={q.error} onRetry={() => void q.refetch()} /></div>;
  if (!company || q.isPending) return <div className="mx-auto max-w-3xl space-y-3 p-10" role="status" aria-busy><Skeleton className="h-10 w-full" /><Skeleton className="h-96 w-full" /></div>;
  const ev = q.data;
  if (!ev) return <div className="mx-auto max-w-xl p-10"><NotFoundState /></div>;

  const template = makeResolver(company).templateFor(ev.templateVersion);
  const supplier = suppliers.data?.find((s) => s.id === ev.supplierId);
  const address = [supplier?.street, supplier?.city, supplier?.country].filter(Boolean).join(', ');
  const ranges = bandRanges(template);
  const cell = 'border border-black px-2 py-1 align-top';
  const period = [formatDate(ev.periodFrom), formatDate(ev.periodTo)].filter(Boolean).join(' - ');

  return (
    <PrintLayout
      company={company}
      form={company.forms.performance}
      subtitle={ev.number}
      preparedBy={`${userName(ev.preparedBy)} ${formatDate(ev.preparedAt)}`.trim()}
      reviewedBy={ev.reviewedBy ? `${userName(ev.reviewedBy)} ${formatDate(ev.reviewedAt)}`.trim() : ''}
    >
      <table className="w-full border-collapse text-[9.5pt]">
        <tbody>
          <tr>
            <th scope="row" className={`${cell} w-[26%] text-start font-semibold`}>{t('print.supplierBroker')}</th>
            <td className={cell}>{supplier?.name ?? ev.supplierId}</td>
          </tr>
          <tr>
            <th scope="row" className={`${cell} text-start font-semibold`}>{t('print.address')}</th>
            <td className={cell}>{address || '-'}</td>
          </tr>
          <tr>
            <th scope="row" className={`${cell} text-start font-semibold`}>{t('print.scope')}</th>
            <td className={cell}>{ev.rmCode ?? t('list.allMaterials')}{period ? ` · ${period}` : ''}</td>
          </tr>
        </tbody>
      </table>

      <table className="mt-4 w-full border-collapse text-[9.5pt]">
        <caption className="sr-only">{t('sheet.lines')}</caption>
        <thead>
          <tr className="bg-neutral-100 print:bg-transparent">
            <th scope="col" className={`${cell} w-10 text-center`}>{t('sheet.sn')}</th>
            <th scope="col" className={`${cell} text-start`}>{t('print.materialName')}</th>
            <th scope="col" className={`${cell} text-start`}>{t('print.batchNo')}</th>
            <th scope="col" className={`${cell} w-24 text-center`}>{t('sheet.score')}</th>
          </tr>
        </thead>
        <tbody>
          {ev.lines.map((l, i) => (
            <tr key={l.consignmentId}>
              <td className={`${cell} tabular text-center`}>{i + 1}</td>
              <td className={cell}>{l.rmName}</td>
              <td className={`${cell} tabular`}>{l.batchNo}</td>
              <td className={`${cell} tabular text-center`}>{fmtNum(l.percent, 1)}%</td>
            </tr>
          ))}
        </tbody>
        <tfoot className="font-bold">
          <tr><td colSpan={3} className={`${cell} text-end`}>{t('print.sum')}</td><td className={`${cell} tabular text-center`}>{fmtNum(ev.sumPercent, 1)}</td></tr>
          <tr><td colSpan={3} className={`${cell} text-end`}>{t('print.totalBatches')}</td><td className={`${cell} tabular text-center`}>{ev.batches}</td></tr>
          <tr><td colSpan={3} className={`${cell} text-end`}>{t('print.average')}</td><td className={`${cell} tabular text-center`}>{ev.batches === 0 ? '-' : `${fmtNum(ev.average, 1)}%`}</td></tr>
        </tfoot>
      </table>

      <table className="mt-4 w-full border-collapse text-[9.5pt]">
        <caption className="sr-only">{t('sheet.bands')}</caption>
        <thead>
          <tr className="bg-neutral-100 print:bg-transparent">
            <th scope="col" className={`${cell} text-start`}>{t('sheet.evalScore')}</th>
            <th scope="col" className={`${cell} text-start`}>{t('sheet.class')}</th>
          </tr>
        </thead>
        <tbody>
          {ranges.map((r) => (
            <tr key={r.band.key} className={r.band.key === ev.bandKey ? 'font-bold' : undefined} data-active={r.band.key === ev.bandKey || undefined}>
              <td className={`${cell} tabular`}><RangeText range={r} /></td>
              <td className={cell}>
                <span aria-hidden className="me-1.5 font-mono">{r.band.key === ev.bandKey ? '\u2612' : '\u2610'}</span>
                {lt(r.band.label)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </PrintLayout>
  );
}
