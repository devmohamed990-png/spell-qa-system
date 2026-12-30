import { bandFor, performance, type PerformanceResult } from '@/domain/classification';
import { daysBetween, expiryStatus, type ExpiryStatus } from '@/domain/expiry';
import { materialTypeFor } from '@/domain/materialType';
import { criterionPoints, isUnscoredDecision, percent, pointsFor, resolveScores, summarize } from '@/domain/scoring';
import type {
  Company, Consignment, EvaluationTemplate, I18nText, MaterialType, Supplier, TemplateBand, TemplateDecision,
} from '@/domain/schemas';

export type TemplateLookup = (version: number) => EvaluationTemplate;

export function activeTemplateOf(company: Company): EvaluationTemplate {
  return company.templates.find((t) => t.version === company.activeTemplateVersion) ?? company.templates[0]!;
}

/** Template of a consignment's version; falls back to the active one. */
export function makeTemplateLookup(company: Company): TemplateLookup {
  const active = activeTemplateOf(company);
  return (v) => company.templates.find((t) => t.version === v) ?? active;
}

/** One consignment with everything derived from the company template (scores, completeness, expiry). */
export interface LotInfo {
  c: Consignment;
  percent: number;
  complete: boolean;
  /** criterion keys without a scored option (after the decision link) */
  missing: string[];
  decision: TemplateDecision | undefined;
  unscored: boolean;
  reject: boolean;
  materialType: MaterialType;
  /** days from today to Exp. date (negative = past); null when unknown */
  daysLeft: number | null;
}

export function buildLots(consignments: Consignment[], company: Company, today: string): LotInfo[] {
  const templateFor = makeTemplateLookup(company);
  return consignments.map((c) => {
    const t = templateFor(c.templateVersion);
    const s = summarize(t, c.scores, c.decision);
    const resolved = resolveScores(t, c.decision, c.scores);
    const missing = t.criteria.filter((cr) => criterionPoints(cr, resolved[cr.key]) === null).map((cr) => cr.key);
    const decision = t.decisions.find((d) => d.key === c.decision);
    return {
      c,
      percent: percent(t, pointsFor(t, c.scores, c.decision)),
      complete: s.complete,
      missing,
      decision,
      unscored: isUnscoredDecision(t, c.decision),
      reject: decision?.tone === 'danger',
      materialType: materialTypeFor(c.rmCode, company.materialTypes),
      daysLeft: c.expDate ? daysBetween(today, c.expDate) : null,
    };
  });
}

export interface ExpiryBuckets {
  expired: LotInfo[];
  expiring: LotInfo[];
  ok: LotInfo[];
  unknown: LotInfo[];
}
/** QA-9: past = Expired; within the window = Expiring. Soonest first (expired: most recent first). */
export function expiryBuckets(lots: LotInfo[], today: string, windowDays: number): ExpiryBuckets {
  const out: ExpiryBuckets = { expired: [], expiring: [], ok: [], unknown: [] };
  const map: Record<ExpiryStatus, LotInfo[]> = { EXPIRED: out.expired, EXPIRING: out.expiring, OK: out.ok, UNKNOWN: out.unknown };
  for (const l of lots) map[expiryStatus(l.c.expDate, today, windowDays)].push(l);
  out.expiring.sort((a, b) => (a.daysLeft ?? 0) - (b.daysLeft ?? 0));
  out.expired.sort((a, b) => (b.daysLeft ?? 0) - (a.daysLeft ?? 0));
  return out;
}

export interface SupplierStat {
  supplier: Supplier;
  lots: number;
  rejects: number;
  holds: number;
  incomplete: number;
  /** average percent over all lots (QA-10, unscored lots count with their points, QA-12) */
  average: number | null;
  band: TemplateBand | null;
  byDecision: Record<string, number>;
  perf: PerformanceResult;
}

const EMPTY_PERF: PerformanceResult = {
  lines: [], sumPercent: 0, batches: 0, average: null, band: null, incompleteCount: 0, unscoredCount: 0, linkedOnlyAverage: null,
};

/** Per-supplier statistics over all materials, computed with the domain `performance` (R-6, R-7, R-8). */
export function buildSupplierStats(suppliers: Supplier[], lots: LotInfo[], company: Company): SupplierStat[] {
  const templateFor = makeTemplateLookup(company);
  const active = activeTemplateOf(company);
  const bySupplier = new Map<string, LotInfo[]>();
  for (const l of lots) {
    const arr = bySupplier.get(l.c.supplierId);
    if (arr) arr.push(l);
    else bySupplier.set(l.c.supplierId, [l]);
  }
  return suppliers.map((supplier) => {
    const own = bySupplier.get(supplier.id) ?? [];
    const perf = own.length
      ? performance(own.map((l) => l.c), { supplierId: supplier.id, includeUnscored: true }, templateFor, active)
      : EMPTY_PERF;
    const byDecision: Record<string, number> = {};
    for (const l of own) byDecision[l.c.decision] = (byDecision[l.c.decision] ?? 0) + 1;
    return {
      supplier,
      lots: own.length,
      rejects: own.filter((l) => l.reject).length,
      holds: own.filter((l) => l.unscored).length,
      incomplete: own.filter((l) => !l.complete).length,
      average: perf.average,
      band: perf.band,
      byDecision,
      perf,
    };
  });
}

/** Per RM code performance for one supplier (materials tab). */
export interface MaterialStat {
  rmCode: string;
  rmName: string;
  lots: number;
  rejects: number;
  average: number | null;
  band: TemplateBand | null;
}
export function buildMaterialStats(supplierLots: LotInfo[], supplierId: string, company: Company): MaterialStat[] {
  const templateFor = makeTemplateLookup(company);
  const active = activeTemplateOf(company);
  const codes = new Map<string, { name: string; lots: LotInfo[] }>();
  for (const l of supplierLots) {
    const e = codes.get(l.c.rmCode);
    if (e) e.lots.push(l);
    else codes.set(l.c.rmCode, { name: l.c.rmName, lots: [l] });
  }
  return [...codes.entries()]
    .map(([rmCode, e]) => {
      const perf = performance(e.lots.map((l) => l.c), { supplierId, rmCode, includeUnscored: true }, templateFor, active);
      return { rmCode, rmName: e.name, lots: e.lots.length, rejects: e.lots.filter((l) => l.reject).length, average: perf.average, band: perf.band };
    })
    .sort((a, b) => b.lots - a.lots || a.rmCode.localeCompare(b.rmCode));
}

/** The lowest band of the template (smallest minPercent). */
export function lowestBand(template: EvaluationTemplate): TemplateBand | null {
  return [...template.bands].sort((a, b) => a.minPercent - b.minPercent)[0] ?? null;
}
export { bandFor };

/** Decision split of a set of lots, ordered like the template decisions; unknown keys appended. */
export function decisionSplit(lots: LotInfo[], template: EvaluationTemplate): { key: string; label: I18nText; tone: TemplateDecision['tone']; value: number }[] {
  const counts = new Map<string, number>();
  for (const l of lots) counts.set(l.c.decision, (counts.get(l.c.decision) ?? 0) + 1);
  const rows = template.decisions.map((d) => ({ key: d.key, label: d.label, tone: d.tone, value: counts.get(d.key) ?? 0 }));
  const known = new Set(template.decisions.map((d) => d.key));
  for (const [key, value] of counts) if (!known.has(key)) rows.push({ key, label: { en: key, ar: key }, tone: 'neutral', value });
  return rows;
}
