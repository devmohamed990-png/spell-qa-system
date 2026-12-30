import type { Consignment, EvaluationLine, EvaluationTemplate, TemplateBand } from './schemas';
import {
  criterionOf,
  criterionPoints,
  isUnscoredDecision,
  linkedCriterionKey,
  pointsFor,
  percent,
  resolveScores,
  summarize,
} from './scoring';

/** R-7 / QA-11: first band (sorted by minPercent descending) whose minPercent <= value; inclusive. */
export function bandFor(t: EvaluationTemplate, pct: number | null): TemplateBand | null {
  if (pct === null || Number.isNaN(pct)) return null;
  const sorted = [...t.bands].sort((a, b) => b.minPercent - a.minPercent);
  return sorted.find((b) => pct >= b.minPercent) ?? null;
}

export interface PerformanceOptions {
  supplierId: string;
  rmCode?: string | null;
  periodFrom?: string | null;
  periodTo?: string | null;
  includeUnscored: boolean;
}

export interface PerformanceResult {
  lines: EvaluationLine[];
  sumPercent: number;
  batches: number;
  average: number | null;
  band: TemplateBand | null;
  incompleteCount: number;
  unscoredCount: number;
  linkedOnlyAverage: number | null;
}

/** The date a lot is placed in a period: received date when present, else the Mfg. date (Q6). */
export const periodDate = (c: Consignment): string | null => c.receivedDate ?? c.mfgDate;

export function selectConsignments(all: Consignment[], o: PerformanceOptions, templateFor: (v: number) => EvaluationTemplate) {
  return all.filter((c) => {
    if (c.supplierId !== o.supplierId) return false;
    if (o.rmCode && c.rmCode !== o.rmCode) return false;
    const d = periodDate(c);
    if (o.periodFrom && (!d || d < o.periodFrom)) return false;
    if (o.periodTo && (!d || d > o.periodTo)) return false;
    if (!o.includeUnscored && isUnscoredDecision(templateFor(c.templateVersion), c.decision)) return false;
    return true;
  });
}

/** R-6, R-8, QA-10, QA-12, QA-13: pure supplier performance calculation, band from the template of `activeTemplate`. */
export function performance(
  all: Consignment[],
  o: PerformanceOptions,
  templateFor: (version: number) => EvaluationTemplate,
  activeTemplate: EvaluationTemplate,
): PerformanceResult {
  const chosen = selectConsignments(all, o, templateFor);
  const linkKey = linkedCriterionKey(activeTemplate);
  let incomplete = 0;
  let unscored = 0;
  let linkedSum = 0;
  const lines: EvaluationLine[] = chosen.map((c) => {
    const t = templateFor(c.templateVersion);
    const s = summarize(t, c.scores, c.decision);
    if (!s.complete) incomplete += 1;
    if (isUnscoredDecision(t, c.decision)) unscored += 1;
    if (linkKey) {
      const crit = criterionOf(t, linkKey);
      const pts = crit ? criterionPoints(crit, resolveScores(t, c.decision, c.scores)[linkKey]) : null;
      linkedSum += crit && pts !== null ? (pts / crit.weight) * 100 : 0;
    }
    return {
      consignmentId: c.id,
      qcNo: c.qcNo,
      rmName: c.rmName,
      batchNo: c.supplierBatchNo,
      points: pointsFor(t, c.scores, c.decision),
      percent: percent(t, pointsFor(t, c.scores, c.decision)),
      complete: s.complete,
    };
  });
  const batches = lines.length;
  const sumPercent = lines.reduce((s, l) => s + l.percent, 0);
  const average = batches === 0 ? null : sumPercent / batches;
  return {
    lines,
    sumPercent,
    batches,
    average,
    band: bandFor(activeTemplate, average),
    incompleteCount: incomplete,
    unscoredCount: unscored,
    linkedOnlyAverage: batches === 0 || !linkKey ? null : linkedSum / batches,
  };
}
