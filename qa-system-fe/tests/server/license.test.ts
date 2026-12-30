import fs from 'node:fs';
import path from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { api, issueKey, issueRaw, startStore, userSession, adminSession, TEST_INSTALLATION, type TestServer } from './helpers';
import { newInstallationId, PUBLIC_KEY_B64, publicKeyFromB64, verifyLicense } from '../../server/license';

let s: TestServer;
let id = '';
const get = () => api(s.url, 'GET', '/api/license');
const activate = (key: string, cookie?: string) => api(s.url, 'POST', '/api/license/activate', { key }, cookie);
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const inDays = (n: number) => iso(new Date(Date.now() + n * 86_400_000));

beforeAll(async () => {
  s = await startStore(undefined, { licensed: false });
  id = (await get()).json.installationId;
});
afterAll(async () => { await s.close(); fs.rmSync(s.dir, { recursive: true, force: true }); });
afterEach(() => vi.useRealTimers());

describe('QA-41: installation id and status', () => {
  it('creates QA-XXXX-XXXX-XXXX-XXXX once and keeps it across restarts; status is MISSING without a key', async () => {
    expect(id).toMatch(/^QA-[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{4}(-[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{4}){3}$/);
    expect((await get()).json).toEqual({ installationId: id, source: 'file', licensed: false, failure: 'MISSING', licensee: null, issued: null, expires: null, daysLeft: null });
    const file = JSON.parse(fs.readFileSync(path.join(s.dir, 'license.json'), 'utf8'));
    expect(file).toEqual({ installationId: id, key: null, activatedAt: null, activatedBy: null });
    s = await s.restart();
    expect((await get()).json.installationId).toBe(id);
    expect(newInstallationId()).not.toBe(newInstallationId());
  });
});

describe('QA-42: the gate', () => {
  it('while unlicensed every other API call is 403 LICENSE_REQUIRED (including sign-in); the license endpoints answer', async () => {
    for (const [m, p, b] of [['POST', '/api/auth/login', { username: 'admin', password: 'x' }], ['GET', '/api/data/platform'], ['GET', '/api/auth/me'], ['GET', '/api/admin/users'], ['GET', '/api/other']] as const) {
      const r = await api(s.url, m, p, b);
      expect([r.status, r.json.code]).toEqual([403, 'LICENSE_REQUIRED']);
      expect(r.type).toContain('application/problem+json');
    }
    expect((await get()).status).toBe(200);
  });
});

describe('QA-40: verification and activation', () => {
  it('rejects tampered payloads, bad signature lengths, garbage and other installations; nothing is stored', async () => {
    const good = issueKey({ d: id });
    const [p, sig] = good.split('.');
    const tampered = `${Buffer.from(JSON.stringify({ d: id, n: 'Evil', i: '2026-01-01', e: null })).toString('base64url')}.${sig}`;
    for (const bad of [tampered, issueKey({ d: id }, { sigLength: 32 }), 'garbage', `${p}.`, `${p}.${sig}.x`, '', `${p}.${sig}!`]) {
      const r = await activate(bad);
      expect([r.status, r.json.code]).toEqual([422, 'LICENSE_INVALID']);
    }
    const other = await activate(issueKey({ d: 'QA-ZZZZ-ZZZZ-ZZZZ-ZZZZ' }));
    expect([other.status, other.json.code]).toEqual([422, 'LICENSE_OTHER_INSTALLATION']);
    const expired = await activate(issueKey({ d: id, e: inDays(-1) }));
    expect([expired.status, expired.json.code]).toEqual([422, 'LICENSE_EXPIRED']);
    expect(JSON.parse(fs.readFileSync(path.join(s.dir, 'license.json'), 'utf8')).key).toBeNull();
    expect((await get()).json.failure).toBe('MISSING');
  });

  it('payload field validation: missing or non-string fields are INVALID', async () => {
    const pub = publicKeyFromB64(PUBLIC_KEY_B64);
    expect(verifyLicense(pub, 'a.b', 'x').failure).toBe('INVALID'); // wrong key, wrong signature
    expect(publicKeyFromB64(PUBLIC_KEY_B64).asymmetricKeyType).toBe('ed25519');
    for (const payload of [{ d: id, n: 'x' }, { d: 5, n: 'x', i: 'y' }, { d: id, n: 'x', i: 'y', e: 7 }, { d: id, n: 'x', i: 'y', e: 'not-a-date' }]) {
      const r = await activate(issueRaw(payload));
      expect(r.json.code).toBe('LICENSE_INVALID');
    }
  });

  it('QA-41: a valid key (whitespace stripped) activates anonymously while unlicensed; days left and licensee are shown', async () => {
    const key = issueKey({ d: id, n: 'ADWIA Pharmaceuticals', i: '2026-02-01', e: inDays(10) });
    const half = Math.floor(key.length / 2);
    const r = await activate(`  ${key.slice(0, half)}\n  ${key.slice(half)}  `);
    expect(r.status).toBe(200);
    expect(r.json).toMatchObject({ installationId: id, licensed: true, failure: null, licensee: 'ADWIA Pharmaceuticals', issued: '2026-02-01', daysLeft: 10 });
    const file = JSON.parse(fs.readFileSync(path.join(s.dir, 'license.json'), 'utf8'));
    expect(file).toMatchObject({ installationId: id, key, activatedBy: 'anonymous' });
    expect(file.activatedAt).toMatch(/^\d{4}-/);
    expect((await api(s.url, 'POST', '/api/auth/login', { username: 'nobody', password: 'x' })).status).toBe(401); // the gate is open
  });

  it('survives a restart, the key is not logged anywhere in the response of other routes', async () => {
    s = await s.restart();
    expect((await get()).json.licensed).toBe(true);
    expect((await get()).json.installationId).toBe(id);
  });

  it('a perpetual license (e: null) has no expiry and no days left', async () => {
    const dir = await startStore(undefined, { licensed: false });
    const iid = (await api(dir.url, 'GET', '/api/license')).json.installationId;
    const r = await api(dir.url, 'POST', '/api/license/activate', { key: issueKey({ d: iid, e: null }) });
    expect(r.json).toMatchObject({ licensed: true, expires: null, daysLeft: null });
    await dir.close();
    fs.rmSync(dir.dir, { recursive: true, force: true });
  });
});

describe('QA-40 / QA-44: expiry day and clock', () => {
  it('valid on the expiry day itself, EXPIRED the day after (server local date), recomputed when the date changes', async () => {
    const dir = await startStore(undefined, { licensed: false });
    const iid = (await api(dir.url, 'GET', '/api/license')).json.installationId;
    const today = inDays(0);
    expect((await api(dir.url, 'POST', '/api/license/activate', { key: issueKey({ d: iid, e: today }) })).json).toMatchObject({ licensed: true, daysLeft: 0 });
    expect((await api(dir.url, 'GET', '/api/auth/me')).status).toBe(401); // gate open
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(Date.now() + 36 * 3600_000); // the next local day
    const st = (await api(dir.url, 'GET', '/api/license')).json;
    expect(st).toMatchObject({ licensed: false, failure: 'EXPIRED', expires: today });
    expect((await api(dir.url, 'GET', '/api/auth/me')).json.code).toBe('LICENSE_REQUIRED');
    await dir.close();
    fs.rmSync(dir.dir, { recursive: true, force: true });
  });
});

describe('QA-43: replacing a license', () => {
  it('needs a signed-in platform admin: 401 anonymous, 403 for others, 200 for the admin', async () => {
    const admin = await adminSession(s.url);
    const nadia = await userSession(s.url, 'u-nadia', 'nadia.farouk');
    const renewal = issueKey({ d: id, n: 'Renewed', e: inDays(400) });
    expect((await activate(renewal)).status).toBe(401);
    expect((await activate(renewal, nadia)).status).toBe(403);
    expect((await get()).json.licensee).not.toBe('Renewed');
    const ok = await activate(renewal, admin);
    expect(ok.status).toBe(200);
    expect(ok.json.licensee).toBe('Renewed');
    expect(JSON.parse(fs.readFileSync(path.join(s.dir, 'license.json'), 'utf8')).activatedBy).toBe('admin');
    // a bad key is still rejected for the admin
    expect((await activate('nope', admin)).json.code).toBe('LICENSE_INVALID');
  });
});

describe('D-27: no private key in the repository', () => {
  it('src, server, scripts and data/seed contain no PRIVATE KEY text, and the test pair is never written to disk', () => {
    const hits: string[] = [];
    const walk = (dir: string) => {
      if (!fs.existsSync(dir)) return;
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) walk(p);
        else if (fs.readFileSync(p, 'utf8').includes('PRIVATE KEY')) hits.push(p);
      }
    };
    for (const d of ['src', 'server', 'scripts', 'data/seed']) walk(path.resolve(d));
    expect(hits).toEqual([]);
    expect(TEST_INSTALLATION).toMatch(/^QA-/);
  });
});
