import { buildXlsxModel, type XlsxColumn, type XlsxModel } from '@/domain/xlsx';

export interface ExportXlsxOptions<T> {
  /** With or without the `.xlsx` extension. */
  fileName: string;
  sheetName: string;
  columns: XlsxColumn<T>[];
  rows: T[];
  /** Right-to-left sheet (UI language is Arabic). */
  rtl?: boolean;
}

const sheetOptions = (m: XlsxModel) => ({ sheet: m.sheetName, columns: m.columns, stickyRowsCount: m.stickyRowsCount, rightToLeft: m.rightToLeft });

/** Builds the workbook bytes (used by tests; no DOM needed). The library is lazy-loaded so it stays out of the main chunk. */
export async function xlsxBlob<T>(opts: Omit<ExportXlsxOptions<T>, 'fileName'>): Promise<Blob> {
  const { default: writeXlsxFile } = await import('write-excel-file/browser');
  const m = buildXlsxModel(opts);
  // The model cells are plain write-excel-file cell objects; the library's types are stricter than the model's.
  return writeXlsxFile(m.data as never, sheetOptions(m) as never).toBlob();
}

/** Writes the rows to an `.xlsx` file and triggers the browser download. */
export async function exportXlsx<T>(opts: ExportXlsxOptions<T>): Promise<void> {
  const { default: writeXlsxFile } = await import('write-excel-file/browser');
  const m = buildXlsxModel(opts);
  const name = /\.xlsx$/i.test(opts.fileName) ? opts.fileName : `${opts.fileName}.xlsx`;
  await writeXlsxFile(m.data as never, sheetOptions(m) as never).toFile(name);
}
