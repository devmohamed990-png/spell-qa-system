import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const dist = path.resolve('dist');

describe('D-33: the client bundle carries no ADWIA data', () => {
  // Needs `npm run build` first (the deploy build always runs it); skipped when there is no dist folder.
  it.skipIf(!fs.existsSync(dist))('dist/ contains none of the ADWIA seed strings', () => {
    const hits: string[] = [];
    const walk = (dir: string) => {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) walk(p);
        else if (/\.(js|css|html|json|map|svg)$/.test(e.name) && /ZHEJIANG|ADWIA|R 393\/26/.test(fs.readFileSync(p, 'utf8'))) hits.push(p);
      }
    };
    walk(dist);
    expect(hits).toEqual([]);
  });
});
