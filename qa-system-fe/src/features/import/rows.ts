import type { Company, Consignment, EvaluationTemplate, Supplier } from '@/domain/schemas';
import { consignmentSchema } from '@/domain/schemas';
import { finalScores, nextSerial, normName, validateConsignment, type ConsignmentErrorCode } from '@/domain/consignmentRules';
import { optionFor } from './mapping';
import type { Grid } from './parse';

export type RowErrorCode =
  | ConsignmentErrorCode
  | 'RM_CODE_REQUIRED' | 'RM_NAME_REQUIRED' | 'DECISION_UNMAPPED' | 'DATE_UNREADABLE' | 'SCORE_UNKNOWN' | 'INVALID_ROW'
  | 'NAME_REQUIRED' | 'SUPPLIER_NAME_TAKEN';

export interface RowError {
  field: string;
  code: RowErrorCode;
  detail?: string;
}
export interface PreviewRow {
  /** 1-based line number in the sheet */
  line: number;
  label: string;
  sub: string;
  extra: string;
  errors: RowError[];
  consignment?: Consignment;
  supplier?: Supplier;
  /** consignment rows: the supplier will be created by this import */
  newSupplier?: boolean;
}

const BLANKS = new Set(['', '-', 'n/a', '#n/a', 'na', 'null']);
const clean = (s: string | undefined): string => (s ?? '').replace(/\s+/g, ' ').trim();
const orNull = (s: string): string | null => (BLANKS.has(s.toLowerCase()) ? null : s);

const p2 = (n: number) => String(n).padStart(2, '0');
function isoIfReal(y: number, m: number, d: number): string | null {
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d ? `${y}-${p2(m)}-${p2(d)}` : null;
}
/** yyyy-MM-dd, dd/MM/yyyy (also - and .), dd/MM/yy and Excel serial numbers. `null` = blank, `undefined` = unreadable. */
export function parseDateCell(raw: string): string | null | undefined {
  const s = clean(raw);
  if (BLANKS.has(s.toLowerCase())) return null;
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s].*)?$/.exec(s);
  if (m) return isoIfReal(+m[1]!, +m[2]!, +m[3]!) ?? undefined;
  m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/.exec(s);
  if (m) return isoIfReal(m[3]!.length === 2 ? 2000 + +m[3]! : +m[3]!, +m[2]!, +m[1]!) ?? undefined;
  if (/^\d{5}$/.test(s)) {
    const t = Date.UTC(1899, 11, 30) + Number(s) * 86400000;
    const d = new Date(t);
    return isoIfReal(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()) ?? undefined;
  }
  return undefined;
}

export interface ConsignmentImportCtx {
  company: Company;
  template: EvaluationTemplate;
  existing: Consignment[];
  suppliers: Supplier[];
  userId: string;
  now?: Date;
  newId?: () => string;
  /** sheet line of the first data row (1-based), for error messages */
  lineOffset?: number;
}
export interface ConsignmentMapping {
  fields: Record<string, number | null>;
  criteria: Record<string, number | null>;
  /** source decision text -> template decision key ('' = not mapped) */
  decisions: Record<string, string>;
}

const rand = () => (globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`).replace(/-/g, '').slice(0, 10);

/**
 * QA-24: every row goes through the same rules as the consignment form (validateConsignment, the schema).
 * A duplicate QC number (against stored lots or earlier rows of the file) is an error. Suppliers are created
 * by name only for rows that are valid.
 */
export function buildConsignmentRows(data: Grid, map: ConsignmentMapping, ctx: ConsignmentImportCtx): { rows: PreviewRow[]; newSuppliers: Supplier[]; valid: Consignment[] } {
  const now = (ctx.now ?? new Date()).toISOString();
  const newId = ctx.newId ?? (() => rand());
  const known = [...ctx.suppliers];
  const accepted: Consignment[] = [];
  const newSuppliers: Supplier[] = [];
  const cell = (r: string[], key: string) => {
    const col = map.fields[key];
    return col === null || col === undefined ? '' : clean(r[col]);
  };
  const rows: PreviewRow[] = [];

  data.forEach((r, idx) => {
    if (r.every((c) => c.trim() === '')) return;
    const errors: RowError[] = [];
    const err = (field: string, code: RowErrorCode, detail?: string) => errors.push({ field, code, detail });
    const qcNo = cell(r, 'qcNo');
    const rmCode = cell(r, 'rmCode');
    const rmName = cell(r, 'rmName');
    const supplierName = cell(r, 'supplier');
    const decisionText = cell(r, 'decision');
    const decision = decisionText ? map.decisions[decisionText] ?? '' : '';
    const dates = (['mfgDate', 'expDate', 'receivedDate'] as const).map((k) => {
      const v = parseDateCell(cell(r, k));
      if (v === undefined) err(k, 'DATE_UNREADABLE', cell(r, k));
      return v ?? null;
    }) as [string | null, string | null, string | null];

    const existingSupplier = supplierName ? known.find((s) => normName(s.name) === normName(supplierName)) : undefined;
    const draft = { qcNo, mfgDate: dates[0], expDate: dates[1], supplierId: supplierName ? existingSupplier?.id ?? '__new__' : '', decision: decision || (decisionText ? 'UNMAPPED' : '') };
    const problems = validateConsignment(draft, ctx.company, [...ctx.existing, ...accepted], { isNew: true, suppliers: known });
    for (const [field, code] of Object.entries(problems)) {
      if (field === 'decision' && decisionText) continue;
      const f = field === 'supplierId' ? 'supplier' : field;
      if (errors.some((e) => e.field === f)) continue;
      err(f, code as ConsignmentErrorCode);
    }
    if (decisionText && !decision) err('decision', 'DECISION_UNMAPPED', decisionText);
    if (!rmCode) err('rmCode', 'RM_CODE_REQUIRED');
    if (!rmName) err('rmName', 'RM_NAME_REQUIRED');

    const scores: Record<string, string | null> = {};
    for (const c of ctx.template.criteria) {
      const col = map.criteria[c.key];
      if (col === null || col === undefined) {
        scores[c.key] = null;
        continue;
      }
      const opt = optionFor(c, r[col] ?? '');
      if (opt === undefined) err(`score:${c.key}`, 'SCORE_UNKNOWN', `${c.key}=${r[col]}`);
      scores[c.key] = opt ?? null;
    }

    let consignment: Consignment | undefined;
    let supplier: Supplier | undefined;
    if (errors.length === 0) {
      supplier = existingSupplier ?? { id: `sup-${newId()}`, erpCode: null, name: supplierName, street: null, city: null, country: null, inErpMaster: false, active: true };
      consignment = {
        id: `con-${newId()}`,
        serial: nextSerial([...ctx.existing, ...accepted]),
        qcNo,
        rmCode,
        rmName,
        supplierBatchNo: cell(r, 'supplierBatchNo'),
        sapBatchNo: orNull(cell(r, 'sapBatchNo')),
        mfgDate: dates[0],
        expDate: dates[1],
        receivedDate: dates[2],
        supplierId: supplier.id,
        manufacturerName: cell(r, 'manufacturerName'),
        manufacturerCountry: orNull(cell(r, 'manufacturerCountry')),
        decision,
        templateVersion: ctx.template.version,
        scores: finalScores(ctx.template, decision, scores),
        remarks: orNull(cell(r, 'remarks')),
        repeatGroupId: null,
        createdAt: now,
        updatedAt: now,
        createdBy: ctx.userId,
        updatedBy: ctx.userId,
      };
      if (!consignmentSchema.safeParse(consignment).success) {
        err('row', 'INVALID_ROW');
        consignment = undefined;
      }
    }
    if (consignment && supplier) {
      accepted.push(consignment);
      if (!existingSupplier) {
        known.push(supplier);
        newSuppliers.push(supplier);
      }
    }
    rows.push({
      line: idx + (ctx.lineOffset ?? 1),
      label: qcNo,
      sub: `${rmCode} ${rmName}`.trim(),
      extra: supplierName,
      errors,
      consignment,
      supplier: consignment ? supplier : undefined,
      newSupplier: !!consignment && !existingSupplier,
    });
  });
  return { rows, newSuppliers, valid: accepted };
}

/** Suppliers-only mode: name required and unique (QA-17), id from the code when there is one. */
export function buildSupplierRows(data: Grid, fields: Record<string, number | null>, existing: Supplier[], newId: () => string = rand, lineOffset = 1): { rows: PreviewRow[]; valid: Supplier[] } {
  const names = new Set(existing.map((s) => normName(s.name)));
  const ids = new Set(existing.map((s) => s.id));
  const valid: Supplier[] = [];
  const rows: PreviewRow[] = [];
  const cell = (r: string[], key: string) => {
    const col = fields[key];
    return col === null || col === undefined ? '' : clean(r[col]);
  };
  data.forEach((r, idx) => {
    if (r.every((c) => c.trim() === '')) return;
    const errors: RowError[] = [];
    const name = cell(r, 'name');
    const code = orNull(cell(r, 'code'));
    if (!name) errors.push({ field: 'name', code: 'NAME_REQUIRED' });
    else if (names.has(normName(name))) errors.push({ field: 'name', code: 'SUPPLIER_NAME_TAKEN', detail: name });
    let supplier: Supplier | undefined;
    if (errors.length === 0) {
      let id = code ? `sup-${code}` : `sup-${newId()}`;
      while (ids.has(id)) id = `sup-${newId()}`;
      supplier = { id, erpCode: code, name, street: orNull(cell(r, 'street')), city: orNull(cell(r, 'city')), country: orNull(cell(r, 'country')), inErpMaster: !!code, active: true };
      names.add(normName(name));
      ids.add(id);
      valid.push(supplier);
    }
    rows.push({ line: idx + lineOffset, label: name, sub: code ?? '', extra: [cell(r, 'city'), cell(r, 'country')].filter(Boolean).join(', '), errors, supplier });
  });
  return { rows, valid };
}
