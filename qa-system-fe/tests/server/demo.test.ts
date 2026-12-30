import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { ADMIN_PASSWORD, api, issueKey, login, makeSeedDir, startStore, type TestServer } from './helpers';

const servers: TestServer[] = [];
afterEach(async () => {
  for (const s of servers.splice(0)) {
    await s.close();
    fs.rmSync(s.dir, { recursive: true, force: true });
  }
});
const start = async (opts: Parameters<typeof startStore>[1]) => {
  const s = await startStore(undefined, opts);
  servers.push(s);
  await api(s.url, 'GET', '/api/license'); // seeding is lazy: the first request starts it
  return s;
};
const DEMO_PW = 'Demo-Test-Only-1!';
const ADMIN_PW = 'Hosted#Admin-7391';

describe('first start on an empty data folder (Railway volume)', () => {
  it('creates the folders, copies the seed from the repository seed dir and works', async () => {
    const seedDir = makeSeedDir();
    const s = await start({ seedDir, demo: true });
    expect(fs.existsSync(path.join(s.dir, 'seed'))).toBe(false);
    expect(fs.readdirSync(path.join(s.dir, 'companies'))).toEqual(['nova-labs']);
    expect((await api(s.url, 'POST', '/api/auth/login', { username: 'admin', password: ADMIN_PASSWORD })).status).toBe(200);
    fs.rmSync(seedDir, { recursive: true, force: true });
  });
});

describe('D-33: seed filter', () => {
  it('QA_SEED_COMPANIES copies only the listed companies and trims platform.json', async () => {
    const s = await start({ seedCompanies: ['nova-labs'] });
    expect(fs.readdirSync(path.join(s.dir, 'companies'))).toEqual(['nova-labs']);
    const platform = JSON.parse(fs.readFileSync(path.join(s.dir, 'platform.json'), 'utf8'));
    expect(platform.companies.map((c: { id: string }) => c.id)).toEqual(['nova-labs']);
    // admin stays (platform admin); users with no remaining membership are dropped; memberships of other companies removed
    expect(platform.users.map((u: { username: string }) => u.username).sort()).toEqual(['admin', 'karim.nabil']);
    expect(platform.users.find((u: { username: string }) => u.username === 'karim.nabil').memberships).toEqual([{ companyId: 'nova-labs', role: 'QA_MANAGER' }]);
    expect(fs.existsSync(path.join(s.dir, 'companies', 'adwia'))).toBe(false);
    expect(fs.readFileSync(path.join(s.dir, 'platform.json'), 'utf8')).not.toMatch(/adwia/i);
  });

  it('QA_DEMO defaults the filter to nova-labs; without any filter both companies load', async () => {
    const demo = await start({ demo: true });
    expect(fs.readdirSync(path.join(demo.dir, 'companies'))).toEqual(['nova-labs']);
    const full = await start({});
    expect(fs.readdirSync(path.join(full.dir, 'companies')).sort()).toEqual(['adwia', 'nova-labs']);
  });
});

describe('D-34: demo user, admin password', () => {
  it('GET /api/demo is public, shows the username only in demo mode and never a password (even while unlicensed)', async () => {
    const off = await start({ licensed: false });
    expect((await api(off.url, 'GET', '/api/demo')).json).toEqual({ demo: false });
    const on = await start({ licensed: false, demo: true, demoPassword: DEMO_PW });
    expect((await api(on.url, 'GET', '/api/demo')).json).toEqual({ demo: true, username: 'demo' }); // the password is never returned
  });

  it('the demo user signs in without a forced change, is QA_MANAGER of nova-labs only, and cannot be altered (DEMO_ACCOUNT)', async () => {
    const s = await start({ demo: true, demoPassword: DEMO_PW, adminPassword: ADMIN_PW });
    const r = await api(s.url, 'POST', '/api/auth/login', { username: 'demo', password: DEMO_PW });
    expect(r.status).toBe(200);
    expect(r.json.mustChangePassword).toBe(false);
    expect(r.json.user).toMatchObject({ username: 'demo', name: 'Demo User', platformAdmin: false, memberships: [{ companyId: 'nova-labs', role: 'QA_MANAGER' }] });
    const demo = r.setCookie!.split(';')[0]!;
    const own = await api(s.url, 'POST', '/api/auth/change-password', { currentPassword: DEMO_PW, newPassword: 'Other@Pass1234' }, demo);
    expect([own.status, own.json.code]).toEqual([403, 'DEMO_ACCOUNT']);
    expect((await api(s.url, 'GET', '/api/data/companies/nova-labs/company', undefined, demo)).status).toBe(200);
    expect((await api(s.url, 'GET', '/api/data/companies/adwia/company', undefined, demo)).status).toBe(403);
    const admin = await login(s.url, 'admin', ADMIN_PW);
    const adm = (m: string, p: string, b?: unknown) => api(s.url, m, `/api/admin/users/u-demo${p}`, b, admin);
    for (const res of [
      await adm('POST', '/password', { password: 'Other@Pass1234' }),
      await adm('PUT', '', { name: 'Demo User', title: 'x', platformAdmin: false, active: false }),
      await adm('PUT', '/memberships', { memberships: [] }),
    ]) expect([res.status, res.json.code]).toEqual([403, 'DEMO_ACCOUNT']);
    const platform = (await api(s.url, 'GET', '/api/data/platform', undefined, admin)).json;
    platform.users.find((u: { username: string }) => u.username === 'demo').memberships = [];
    expect((await api(s.url, 'PUT', '/api/data/platform', platform, admin)).json.code).toBe('DEMO_ACCOUNT');
  });

  it('the demo user is re-created on restart; QA_ADMIN_PASSWORD replaces the seed password and is not forced to change', async () => {
    let s = await start({ demo: true, demoPassword: DEMO_PW, adminPassword: ADMIN_PW });
    expect((await api(s.url, 'POST', '/api/auth/login', { username: 'admin', password: 'Wrong-Test-Pass-9!' })).status).toBe(401);
    const r = await api(s.url, 'POST', '/api/auth/login', { username: 'admin', password: ADMIN_PW });
    expect([r.status, r.json.mustChangePassword]).toEqual([200, false]);
    const creds = fs.readFileSync(path.join(s.dir, 'credentials.json'), 'utf8');
    expect(creds).not.toContain(ADMIN_PW);
    expect(creds).not.toContain(DEMO_PW);
    s = await s.restart();
    servers.push(s);
    expect((await api(s.url, 'POST', '/api/auth/login', { username: 'demo', password: DEMO_PW })).status).toBe(200);
    expect((await api(s.url, 'POST', '/api/auth/login', { username: 'admin', password: ADMIN_PW })).status).toBe(200);
  });

  it('demo mode without QA_DEMO_PASSWORD has no demo user and shows no credentials', async () => {
    const s = await start({ demo: true });
    expect((await api(s.url, 'GET', '/api/demo')).json).toEqual({ demo: true });
    expect((await api(s.url, 'POST', '/api/auth/login', { username: 'demo', password: DEMO_PW })).status).toBe(401);
    const platform = JSON.parse(fs.readFileSync(path.join(s.dir, 'platform.json'), 'utf8'));
    expect(platform.users.some((u: { username: string }) => u.username === 'demo')).toBe(false);
  });

  it('without demo mode the demo account protection does not apply', async () => {
    const s = await start({});
    expect((await api(s.url, 'POST', '/api/auth/login', { username: 'demo', password: DEMO_PW })).json.code).toBe('INVALID_CREDENTIALS');
  });
});

describe('D-35: license from the environment', () => {
  const ID = 'QA-UTLR-4VRL-QYNY-NEC2';

  it('QA_INSTALLATION_ID fixes the id, QA_LICENSE_KEY licenses the host (source env), the key never has to be on disk', async () => {
    const s = await start({ licensed: false, installationId: ID, licenseKey: issueKey({ d: ID, n: 'Spell QA demo' }) });
    const st = (await api(s.url, 'GET', '/api/license')).json;
    expect(st).toMatchObject({ installationId: ID, source: 'env', licensed: true, licensee: 'Spell QA demo' });
    expect((await api(s.url, 'POST', '/api/auth/login', { username: 'nobody', password: 'x' })).status).toBe(401); // gate open
  });

  it('without a key the demo is unlicensed with the fixed id; an env key for another id is OTHER_INSTALLATION', async () => {
    const none = await start({ licensed: false, installationId: ID });
    expect((await api(none.url, 'GET', '/api/license')).json).toMatchObject({ installationId: ID, licensed: false, failure: 'MISSING', source: 'file' });
    expect((await api(none.url, 'POST', '/api/auth/login', { username: 'admin', password: 'x' })).json.code).toBe('LICENSE_REQUIRED');
    const wrong = await start({ licensed: false, installationId: ID, licenseKey: issueKey({ d: 'QA-ZZZZ-ZZZZ-ZZZZ-ZZZZ' }) });
    expect((await api(wrong.url, 'GET', '/api/license')).json.failure).toBe('OTHER_INSTALLATION');
  });

  it('activation through the UI works while the env key is valid (source becomes file); an invalid id is refused', async () => {
    const s = await start({ licensed: false, installationId: ID });
    const act = await api(s.url, 'POST', '/api/license/activate', { key: issueKey({ d: ID }) });
    expect(act.json).toMatchObject({ licensed: true, source: 'file' });
    await expect(startStore(undefined, { installationId: 'nope' })).rejects.toThrow(/QA_INSTALLATION_ID/);
  });
});

describe('D-36: behind a proxy', () => {
  it('Secure cookie when X-Forwarded-Proto is https; the Origin check uses X-Forwarded-Host', async () => {
    const s = await start({});
    const body = { username: 'admin', password: ADMIN_PASSWORD };
    const https = await api(s.url, 'POST', '/api/auth/login', body, undefined, { 'X-Forwarded-Proto': 'https' });
    expect(https.setCookie).toMatch(/; Secure/);
    const http = await api(s.url, 'POST', '/api/auth/login', body);
    expect(http.setCookie).not.toMatch(/Secure/);
    const proxied = await api(s.url, 'POST', '/api/auth/login', body, undefined, { Origin: 'https://spell-qa.onrender.com', 'X-Forwarded-Host': 'spell-qa.onrender.com' });
    expect(proxied.status).toBe(200);
    const evil = await api(s.url, 'POST', '/api/auth/login', body, undefined, { Origin: 'https://evil.example', 'X-Forwarded-Host': 'spell-qa.onrender.com' });
    expect(evil.status).toBe(403);
  });
});
