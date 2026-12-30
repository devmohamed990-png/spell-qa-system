/** QA-1: QC number pattern, e.g. `R {n}/{yy}`. Tokens: {n}, {yy}, {yyyy}. */
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');

export interface ParsedQcNo {
  n: number;
  year: number | null;
}

function build(pattern: string): { re: RegExp; order: ('n' | 'yy' | 'yyyy')[] } {
  const order: ('n' | 'yy' | 'yyyy')[] = [];
  const parts = pattern.split(/(\{n\}|\{yy\}|\{yyyy\})/);
  const src = parts
    .map((p) => {
      if (p === '{n}') return (order.push('n'), '(\\d+)');
      if (p === '{yy}') return (order.push('yy'), '(\\d{2})');
      if (p === '{yyyy}') return (order.push('yyyy'), '(\\d{4})');
      return escape(p).replace(/\\ /g, '\\s+').replace(/ /g, '\\s+');
    })
    .join('');
  return { re: new RegExp(`^${src}$`), order };
}

export function parseQcNo(pattern: string, value: string): ParsedQcNo | null {
  const { re, order } = build(pattern);
  const m = re.exec(value.trim());
  if (!m) return null;
  let n = NaN;
  let year: number | null = null;
  order.forEach((k, i) => {
    const v = Number(m[i + 1]);
    if (k === 'n') n = v;
    else year = k === 'yy' ? 2000 + v : v;
  });
  return Number.isNaN(n) ? null : { n, year };
}

export function formatQcNo(pattern: string, n: number, year: number): string {
  const yy = String(year % 100).padStart(2, '0');
  return pattern.replace('{n}', String(n)).replace('{yyyy}', String(year)).replace('{yy}', yy);
}

export const matchesPattern = (pattern: string, value: string) => parseQcNo(pattern, value) !== null;

const norm = (s: string) => s.replace(/\s+/g, ' ').trim().toLowerCase();
export const isQcNoTaken = (existing: string[], value: string, ignore?: string) =>
  existing.some((e) => norm(e) === norm(value) && (!ignore || norm(e) !== norm(ignore)));

/** The next free number for the given year: highest used number of that year + 1. */
export function nextQcNo(pattern: string, existing: string[], year: number): string {
  let max = 0;
  for (const e of existing) {
    const p = parseQcNo(pattern, e);
    if (p && (p.year === null || p.year === year) && p.n > max) max = p.n;
  }
  return formatQcNo(pattern, max + 1, year);
}
