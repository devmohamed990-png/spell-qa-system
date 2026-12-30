import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

describe('Arabic locale wording', () => {
  it('no Arabic text uses the word "تجريبي" in any form', () => {
    const dir = path.resolve('src/i18n/locales/ar');
    const hits = fs
      .readdirSync(dir)
      .filter((f) => f.endsWith('.json'))
      .filter((f) => fs.readFileSync(path.join(dir, f), 'utf8').includes('تجريب'));
    expect(hits).toEqual([]);
  });

  it('the platform administrator is called "مدير النظام", never "مدير المنصة" (any plural form)', () => {
    const dir = path.resolve('src/i18n/locales/ar');
    const hits = fs
      .readdirSync(dir)
      .filter((f) => f.endsWith('.json'))
      .filter((f) => /مدير المنصة|مديري المنصة|مديرو المنصة|مسؤولو المنصة|مسؤولي المنصة/.test(fs.readFileSync(path.join(dir, f), 'utf8')));
    expect(hits).toEqual([]);
  });
});
