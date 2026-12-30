import { describe, expect, it } from 'vitest';
import { buildXlsxModel, xlsxFileName } from '../../src/domain/xlsx';

interface R { name: string; qty: number | null; exp: string | null; pct: number | null }
const rows: R[] = [
  { name: 'مادة خام', qty: 12.5, exp: '2027-03-09', pct: 0.855 },
  { name: 'Lactose', qty: null, exp: null, pct: null },
];
const columns = [
  { header: 'الاسم', value: (r: R) => r.name },
  { header: 'Qty', type: 'number' as const, value: (r: R) => r.qty },
  { header: 'Exp', type: 'date' as const, value: (r: R) => r.exp },
  { header: 'Score', type: 'percent' as const, value: (r: R) => r.pct, width: 9 },
];

describe('QA-26: xlsx model', () => {
  const m = buildXlsxModel({ sheetName: 'Rep:orts', columns, rows, rtl: true });

  it('header row is bold and frozen, then typed cells', () => {
    expect(m.data[0]!.map((c) => c?.value)).toEqual(['الاسم', 'Qty', 'Exp', 'Score']);
    expect(m.data[0]!.every((c) => c?.fontWeight === 'bold' && c.backgroundColor)).toBe(true);
    expect(m.stickyRowsCount).toBe(1);
    expect(m.data).toHaveLength(3);
    const [name, qty, exp, pct] = m.data[1]!;
    expect(name?.value).toBe('مادة خام');
    expect(qty).toMatchObject({ value: 12.5, type: Number });
    expect(exp?.value).toEqual(new Date(Date.UTC(2027, 2, 9)));
    expect(exp?.format).toBe('dd/mm/yyyy');
    expect(pct).toMatchObject({ value: 0.855, format: '0.0%' });
  });

  it('null becomes an empty cell, rtl and sheet name are carried', () => {
    expect(m.data[2]!.slice(1)).toEqual([null, null, null]);
    expect(m.rightToLeft).toBe(true);
    expect(m.sheetName).toBe('Rep orts');
    expect(buildXlsxModel({ sheetName: 'x', columns, rows }).rightToLeft).toBe(false);
  });

  it('widths: explicit wins, otherwise estimated and capped', () => {
    expect(m.columns[3]!.width).toBe(9);
    expect(m.columns[0]!.width).toBeGreaterThanOrEqual(10);
    const long = buildXlsxModel({ sheetName: 's', columns: [{ header: 'h', value: (r: string) => r }], rows: ['x'.repeat(300)] });
    expect(long.columns[0]!.width).toBe(50);
  });

  it('file name is <companyId>-<page>-yyyymmdd.xlsx', () => {
    expect(xlsxFileName('adwia', 'rejects-holds', '2026-12-30')).toBe('adwia-rejects-holds-20261230.xlsx');
  });
});
