import type { EvaluationTemplate, TemplateCriterion, TemplateDecision } from './schemas';

export type Scores = Record<string, string | null>;

export const decisionOf = (t: EvaluationTemplate, key: string): TemplateDecision | undefined =>
  t.decisions.find((d) => d.key === key);

export const criterionOf = (t: EvaluationTemplate, key: string): TemplateCriterion | undefined =>
  t.criteria.find((c) => c.key === key);

/** True when the decision is linked to a criterion but sets no option (ADWIA Hold): the lot is not scored (R-8). */
export function isUnscoredDecision(t: EvaluationTemplate, decisionKey: string): boolean {
  const d = decisionOf(t, decisionKey);
  return !!d && d.linkedCriterion !== null && d.linkedOption === null;
}

/** The criterion locked by the decision (R-3), or null. */
export function lockedCriterion(t: EvaluationTemplate, decisionKey: string): string | null {
  const d = decisionOf(t, decisionKey);
  return d?.linkedCriterion ?? null;
}

/** Applies the decision link (R-3): the linked criterion gets the linked option (or null = not scored). */
export function resolveScores(t: EvaluationTemplate, decisionKey: string, scores: Scores): Scores {
  const out: Scores = {};
  for (const c of t.criteria) out[c.key] = scores[c.key] ?? null;
  const d = decisionOf(t, decisionKey);
  if (d?.linkedCriterion && d.linkedCriterion in out) out[d.linkedCriterion] = d.linkedOption;
  return out;
}

export function criterionPoints(c: TemplateCriterion, optionKey: string | null | undefined): number | null {
  if (!optionKey) return null;
  const o = c.options.find((x) => x.key === optionKey);
  return o ? o.points : null;
}

/** Points of a consignment: sum of scored options after the decision link (R-5). */
export function pointsFor(t: EvaluationTemplate, scores: Scores, decisionKey: string): number {
  const r = resolveScores(t, decisionKey, scores);
  return t.criteria.reduce((sum, c) => sum + (criterionPoints(c, r[c.key]) ?? 0), 0);
}

export const maxPoints = (t: EvaluationTemplate): number => t.criteria.reduce((s, c) => s + c.weight, 0);

export function percent(t: EvaluationTemplate, points: number): number {
  const max = maxPoints(t);
  return max === 0 ? 0 : (points / max) * 100;
}

export function isComplete(t: EvaluationTemplate, scores: Scores, decisionKey: string): boolean {
  const r = resolveScores(t, decisionKey, scores);
  return t.criteria.every((c) => criterionPoints(c, r[c.key]) !== null);
}

export function scoredCount(t: EvaluationTemplate, scores: Scores, decisionKey: string): number {
  const r = resolveScores(t, decisionKey, scores);
  return t.criteria.filter((c) => criterionPoints(c, r[c.key]) !== null).length;
}

export interface ScoreSummary {
  points: number;
  max: number;
  percent: number;
  complete: boolean;
  scored: number;
  total: number;
}

export function summarize(t: EvaluationTemplate, scores: Scores, decisionKey: string): ScoreSummary {
  const points = pointsFor(t, scores, decisionKey);
  const scored = scoredCount(t, scores, decisionKey);
  return {
    points,
    max: maxPoints(t),
    percent: percent(t, points),
    complete: scored === t.criteria.length,
    scored,
    total: t.criteria.length,
  };
}

/** Points of the decision-linked criterion only (QA-13). */
export function linkedCriterionKey(t: EvaluationTemplate): string | null {
  return t.decisions.find((d) => d.linkedCriterion)?.linkedCriterion ?? null;
}
