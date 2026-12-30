import type { Company, Consignment, EvaluationTemplate } from './schemas';

export type TemplateIssue =
  | 'NO_CRITERIA' | 'WEIGHT_NOT_POSITIVE' | 'OPTION_OUT_OF_RANGE' | 'NO_FULL_OPTION' | 'DUPLICATE_KEY'
  | 'NO_DECISIONS' | 'BAD_DECISION_LINK' | 'BANDS_EMPTY' | 'BANDS_DUPLICATE_MIN' | 'NO_ZERO_BAND' | 'EMPTY_KEY' | 'NO_OPTIONS';

export interface TemplateError { code: TemplateIssue; detail?: string }

/** QA-27: template validity. */
export function validateTemplate(t: EvaluationTemplate): TemplateError[] {
  const errors: TemplateError[] = [];
  const add = (code: TemplateIssue, detail?: string) => errors.push({ code, detail });
  if (t.criteria.length === 0) add('NO_CRITERIA');
  const critKeys = new Set<string>();
  for (const c of t.criteria) {
    if (!c.key.trim()) add('EMPTY_KEY', 'criterion');
    if (critKeys.has(c.key)) add('DUPLICATE_KEY', c.key);
    critKeys.add(c.key);
    if (!(c.weight > 0)) add('WEIGHT_NOT_POSITIVE', c.key);
    if (c.options.length === 0) add('NO_OPTIONS', c.key);
    const optKeys = new Set<string>();
    for (const o of c.options) {
      if (!o.key.trim()) add('EMPTY_KEY', c.key);
      if (optKeys.has(o.key)) add('DUPLICATE_KEY', `${c.key}.${o.key}`);
      optKeys.add(o.key);
      if (o.points < 0 || o.points > c.weight) add('OPTION_OUT_OF_RANGE', `${c.key}.${o.key}`);
    }
    if (c.options.length > 0 && !c.options.some((o) => o.points === c.weight)) add('NO_FULL_OPTION', c.key);
  }
  if (t.decisions.length === 0) add('NO_DECISIONS');
  const decKeys = new Set<string>();
  for (const d of t.decisions) {
    if (!d.key.trim()) add('EMPTY_KEY', 'decision');
    if (decKeys.has(d.key)) add('DUPLICATE_KEY', d.key);
    decKeys.add(d.key);
    if (d.linkedCriterion) {
      const c = t.criteria.find((x) => x.key === d.linkedCriterion);
      if (!c || (d.linkedOption !== null && !c.options.some((o) => o.key === d.linkedOption))) add('BAD_DECISION_LINK', d.key);
    } else if (d.linkedOption) add('BAD_DECISION_LINK', d.key);
  }
  if (t.bands.length === 0) add('BANDS_EMPTY');
  const mins = new Set<number>();
  const bandKeys = new Set<string>();
  for (const b of t.bands) {
    if (mins.has(b.minPercent)) add('BANDS_DUPLICATE_MIN', String(b.minPercent));
    mins.add(b.minPercent);
    if (bandKeys.has(b.key)) add('DUPLICATE_KEY', b.key);
    bandKeys.add(b.key);
  }
  if (t.bands.length > 0 && !mins.has(0)) add('NO_ZERO_BAND');
  return errors;
}

export const sortBands = (t: EvaluationTemplate): EvaluationTemplate => ({
  ...t,
  bands: [...t.bands].sort((a, b) => b.minPercent - a.minPercent),
});

const stable = (t: EvaluationTemplate) => JSON.stringify({ criteria: t.criteria, decisions: t.decisions, bands: t.bands });
export const templateChanged = (a: EvaluationTemplate, b: EvaluationTemplate) => stable(a) !== stable(b);

/**
 * QA-22 / R-14: saving an edited template. When scored consignments exist for the active version the edit becomes
 * a new version and becomes active; otherwise the version is edited in place.
 */
export function applyTemplateEdit(company: Company, edited: EvaluationTemplate, consignments: Pick<Consignment, 'templateVersion'>[]): Company {
  const active = company.templates.find((t) => t.version === company.activeTemplateVersion);
  const sorted = sortBands(edited);
  if (!active) throw new Error('Active template missing');
  const inUse = consignments.some((c) => c.templateVersion === active.version);
  if (inUse && templateChanged(active, sorted)) {
    const version = Math.max(...company.templates.map((t) => t.version)) + 1;
    return { ...company, templates: [...company.templates, { ...sorted, version }], activeTemplateVersion: version };
  }
  return { ...company, templates: company.templates.map((t) => (t.version === active.version ? { ...sorted, version: t.version } : t)) };
}

export function templateOf(company: Company, version: number): EvaluationTemplate {
  return company.templates.find((t) => t.version === version) ?? company.templates.find((t) => t.version === company.activeTemplateVersion) ?? company.templates[0]!;
}
export const activeTemplate = (company: Company): EvaluationTemplate => templateOf(company, company.activeTemplateVersion);
