/** Country names come from free text ("China", "CHINA", " china "): compare case-insensitively on the trimmed text. */
export const countryKey = (c: string | null | undefined): string => (c ?? '').trim().replace(/\s+/g, ' ').toLowerCase();

const isMixed = (s: string) => s !== s.toUpperCase() && s !== s.toLowerCase();

/**
 * key -> display name. The display name is the most frequent original spelling; on a tie a mixed-case spelling
 * ("China") wins over ALL CAPS or all lower case. The data files are never changed.
 */
export function canonicalCountries(names: (string | null | undefined)[]): Map<string, string> {
  const counts = new Map<string, Map<string, number>>();
  for (const raw of names) {
    const key = countryKey(raw);
    if (!key) continue;
    const spelling = (raw ?? '').trim().replace(/\s+/g, ' ');
    const m = counts.get(key) ?? new Map<string, number>();
    m.set(spelling, (m.get(spelling) ?? 0) + 1);
    counts.set(key, m);
  }
  const out = new Map<string, string>();
  for (const [key, spellings] of counts) {
    const best = [...spellings.entries()].sort((a, b) => b[1] - a[1] || Number(isMixed(b[0])) - Number(isMixed(a[0])) || a[0].localeCompare(b[0]))[0]!;
    out.set(key, best[0]);
  }
  return out;
}
