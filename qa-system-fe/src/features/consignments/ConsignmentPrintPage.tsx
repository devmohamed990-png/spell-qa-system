import { useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useCompanyId } from '@/app/auth';
import { useCurrentCompany } from '@/app/company';
import { useBreadcrumbs } from '@/app/layout';
import { useConsignment, useSuppliers } from '@/data/hooks';
import { fmtNum, formatDate } from '@/domain/dates';
import { resolveScores, summarize } from '@/domain/scoring';
import { ErrorState, NotFoundState, Skeleton } from '@/components/ui';
import { PrintLayout } from '@/components/print';
import { useLocalText } from '@/i18n';
import { makeResolver, useUserName } from './lib';

const MARK_ON = '\u2612'; // ballot box with X
const MARK_OFF = '\u2610'; // empty ballot box

/** Consignment Evaluation Sheet (company form `forms.consignment`), one A4 page. */
export function ConsignmentPrintPage() {
  const { t } = useTranslation('consignments');
  const lt = useLocalText();
  const { id } = useParams();
  const companyId = useCompanyId();
  const company = useCurrentCompany();
  const q = useConsignment(companyId, id);
  const suppliers = useSuppliers(companyId);
  const userName = useUserName();
  useBreadcrumbs([{ label: t('title'), to: `/c/${companyId}/consignments` }, { label: q.data?.qcNo ?? '...', to: `/c/${companyId}/consignments/${id}` }, { label: t('print.title') }]);

  if (q.isError) return <div className="mx-auto max-w-xl p-10"><ErrorState error={q.error} onRetry={() => void q.refetch()} /></div>;
  if (!company || q.isPending) return <div className="mx-auto max-w-3xl space-y-3 p-10" role="status" aria-busy><Skeleton className="h-10 w-full" /><Skeleton className="h-96 w-full" /></div>;
  const c = q.data;
  if (!c) return <div className="mx-auto max-w-xl p-10"><NotFoundState /></div>;

  const template = makeResolver(company).templateFor(c.templateVersion);
  const resolved = resolveScores(template, c.decision, c.scores);
  const sum = summarize(template, c.scores, c.decision);
  const supplier = suppliers.data?.find((s) => s.id === c.supplierId);
  const cell = 'border border-black px-2 py-1 align-top';
  const label = `${cell} w-[22%] bg-neutral-100 font-semibold print:bg-transparent`;

  return (
    <PrintLayout company={company} form={company.forms.consignment} subtitle={c.qcNo} preparedBy={userName(c.createdBy)} reviewedBy="">
      <section aria-label={t('print.fields')}>
        <table className="w-full border-collapse text-[9.5pt]">
          <tbody>
            <tr>
              <th scope="row" className={`${label} text-start`}>{t('field.rmName')}</th>
              <td className={cell}>{c.rmName}</td>
              <th scope="row" className={`${label} text-start`}>{t('field.rmCode')}</th>
              <td className={`${cell} tabular`}>{c.rmCode}</td>
            </tr>
            <tr>
              <th scope="row" className={`${label} text-start`}>{t('print.batch')}</th>
              <td className={`${cell} tabular`}>{c.supplierBatchNo}</td>
              <th scope="row" className={`${label} text-start`}>{t('field.qcNo')}</th>
              <td className={`${cell} tabular`}>{c.qcNo}</td>
            </tr>
            <tr>
              <th scope="row" className={`${label} text-start`}>{t('field.mfgDate')}</th>
              <td className={`${cell} tabular`}>{formatDate(c.mfgDate)}</td>
              <th scope="row" className={`${label} text-start`}>{t('field.expDate')}</th>
              <td className={`${cell} tabular`}>{formatDate(c.expDate)}</td>
            </tr>
            <tr>
              <th scope="row" className={`${label} text-start`}>{t('field.manufacturer')}</th>
              <td className={cell}>{c.manufacturerName}{c.manufacturerCountry ? ` (${c.manufacturerCountry})` : ''}</td>
              <th scope="row" className={`${label} text-start`}>{t('print.supplierBroker')}</th>
              <td className={cell}>{supplier?.name ?? c.supplierId}</td>
            </tr>
          </tbody>
        </table>
      </section>

      <section aria-label={t('print.criteria')} className="mt-4">
        <table className="w-full border-collapse text-[9.5pt]">
          <thead>
            <tr className="bg-neutral-100 print:bg-transparent">
              <th scope="col" className={`${cell} w-10 text-center`}>{t('print.sn')}</th>
              <th scope="col" className={`${cell} text-start`}>{t('print.criterion')}</th>
              <th scope="col" className={`${cell} w-14 text-center`}>{t('print.weight')}</th>
              <th scope="col" className={`${cell} text-start`}>{t('print.option')}</th>
              <th scope="col" className={`${cell} w-14 text-center`}>{t('print.points')}</th>
            </tr>
          </thead>
          <tbody>
            {template.criteria.map((cr, i) =>
              cr.options.map((o, j) => {
                const on = resolved[cr.key] === o.key;
                return (
                  <tr key={`${cr.key}-${o.key}`} className={on ? 'font-semibold' : undefined} data-chosen={on || undefined}>
                    {j === 0 && <td rowSpan={cr.options.length} className={`${cell} tabular text-center`}>{i + 1}</td>}
                    {j === 0 && <td rowSpan={cr.options.length} className={`${cell} font-semibold`}>{lt(cr.label)}</td>}
                    {j === 0 && <td rowSpan={cr.options.length} className={`${cell} tabular text-center`}>{cr.weight}</td>}
                    <td className={cell}>
                      <span aria-hidden className="me-1.5 font-mono">{on ? MARK_ON : MARK_OFF}</span>
                      <span className="sr-only">{on ? t('detail.chosen') : ''}</span>
                      {lt(o.label)}
                    </td>
                    <td className={`${cell} tabular text-center`}>{o.points}</td>
                  </tr>
                );
              }),
            )}
          </tbody>
          <tfoot>
            <tr className="font-bold">
              <td colSpan={2} className={`${cell} text-end`}>{t('print.total')}</td>
              <td className={`${cell} tabular text-center`}>{sum.max}</td>
              <td className={`${cell} text-end`}>{t('print.totalScore')} ({fmtNum(sum.percent, 1)}%)</td>
              <td className={`${cell} tabular text-center`}>{sum.points}</td>
            </tr>
          </tfoot>
        </table>
      </section>

      <section aria-label={t('print.decision')} className="mt-4 border border-black p-2 text-[10pt]">
        <span className="font-semibold">{t('print.decision')}: </span>
        {template.decisions.map((d) => (
          <span key={d.key} className="me-5 inline-block">
            <span aria-hidden className="me-1 font-mono">{c.decision === d.key ? MARK_ON : MARK_OFF}</span>
            <span className={c.decision === d.key ? 'font-bold' : undefined}>{lt(d.label)}</span>
          </span>
        ))}
      </section>
      {c.remarks && <p className="mt-2 border border-black p-2 text-[9pt]"><span className="font-semibold">{t('field.remarks')}: </span>{c.remarks}</p>}
    </PrintLayout>
  );
}
