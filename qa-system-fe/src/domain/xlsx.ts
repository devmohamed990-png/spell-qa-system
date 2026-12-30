/** D-25 / QA-26: pure model for `.xlsx` exports (no DOM). The writer lives in `src/lib/exportXlsx.ts`. */
export type XlsxType = 'string' | 'number' | 'date' | 'percent';
export type XlsxValue = string | number | Date | boolean | null;

export interface XlsxColumn<T> {
  header: string;
  /** Dates may be a `Date` or an ISO `yyyy-mm-dd` string. Percent values are fractions (0.855 -> 85.5%). */
  value: (r: T) => XlsxValue;
  type?: XlsxType;
  /** Width in characters. Estimated from the content when omitted. */
  width?: number;
  /** Excel number format; defaults: date `dd/mm/yyyy`, percent `0.0%`. */
  format?: string;
}

export interface XlsxModelInput<T> {
  sheetName: string;
  columns: XlsxColumn<T>[];
  rows: T[];
  rtl?: boolean;
}

export type XlsxCell = { value: string | number | boolean | Date; type?: unknown; format?: string; fontWeight?: 'bold'; backgroundColor?: string } | null;

export interface XlsxModel {
  sheetName: string;
  data: XlsxCell[][];
  columns: { width: number }[];
  stickyRowsCount: 1;
  rightToLeft: boolean;
}

export const DATE_FORMAT = 'dd/mm/yyyy';
export const PERCENT_FORMAT = '0.0%';
const HEADER_FILL = '#e8eef5';
const MAX_WIDTH = 50;
const MIN_WIDTH = 8;

/** Excel forbids `: \ / ? * [ ]` in sheet names and caps them at 31 characters. */
export const safeSheetName = (name: string): string => name.replace(/[:\\/?*[\]]/g, ' ').trim().slice(0, 31) || 'Sheet1';

/** `<companyId>-<page>-yyyymmdd.xlsx`; `today` is an ISO date (`yyyy-mm-dd`). */
export const xlsxFileName = (companyId: string, page: string, today: string): string => `${companyId}-${page}-${today.slice(0, 10).replace(/-/g, '')}.xlsx`;

function toDate(v: string | number | Date | boolean): Date | null {
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : v;
  if (typeof v !== 'string') return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(v);
  return m ? new Date(Date.UTC(+m[1]!, +m[2]! - 1, +m[3]!)) : null;
}

function textLen(c: XlsxCell, type: XlsxType): number {
  if (!c) return 0;
  if (type === 'date') return 10;
  if (type === 'percent') return 7;
  return String(c.value).length;
}

export function buildXlsxModel<T>({ sheetName, columns, rows, rtl = false }: XlsxModelInput<T>): XlsxModel {
  const header: XlsxCell[] = columns.map((c) => ({ value: c.header, fontWeight: 'bold', backgroundColor: HEADER_FILL }));
  const body: XlsxCell[][] = rows.map((r) =>
    columns.map((c): XlsxCell => {
      const v = c.value(r);
      if (v === null || v === undefined || v === '') return null;
      const type = c.type ?? (v instanceof Date ? 'date' : typeof v === 'number' ? 'number' : 'string');
      if (type === 'date') {
        const d = toDate(v);
        return d ? { value: d, type: Date, format: c.format ?? DATE_FORMAT } : null;
      }
      if (type === 'number' || type === 'percent') {
        if (typeof v !== 'number' || !Number.isFinite(v)) return null;
        const fmt = c.format ?? (type === 'percent' ? PERCENT_FORMAT : undefined);
        return fmt ? { value: v, type: Number, format: fmt } : { value: v, type: Number };
      }
      return { value: String(v), type: String };
    }),
  );
  const widths = columns.map((c, i) => {
    if (c.width) return { width: c.width };
    const longest = Math.max(c.header.length, ...body.map((row) => textLen(row[i] ?? null, c.type ?? 'string')));
    return { width: Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, longest + 2)) };
  });
  return { sheetName: safeSheetName(sheetName), data: [header, ...body], columns: widths, stickyRowsCount: 1, rightToLeft: rtl };
}
