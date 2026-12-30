import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const load = (lng: string, ns: string) => JSON.parse(fs.readFileSync(path.resolve('src/i18n/locales', lng, `${ns}.json`), 'utf8')) as Record<string, unknown>;
/** Flattens to dotted keys; plural suffixes are folded so en (one/other) and ar (zero..other) compare equal. */
const keys = (o: Record<string, unknown>, prefix = ''): string[] =>
  Object.entries(o).flatMap(([k, v]) => {
    const key = `${prefix}${k.replace(/_(zero|one|two|few|many|other)$/, '')}`;
    return v && typeof v === 'object' ? keys(v as Record<string, unknown>, `${key}.`) : [key];
  });

describe.each(['dashboard', 'reports', 'suppliers'])('%s locale', (ns) => {
  it('has the same keys in English and Arabic and no empty text', () => {
    expect([...new Set(keys(load('ar', ns)))].sort()).toEqual([...new Set(keys(load('en', ns)))].sort());
    const empty = (o: Record<string, unknown>): boolean => Object.values(o).some((v) => (typeof v === 'string' ? v.trim() === '' : empty(v as Record<string, unknown>)));
    expect(empty(load('ar', ns))).toBe(false);
  });
});
