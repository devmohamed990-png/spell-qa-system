import type { EvaluationTemplate } from '@/domain/schemas';
import type { Grid } from './parse';

export interface FieldDef {
  key: string;
  required?: boolean;
  /** normalised aliases (letters and digits only, lower case) */
  aliases: string[];
}

export const CONSIGNMENT_FIELDS: FieldDef[] = [
  { key: 'qcNo', required: true, aliases: ['qcno', 'qcnumber', 'qcnum', 'qc', 'qcref', 'رقمالجودة'] },
  { key: 'rmCode', required: true, aliases: ['rmcode', 'materialcode', 'itemcode', 'rmno', 'matcode', 'sapcode', 'code'] },
  { key: 'rmName', required: true, aliases: ['rmname', 'rawmaterial', 'rawmaterialname', 'materialname', 'material', 'itemname', 'description', 'rmdescription'] },
  { key: 'supplier', required: true, aliases: ['supplierbrokersname', 'suppliername', 'supplierbrokers', 'supplier', 'vendorname', 'vendor', 'broker'] },
  { key: 'supplierBatchNo', aliases: ['supplierbatchno', 'supplierbatch', 'suppbatchno', 'batchno', 'batchnumber', 'batch', 'lotno'] },
  { key: 'sapBatchNo', aliases: ['sapbatchno', 'sapbatch', 'sapbatchnumber', 'erpbatchno'] },
  { key: 'mfgDate', required: true, aliases: ['mfgdate', 'mfg', 'mfd', 'manufacturingdate', 'manufacturedate', 'dateofmanufacture', 'productiondate'] },
  { key: 'expDate', required: true, aliases: ['expdate', 'exp', 'expirydate', 'expirationdate', 'expiry', 'dateofexpiry'] },
  { key: 'receivedDate', aliases: ['receiveddate', 'receivingdate', 'receiptdate', 'daterecieved', 'datereceived', 'received'] },
  { key: 'manufacturerName', aliases: ['manufacturername', 'manufacturer', 'mfgname', 'producer', 'manufacturersname'] },
  { key: 'manufacturerCountry', aliases: ['manufacturercountry', 'countryoforigin', 'origin', 'mfgcountry', 'country'] },
  { key: 'decision', required: true, aliases: ['decision', 'qcdecision', 'status', 'result', 'qcstatus', 'finaldecision'] },
  { key: 'remarks', aliases: ['remarks', 'remark', 'notes', 'note', 'comments', 'comment'] },
];

export const SUPPLIER_FIELDS: FieldDef[] = [
  { key: 'name', required: true, aliases: ['name', 'suppliername', 'vendorname', 'supplier', 'vendor', 'suppliersname', 'description'] },
  { key: 'code', aliases: ['code', 'suppliercode', 'vendorcode', 'erpcode', 'sapcode', 'supplierno', 'vendorno', 'accountno'] },
  { key: 'street', aliases: ['street', 'address', 'address1', 'streetaddress', 'addressline'] },
  { key: 'city', aliases: ['city', 'town'] },
  { key: 'country', aliases: ['country', 'countryname'] },
];

export const norm = (s: string): string => s.toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{N}]+/gu, '');

/** 100 = exact alias, otherwise a containment score (longer alias wins); 0 = no match. */
export function matchScore(header: string, aliases: string[]): number {
  const h = norm(header);
  if (!h) return 0;
  let best = 0;
  for (const a of aliases) {
    if (h === a) return 100;
    if (a.length >= 3 && h.includes(a)) best = Math.max(best, 60 + a.length);
    else if (h.length >= 3 && a.includes(h)) best = Math.max(best, 40 + h.length);
  }
  return best;
}

/** Greedy best-first assignment of columns to fields (one column per field, one field per column). */
export function autoMap(headers: string[], fields: FieldDef[]): Record<string, number | null> {
  const pairs: { key: string; col: number; score: number }[] = [];
  for (const f of fields) headers.forEach((h, col) => {
    const score = matchScore(h, f.aliases);
    if (score > 0) pairs.push({ key: f.key, col, score });
  });
  pairs.sort((a, b) => b.score - a.score || a.col - b.col);
  const out: Record<string, number | null> = Object.fromEntries(fields.map((f) => [f.key, null]));
  const usedCols = new Set<number>();
  for (const p of pairs) {
    if (out[p.key] !== null || usedCols.has(p.col)) continue;
    out[p.key] = p.col;
    usedCols.add(p.col);
  }
  return out;
}

/** Header row: the first of the top rows that matches the most known field names. */
export function detectHeaderRow(rows: Grid, fields: FieldDef[], scan = 25): number {
  let best = -1;
  let bestScore = 0;
  rows.slice(0, scan).forEach((r, i) => {
    const mapped = Object.values(autoMap(r, fields)).filter((v) => v !== null).length;
    if (mapped > bestScore) {
      best = i;
      bestScore = mapped;
    }
  });
  if (best >= 0) return best;
  const firstFilled = rows.findIndex((r) => r.filter((c) => c !== '').length >= 2);
  return Math.max(0, firstFilled);
}

/** Columns that look like a template criterion (by key or label), excluding columns already mapped to fields. */
export function autoMapCriteria(headers: string[], t: EvaluationTemplate, taken: Set<number>): Record<string, number | null> {
  const out: Record<string, number | null> = {};
  for (const c of t.criteria) {
    const names = [c.key, c.label.en, c.label.ar].map(norm).filter(Boolean);
    const col = headers.findIndex((h, i) => !taken.has(i) && names.some((n) => norm(h) === n));
    out[c.key] = col >= 0 ? col : null;
  }
  return out;
}

export function distinctValues(rows: Grid, col: number): { value: string; count: number }[] {
  const m = new Map<string, number>();
  for (const r of rows) {
    const v = (r[col] ?? '').trim();
    if (v) m.set(v, (m.get(v) ?? 0) + 1);
  }
  return [...m].map(([value, count]) => ({ value, count })).sort((a, b) => b.count - a.count || a.value.localeCompare(b.value));
}

/** Auto-match source decision values to template decisions by key or label (en or ar). */
export function autoMapDecisions(values: string[], t: EvaluationTemplate): Record<string, string> {
  const out: Record<string, string> = {};
  for (const v of values) {
    const n = norm(v);
    const hit = t.decisions.find((d) => [d.key, d.label.en, d.label.ar].map(norm).includes(n));
    out[v] = hit?.key ?? '';
  }
  return out;
}

/** Source cell text -> option key of a criterion: by points when numeric, otherwise by key or label. */
export function optionFor(c: EvaluationTemplate['criteria'][number], cell: string): string | null | undefined {
  const v = cell.trim();
  if (!v || v === '-') return null;
  const num = Number(v.replace(',', '.'));
  if (Number.isFinite(num)) {
    const byPoints = c.options.find((o) => o.points === num);
    if (byPoints) return byPoints.key;
  }
  const n = norm(v);
  return c.options.find((o) => [o.key, o.label.en, o.label.ar].map(norm).includes(n))?.key;
}
