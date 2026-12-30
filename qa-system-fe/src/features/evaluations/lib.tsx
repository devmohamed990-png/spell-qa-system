import { useTranslation } from 'react-i18next';
import type { EvaluationLine, EvaluationStatus, EvaluationTemplate, TemplateBand } from '@/domain/schemas';
import { fmtNum } from '@/domain/dates';
import { Badge, BandBadge, Card, CardHeader, cn } from '@/components/ui';
import type { ToneName } from '@/components/ui';
import { useLocalText } from '@/i18n';
import { ScoreRing } from '@/components/ui';

const STATUS_TONE: Record<EvaluationStatus, ToneName> = { DRAFT: 'neutral', SUBMITTED: 'info', APPROVED: 'success', RETURNED: 'warning' };
export const STATUSES: EvaluationStatus[] = ['DRAFT', 'SUBMITTED', 'APPROVED', 'RETURNED'];
export const statusTone = (s: EvaluationStatus): ToneName => STATUS_TONE[s];

export function StatusBadge({ status, size }: { status: EvaluationStatus; size?: 'sm' | 'md' }) {
  const { t } = useTranslation('evaluations');
  return <Badge tone={STATUS_TONE[status]} size={size}>{t(`status.${status}`)}</Badge>;
}

export interface BandRange {
  band: TemplateBand;
  from: number;
  /** exclusive upper bound; null for the top band */
  to: number | null;
}
/** Bands sorted best first with their score ranges (QA-11: lower bound inclusive). */
export function bandRanges(template: EvaluationTemplate): BandRange[] {
  const sorted = [...template.bands].sort((a, b) => b.minPercent - a.minPercent);
  return sorted.map((band, i) => ({ band, from: band.minPercent, to: i === 0 ? null : sorted[i - 1]!.minPercent }));
}

export function RangeText({ range }: { range: BandRange }) {
  const { t } = useTranslation('evaluations');
  return <>{range.to === null ? t('sheet.rangeTop', { from: range.from }) : t('sheet.range', { from: range.from, to: range.to })}</>;
}

export interface SheetData {
  lines: EvaluationLine[];
  sumPercent: number;
  batches: number;
  average: number | null;
  band: TemplateBand | null;
  incompleteCount: number;
  /** only for a live sheet (QA-13) */
  linkedOnlyAverage?: number | null;
  unscoredCount?: number;
}

/** The performance sheet: lines, sum, batches, average, band and the template band table (QA-10, QA-11, QA-13). */
export function EvaluationSheet({ data, template }: { data: SheetData; template: EvaluationTemplate }) {
  const { t } = useTranslation('evaluations');
  const lt = useLocalText();
  const ranges = bandRanges(template);
  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_20rem]">
      <Card padded={false} className="overflow-hidden">
        <div className="px-5 pt-5"><CardHeader title={t('sheet.lines')} description={t('sheet.linesHint')} /></div>
        {data.lines.length === 0 ? (
          <p className="px-5 pb-6 text-sm text-fg-subtle" role="status">{t('sheet.noLines')}</p>
        ) : (
          <div className="max-h-[28rem] overflow-auto">
            <table className="w-full text-sm">
              <caption className="sr-only">{t('sheet.lines')}</caption>
              <thead className="sticky top-0 bg-surface-2 text-xs text-fg-subtle">
                <tr>
                  <th scope="col" className="w-12 px-5 py-2 text-start font-medium">{t('sheet.sn')}</th>
                  <th scope="col" className="px-3 py-2 text-start font-medium">{t('sheet.material')}</th>
                  <th scope="col" className="px-3 py-2 text-start font-medium">{t('sheet.batch')}</th>
                  <th scope="col" className="px-5 py-2 text-end font-medium">{t('sheet.score')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {data.lines.map((l, i) => (
                  <tr key={l.consignmentId}>
                    <td className="tabular px-5 py-2 text-fg-subtle">{i + 1}</td>
                    <td className="px-3 py-2"><span className="font-medium text-fg">{l.rmName}</span> <span className="tabular text-xs text-fg-subtle">{l.qcNo}</span></td>
                    <td className="tabular px-3 py-2">{l.batchNo || '-'}</td>
                    <td className="tabular px-5 py-2 text-end">
                      {fmtNum(l.percent, 1)}%
                      {!l.complete && <span className="ms-1.5 text-xs text-warning-ink" title={t('sheet.incompleteLot')}>*</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <dl className="grid grid-cols-3 gap-px border-t border-line bg-line text-center">
          {[
            [t('sheet.sum'), fmtNum(data.sumPercent, 1), 'sum'],
            [t('sheet.batches'), String(data.batches), 'batches'],
            [t('sheet.average'), data.average === null ? '-' : `${fmtNum(data.average, 1)}%`, 'average'],
          ].map(([k, v, id]) => (
            <div key={id} className="bg-surface px-3 py-3">
              <dt className="text-xs text-fg-subtle">{k}</dt>
              <dd className="tabular text-lg font-semibold text-fg" data-testid={`sheet-${id}`}>{v}</dd>
            </div>
          ))}
        </dl>
      </Card>

      <div className="space-y-5">
        <Card className="flex flex-col items-center gap-3 text-center">
          <ScoreRing value={data.average ?? 0} tone={data.band?.tone ?? 'neutral'} size={120} stroke={11} label={t('sheet.average')} />
          {data.band ? <BandBadge band={data.band} /> : <Badge tone="neutral">{t('sheet.noBand')}</Badge>}
          <p className="text-xs text-fg-subtle">{t('sheet.bandRule')}</p>
        </Card>
        <Card>
          <CardHeader title={t('sheet.bands')} />
          <table className="w-full text-sm">
            <caption className="sr-only">{t('sheet.bands')}</caption>
            <thead className="text-xs text-fg-subtle">
              <tr>
                <th scope="col" className="pb-1.5 text-start font-medium">{t('sheet.evalScore')}</th>
                <th scope="col" className="pb-1.5 text-start font-medium">{t('sheet.class')}</th>
              </tr>
            </thead>
            <tbody>
              {ranges.map((r) => (
                <tr key={r.band.key} data-active={data.band?.key === r.band.key || undefined} className={cn(data.band?.key === r.band.key && 'bg-brand-soft font-semibold')}>
                  <td className="tabular rounded-s-md px-2 py-1.5"><RangeText range={r} /></td>
                  <td className="rounded-e-md px-2 py-1.5">{lt(r.band.label)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
        <Card>
          <dl className="space-y-3 text-sm">
            <div className="flex items-center justify-between gap-3">
              <dt className="text-fg-muted">{t('sheet.incomplete')}</dt>
              <dd className="tabular font-semibold" data-testid="sheet-incomplete">{data.incompleteCount}</dd>
            </div>
            {data.unscoredCount !== undefined && (
              <div className="flex items-center justify-between gap-3">
                <dt className="text-fg-muted">{t('sheet.unscored')}</dt>
                <dd className="tabular font-semibold">{data.unscoredCount}</dd>
              </div>
            )}
            {data.linkedOnlyAverage !== undefined && (
              <div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-fg-muted">{t('sheet.linkedOnly')}</dt>
                  <dd className="tabular font-semibold" data-testid="sheet-linked">{data.linkedOnlyAverage === null ? '-' : `${fmtNum(data.linkedOnlyAverage, 1)}%`}</dd>
                </div>
                <p className="mt-1 text-xs text-fg-subtle">{t('sheet.linkedOnlyHint')}</p>
              </div>
            )}
          </dl>
        </Card>
      </div>
    </div>
  );
}
