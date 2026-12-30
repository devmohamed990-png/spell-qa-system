import fs from 'node:fs';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { adminSession, call as rawCall, startStore, type TestServer } from './helpers';

let s: TestServer;
let A = '';
const call = (base: string, method: string, p: string, body?: unknown) => rawCall(base, method, p, body, A);
beforeAll(async () => { s = await startStore(); A = await adminSession(s.url); });
afterAll(async () => { await s.close(); fs.rmSync(s.dir, { recursive: true, force: true }); });
const file = (...p: string[]) => path.join(s.dir, ...p);

describe('QA-23: file store', () => {
  it('copies the seed on first start and serves it', async () => {
    const r = await call(s.url, 'GET', '/platform');
    expect(r.status).toBe(200);
    expect(r.json.users).toHaveLength(5);
    expect(fs.existsSync(file('companies', 'adwia', 'consignments.json'))).toBe(true);
    const c = await call(s.url, 'GET', '/companies/adwia/consignments');
    expect(c.json.items).toHaveLength(500);
  });

  it('writes atomically (no tmp left), pretty JSON, increments revision', async () => {
    const doc = (await call(s.url, 'GET', '/companies/nova-labs/suppliers')).json;
    doc.items[0].city = 'Changed City';
    const put = await call(s.url, 'PUT', '/companies/nova-labs/suppliers', doc);
    expect(put.status).toBe(200);
    expect(put.json.revision).toBe(doc.revision + 1);
    const text = fs.readFileSync(file('companies', 'nova-labs', 'suppliers.json'), 'utf8');
    expect(text).toContain('\n  "items": [');
    expect(JSON.parse(text).items[0].city).toBe('Changed City');
    expect(fs.readdirSync(file('companies', 'nova-labs')).filter((f) => f.endsWith('.tmp'))).toEqual([]);
  });

  it('returns 409 STALE_REVISION for an old revision and leaves the file unchanged', async () => {
    const doc = (await call(s.url, 'GET', '/companies/nova-labs/suppliers')).json;
    const stale = { ...doc, revision: doc.revision - 1 };
    stale.items = [];
    const r = await call(s.url, 'PUT', '/companies/nova-labs/suppliers', stale);
    expect(r.status).toBe(409);
    expect(r.json.code).toBe('STALE_REVISION');
    expect(r.type).toContain('application/problem+json');
    expect(JSON.parse(fs.readFileSync(file('companies', 'nova-labs', 'suppliers.json'), 'utf8')).items.length).toBe(8);
  });

  it('rejects invalid company ids and invalid bodies', async () => {
    expect((await call(s.url, 'GET', '/companies/..%2F..%2Fplatform/company')).status).toBe(400);
    expect((await call(s.url, 'GET', '/companies/BAD_ID/company')).status).toBe(400);
    expect((await call(s.url, 'GET', '/companies/a/company')).status).toBe(400);
    const doc = (await call(s.url, 'GET', '/companies/nova-labs/suppliers')).json;
    const bad = await call(s.url, 'PUT', '/companies/nova-labs/suppliers', { ...doc, items: [{ id: 1 }] });
    expect(bad.status).toBe(400);
    expect(bad.json.code).toBe('VALIDATION_FAILED');
    expect((await call(s.url, 'GET', '/companies/ghost-co/consignments')).status).toBe(404);
  });

  it('data persists after a restart of the server', async () => {
    const before = (await call(s.url, 'GET', '/companies/nova-labs/suppliers')).json;
    s = await s.restart();
    A = await adminSession(s.url);
    const after = (await call(s.url, 'GET', '/companies/nova-labs/suppliers')).json;
    expect(after.revision).toBe(before.revision);
    expect(after.items[0].city).toBe('Changed City');
  });

  it('creates a company folder, rejects a duplicate id, syncs the platform index', async () => {
    const adwia = (await call(s.url, 'GET', '/companies/adwia/company')).json.company;
    const company = { ...adwia, id: 'acme-co', name: 'Acme', shortName: 'Acme' };
    const r = await call(s.url, 'POST', '/companies', { company, memberships: [{ userId: 'u-nadia', role: 'QA_MANAGER' }] });
    expect(r.status).toBe(201);
    expect(fs.existsSync(file('companies', 'acme-co', 'evaluations.json'))).toBe(true);
    expect((await call(s.url, 'POST', '/companies', { company })).json.code).toBe('COMPANY_EXISTS');
    const p = (await call(s.url, 'GET', '/platform')).json;
    expect(p.companies.some((c: { id: string }) => c.id === 'acme-co')).toBe(true);
    expect(p.users.find((u: { id: string }) => u.id === 'u-nadia').memberships.some((m: { companyId: string }) => m.companyId === 'acme-co')).toBe(true);
  });
});

describe('QA-19: export, import, reset', () => {
  it('export then import round-trips identically (apart from revisions)', async () => {
    const b1 = (await call(s.url, 'GET', '/companies/nova-labs/export')).json;
    expect((await call(s.url, 'POST', '/companies/nova-labs/import', b1)).status).toBe(200);
    const b2 = (await call(s.url, 'GET', '/companies/nova-labs/export')).json;
    const strip = (b: any) => ({ c: b.company.company, i: b.consignments.items, s: b.suppliers.items, e: b.evaluations.items, r: b.repeatGroups.items });
    expect(strip(b2)).toEqual(strip(b1));
    expect(b2.consignments.revision).toBeGreaterThan(b1.consignments.revision);
  });

  it('an invalid bundle is rejected without changing files', async () => {
    const b = (await call(s.url, 'GET', '/companies/nova-labs/export')).json;
    const before = fs.readFileSync(file('companies', 'nova-labs', 'consignments.json'), 'utf8');
    b.consignments.items[0].serial = 'oops';
    const r = await call(s.url, 'POST', '/companies/nova-labs/import', b);
    expect(r.status).toBe(400);
    expect(fs.readFileSync(file('companies', 'nova-labs', 'consignments.json'), 'utf8')).toBe(before);
    const wrong = (await call(s.url, 'GET', '/companies/adwia/export')).json;
    expect((await call(s.url, 'POST', '/companies/nova-labs/import', wrong)).status).toBe(400);
  });

  it('reset restores the seed; a company without seed cannot be reset', async () => {
    const doc = (await call(s.url, 'GET', '/companies/nova-labs/suppliers')).json;
    await call(s.url, 'PUT', '/companies/nova-labs/suppliers', { ...doc, items: [] });
    expect((await call(s.url, 'POST', '/companies/nova-labs/reset')).status).toBe(200);
    const after = (await call(s.url, 'GET', '/companies/nova-labs/suppliers')).json;
    expect(after.items).toHaveLength(8);
    expect((await call(s.url, 'POST', '/companies/acme-co/reset')).status).toBe(404);
  });
});
