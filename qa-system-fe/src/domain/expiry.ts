export type ExpiryStatus = 'EXPIRED' | 'EXPIRING' | 'OK' | 'UNKNOWN';

export const toIso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export function daysBetween(fromIso: string, toIsoDate: string): number {
  const a = Date.UTC(+fromIso.slice(0, 4), +fromIso.slice(5, 7) - 1, +fromIso.slice(8, 10));
  const b = Date.UTC(+toIsoDate.slice(0, 4), +toIsoDate.slice(5, 7) - 1, +toIsoDate.slice(8, 10));
  return Math.round((b - a) / 86400000);
}

/** QA-9: past = Expired; within the company window = Expiring. */
export function expiryStatus(expDate: string | null, todayIso: string, windowDays: number): ExpiryStatus {
  if (!expDate) return 'UNKNOWN';
  const d = daysBetween(todayIso, expDate);
  if (d < 0) return 'EXPIRED';
  if (d <= windowDays) return 'EXPIRING';
  return 'OK';
}
