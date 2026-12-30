import type { LotInfo, SupplierStat } from '@/features/suppliers/stats';

export type FlagKind = '' | 'reject' | 'hold';

/** Report 1: rejected lots and unscored (hold) lots, newest serial first. */
export function flaggedLots(lots: LotInfo[], kind: FlagKind): LotInfo[] {
  return lots
    .filter((l) => (kind === 'reject' ? l.reject : kind === 'hold' ? l.unscored : l.reject || l.unscored))
    .sort((a, b) => b.c.serial - a.c.serial);
}

/** Report 3: suppliers with lots, best average first; rank is 1-based (ties share order of name). */
export function rankSuppliers(stats: SupplierStat[]): (SupplierStat & { rank: number })[] {
  return stats
    .filter((s) => s.lots > 0)
    .sort((a, b) => (b.average ?? -1) - (a.average ?? -1) || b.lots - a.lots || a.supplier.name.localeCompare(b.supplier.name))
    .map((s, i) => ({ ...s, rank: i + 1 }));
}

/** Report 4: lots with at least one criterion not scored (QA-13). */
export const incompleteLots = (lots: LotInfo[]): LotInfo[] => lots.filter((l) => !l.complete).sort((a, b) => b.c.serial - a.c.serial);

/** Most frequently missing criterion key, or null. */
export function mostMissing(lots: LotInfo[]): { key: string; count: number } | null {
  const counts = new Map<string, number>();
  for (const l of lots) for (const k of l.missing) counts.set(k, (counts.get(k) ?? 0) + 1);
  let best: { key: string; count: number } | null = null;
  for (const [key, count] of counts) if (!best || count > best.count) best = { key, count };
  return best;
}

export const EXPIRY_WINDOWS = [30, 60, 90, 180, 365] as const;
/** Window choices: the standard ones plus the company default, ascending. */
export const windowOptions = (companyDays: number): number[] => [...new Set<number>([...EXPIRY_WINDOWS, companyDays])].sort((a, b) => a - b);
