import type { Company, EvaluationTemplate, I18nText, MaterialType, Tone } from '@/domain/schemas';
import { canonicalCountries, countryKey } from './countries';
import { expiryBuckets, lowestBand, type ExpiryBuckets, type LotInfo, type SupplierStat, decisionSplit } from '@/features/suppliers/stats';

export interface DashboardTotals {
  lots: number;
  conform: number;
  /** conform lots / all lots * 100; null when there are no lots */
  conformRate: number | null;
  rejects: number;
  unscored: number;
  incomplete: number;
  incompleteShare: number | null;
  /** mean percent of all lots */
  avgPercent: number | null;
  suppliersEvaluated: number;
}
export interface SplitRow {
  key: string;
  label: I18nText;
  tone: Tone;
  value: number;
}
export interface Dashboard {
  totals: DashboardTotals;
  decisionSplit: SplitRow[];
  bandSplit: SplitRow[];
  topSuppliers: { id: string; name: string; total: number; rejects: number; counts: Record<string, number> }[];
  /** lots and rejects per country of the supplier, most lots first (the page groups the tail as "Other") */
  originLots: { name: string; lots: number; rejects: number }[];
  origins: { name: string; value: number }[];
  materialTypes: { type: MaterialType; value: number }[];
  monthly: { month: string; lots: number; rejects: number }[];
  expiry: ExpiryBuckets;
  recentFlagged: LotInfo[];
  lowestBandSuppliers: SupplierStat[];
}

export const UNKNOWN_COUNTRY = '';

/** Pure aggregation of the dashboard (F6). Everything is template-driven; nothing here knows a company. */
export function computeDashboard(lots: LotInfo[], stats: SupplierStat[], company: Company, template: EvaluationTemplate, today: string): Dashboard {
  const successKey = template.decisions.find((d) => d.tone === 'success')?.key ?? null;
  const conform = successKey ? lots.filter((l) => l.c.decision === successKey).length : 0;
  const incomplete = lots.filter((l) => !l.complete).length;
  const evaluated = stats.filter((s) => s.lots > 0);
  const totals: DashboardTotals = {
    lots: lots.length,
    conform,
    conformRate: lots.length ? (conform / lots.length) * 100 : null,
    rejects: lots.filter((l) => l.reject).length,
    unscored: lots.filter((l) => l.unscored).length,
    incomplete,
    incompleteShare: lots.length ? (incomplete / lots.length) * 100 : null,
    avgPercent: lots.length ? lots.reduce((s, l) => s + l.percent, 0) / lots.length : null,
    suppliersEvaluated: evaluated.length,
  };

  const bands = [...template.bands].sort((a, b) => b.minPercent - a.minPercent);
  const bandSplit: SplitRow[] = bands.map((b) => ({
    key: b.key, label: b.label, tone: b.tone, value: evaluated.filter((s) => s.band?.key === b.key).length,
  }));

  const topSuppliers = [...evaluated]
    .sort((a, b) => b.lots - a.lots || a.supplier.name.localeCompare(b.supplier.name))
    .slice(0, 10)
    .map((s) => ({ id: s.supplier.id, name: s.supplier.name, total: s.lots, rejects: s.rejects, counts: s.byDecision }));

  const display = canonicalCountries(evaluated.map((s) => s.supplier.country));
  const nameOf = (country: string | null | undefined) => display.get(countryKey(country)) ?? UNKNOWN_COUNTRY;
  const countries = new Map<string, number>();
  for (const s of evaluated) {
    const k = nameOf(s.supplier.country);
    countries.set(k, (countries.get(k) ?? 0) + 1);
  }
  const origins = [...countries.entries()].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value || a.name.localeCompare(b.name));

  const lotCountries = new Map<string, { lots: number; rejects: number }>();
  for (const s of evaluated) {
    const k = nameOf(s.supplier.country);
    const cur = lotCountries.get(k) ?? { lots: 0, rejects: 0 };
    lotCountries.set(k, { lots: cur.lots + s.lots, rejects: cur.rejects + s.rejects });
  }
  const originLots = [...lotCountries.entries()].map(([name, v]) => ({ name, ...v })).sort((a, b) => b.lots - a.lots || a.name.localeCompare(b.name));

  const types = new Map<MaterialType, number>();
  for (const l of lots) types.set(l.materialType, (types.get(l.materialType) ?? 0) + 1);
  const materialTypes = (['API', 'EXCIPIENT', 'OTHER'] as const).map((type) => ({ type, value: types.get(type) ?? 0 })).filter((r) => r.value > 0);

  const months = new Map<string, { lots: number; rejects: number }>();
  for (const l of lots) {
    const m = l.c.mfgDate?.slice(0, 7);
    if (!m) continue;
    const e = months.get(m) ?? { lots: 0, rejects: 0 };
    e.lots += 1;
    if (l.reject) e.rejects += 1;
    months.set(m, e);
  }
  const monthly = [...months.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([month, v]) => ({ month, ...v }));

  const low = lowestBand(template);
  return {
    totals,
    decisionSplit: decisionSplit(lots, template),
    bandSplit,
    topSuppliers,
    origins,
    originLots,
    materialTypes,
    monthly,
    expiry: expiryBuckets(lots, today, company.expiryWarningDays),
    recentFlagged: lots
      .filter((l) => l.reject || l.unscored)
      .sort((a, b) => b.c.serial - a.c.serial)
      .slice(0, 6),
    lowestBandSuppliers: low
      ? evaluated.filter((s) => s.band?.key === low.key && bands.length > 1).sort((a, b) => (a.average ?? 0) - (b.average ?? 0)).slice(0, 6)
      : [],
  };
}
