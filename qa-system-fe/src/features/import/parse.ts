export type Grid = string[][];
export interface SheetData {
  name: string;
  rows: Grid;
}

/** RFC 4180-ish CSV parser (quotes, doubled quotes, CRLF). The delimiter is detected from the first line. */
export function parseCsv(input: string): Grid {
  const text = input.replace(/^\uFEFF/, '');
  const firstLine = text.split(/\r?\n/, 1)[0] ?? '';
  const count = (ch: string) => {
    let n = 0;
    let q = false;
    for (const c of firstLine) {
      if (c === '"') q = !q;
      else if (!q && c === ch) n++;
    }
    return n;
  };
  const delim = ([',', ';', '\t'] as const).reduce((best, d) => (count(d) > count(best) ? d : best), ',');
  const rows: Grid = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += c;
    } else if (c === '"' && cell === '') quoted = true;
    else if (c === delim) {
      row.push(cell);
      cell = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += c;
  }
  if (cell !== '' || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}

const p2 = (n: number) => String(n).padStart(2, '0');
/** Cells become trimmed strings; spreadsheet dates become yyyy-MM-dd (read-excel-file returns UTC midnight). */
export function cellToString(v: unknown): string {
  if (v === null || v === undefined) return '';
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? '' : `${v.getUTCFullYear()}-${p2(v.getUTCMonth() + 1)}-${p2(v.getUTCDate())}`;
  return String(v).trim();
}

export const isSpreadsheetName = (name: string) => /\.(xlsx|xlsm)$/i.test(name);
export const isCsvName = (name: string) => /\.(csv|txt)$/i.test(name);

export type ReadError = 'UNSUPPORTED' | 'UNREADABLE' | 'EMPTY';
export class ReadFileError extends Error {
  readonly code: ReadError;
  constructor(code: ReadError) {
    super(code);
    this.code = code;
  }
}

/** XLSX through read-excel-file/browser (all sheets), CSV through the small parser above. */
export async function readTable(file: File): Promise<SheetData[]> {
  let sheets: SheetData[];
  if (isSpreadsheetName(file.name)) {
    try {
      const { default: readXlsx } = await import('read-excel-file/browser');
      const all = await readXlsx(file);
      sheets = all.map((s) => ({ name: s.sheet, rows: s.data.map((r) => r.map(cellToString)) }));
    } catch {
      throw new ReadFileError('UNREADABLE');
    }
  } else if (isCsvName(file.name)) {
    sheets = [{ name: file.name, rows: parseCsv(await file.text()) }];
  } else {
    throw new ReadFileError('UNSUPPORTED');
  }
  sheets = sheets.filter((s) => s.rows.some((r) => r.some((c) => c !== '')));
  if (sheets.length === 0) throw new ReadFileError('EMPTY');
  return sheets;
}
