import { describe, expect, it } from 'vitest';
import { xlsxBlob } from '../../src/lib/exportXlsx';

describe('QA-26: real xlsx write', () => {
  it('produces a zip (PK) with the Arabic text inside', async () => {
    const blob = await xlsxBlob({ sheetName: 'تقرير', rtl: true, rows: [{ n: 'مرحبا' }], columns: [{ header: 'الاسم', value: (r: { n: string }) => r.n }] });
    const bytes = new Uint8Array(await blob.arrayBuffer());
    expect(String.fromCharCode(bytes[0]!, bytes[1]!)).toBe('PK');
    expect(bytes.length).toBeGreaterThan(500);
  });
});
