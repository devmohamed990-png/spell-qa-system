import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (lang: string, ns: string): Record<string, unknown> =>
  JSON.parse(fs.readFileSync(path.resolve('src/i18n/locales', lang, `${ns}.json`), 'utf8'));
const flat = (o: Record<string, unknown>, p = ''): Record<string, string> =>
  Object.entries(o).reduce<Record<string, string>>((acc, [k, v]) => {
    if (typeof v === 'string') acc[p + k] = v;
    else Object.assign(acc, flat(v as Record<string, unknown>, `${p}${k}.`));
    return acc;
  }, {});
const placeholders = (s: string) => (s.match(/\{\{\w+\}\}/g) ?? []).sort().join(',');

describe.each(['consignments', 'materials', 'evaluations'])('i18n parity: %s', (ns) => {
  const en = flat(read('en', ns));
  const ar = flat(read('ar', ns));
  it('has the same keys in English and Arabic', () => {
    expect(Object.keys(ar).sort()).toEqual(Object.keys(en).sort());
  });
  it('keeps the same interpolation placeholders and no empty texts', () => {
    for (const [k, v] of Object.entries(en)) {
      expect(ar[k], k).not.toBe('');
      expect(placeholders(ar[k]!), k).toBe(placeholders(v));
    }
  });
});
