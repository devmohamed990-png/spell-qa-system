import fs from 'node:fs';
import path from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { api, adminSession, call, FINAL_PASSWORD, login, startStore, TEMP_PASSWORD, userSession, ADMIN_PASSWORD, type TestServer } from './helpers';

let s: TestServer;
let admin = '';
beforeAll(async () => { s = await startStore(); admin = await adminSession(s.url); });
afterAll(async () => { await s.close(); fs.rmSync(s.dir, { recursive: true, force: true }); });
afterEach(() => vi.useRealTimers());

const post = (p: string, body?: unknown, cookie?: string) => api(s.url, 'POST', p, body, cookie);
const adm = (method: string, p: string, body?: unknown) => api(s.url, method, `/api/admin${p}`, body, admin);
const setPw = (id: string, password = TEMP_PASSWORD) => adm('POST', `/users/${id}/password`, { password });
const credsFile = () => path.join(s.dir, 'credentials.json');
const creds = () => JSON.parse(fs.readFileSync(credsFile(), 'utf8')) as { items: { userId: string; passwordHash: string; salt: string; lockedUntil: string | null; failedAttempts: number; mustChangePassword: boolean }[] };
const newUser = (username: string, extra: Record<string, unknown> = {}) => ({ name: 'Test User', title: 'QA', username, password: TEMP_PASSWORD, platformAdmin: false, memberships: [], ...extra });

describe('QA-30: sign-in', () => {
  it('signs the bootstrap admin in with an HttpOnly, SameSite=Strict, Path=/ cookie and no hash in the answer', async () => {
    const r = await post('/api/auth/login', { username: 'Admin', password: ADMIN_PASSWORD });
    expect(r.status).toBe(200);
    expect(r.json.user).toMatchObject({ username: 'admin', name: 'System Administrator', platformAdmin: true, active: true });
    expect(r.json.mustChangePassword).toBe(false);
    expect(r.setCookie).toMatch(/^qa_session=[0-9a-f]{64}; HttpOnly; SameSite=Strict; Path=\//);
    expect(JSON.stringify(r.json)).not.toMatch(/hash|salt/i);
    const me = await api(s.url, 'GET', '/api/auth/me', undefined, r.setCookie!.split(';')[0]);
    expect(me.json.user.id).toBe(r.json.user.id);
  });

  it('a wrong password and an unknown user give the same answer', async () => {
    const wrong = await post('/api/auth/login', { username: 'admin', password: 'Wrong@Pass1' });
    const unknown = await post('/api/auth/login', { username: 'nobody', password: 'Wrong@Pass1' });
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(wrong.json).toEqual(unknown.json);
    expect(wrong.json.code).toBe('INVALID_CREDENTIALS');
    expect(wrong.setCookie).toBeNull();
  });

  it('logout ends the session and clears the cookie', async () => {
    const c = await login(s.url, 'admin', ADMIN_PASSWORD);
    const out = await post('/api/auth/logout', undefined, c);
    expect(out.status).toBe(200);
    expect(out.setCookie).toMatch(/Max-Age=0/);
    expect((await api(s.url, 'GET', '/api/auth/me', undefined, c)).status).toBe(401);
  });

  it('GET /api/auth/me without a session is 401 UNAUTHENTICATED', async () => {
    const r = await api(s.url, 'GET', '/api/auth/me');
    expect(r.status).toBe(401);
    expect(r.json.code).toBe('UNAUTHENTICATED');
  });

  it('D-18: a session idle for more than 8 hours is rejected, activity renews it', async () => {
    const c = await login(s.url, 'admin', ADMIN_PASSWORD);
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(Date.now() + 7 * 3600_000);
    expect((await api(s.url, 'GET', '/api/auth/me', undefined, c)).status).toBe(200);
    vi.setSystemTime(Date.now() + 9 * 3600_000);
    expect((await api(s.url, 'GET', '/api/auth/me', undefined, c)).status).toBe(401);
  });

  it('refuses a state-changing call from another origin', async () => {
    const r = await api(s.url, 'POST', '/api/auth/login', { username: 'admin', password: ADMIN_PASSWORD }, undefined, { Origin: 'http://evil.example' });
    expect(r.status).toBe(403);
  });
});

describe('QA-31: lockout, disabled and no-password users', () => {
  it('locks after 5 failures (5th answers ACCOUNT_LOCKED), even for the right password; admin unlock restores it', async () => {
    expect((await setPw('u-omar')).status).toBe(200);
    for (let i = 0; i < 4; i++) expect((await post('/api/auth/login', { username: 'omar.hassan', password: 'Bad@Pass123' })).json.code).toBe('INVALID_CREDENTIALS');
    const fifth = await post('/api/auth/login', { username: 'omar.hassan', password: 'Bad@Pass123' });
    expect(fifth.status).toBe(423);
    expect(fifth.json.code).toBe('ACCOUNT_LOCKED');
    expect(fifth.json.minutesLeft).toBeGreaterThan(13);
    const right = await post('/api/auth/login', { username: 'omar.hassan', password: TEMP_PASSWORD });
    expect(right.status).toBe(423);
    expect((await adm('GET', '/users')).json.find((u: { id: string }) => u.id === 'u-omar').lockedUntil).not.toBeNull();
    expect((await adm('POST', '/users/u-omar/unlock')).status).toBe(200);
    expect((await post('/api/auth/login', { username: 'omar.hassan', password: TEMP_PASSWORD })).status).toBe(200);
  });

  it('a successful sign-in resets the counter', async () => {
    for (let i = 0; i < 4; i++) await post('/api/auth/login', { username: 'omar.hassan', password: 'Bad@Pass123' });
    expect((await post('/api/auth/login', { username: 'omar.hassan', password: TEMP_PASSWORD })).status).toBe(200);
    expect(creds().items.find((i) => i.userId === 'u-omar')!.failedAttempts).toBe(0);
    for (let i = 0; i < 4; i++) expect((await post('/api/auth/login', { username: 'omar.hassan', password: 'Bad@Pass123' })).status).toBe(401);
    await adm('POST', '/users/u-omar/unlock');
  });

  it('the lock ends after 15 minutes', async () => {
    for (let i = 0; i < 5; i++) await post('/api/auth/login', { username: 'omar.hassan', password: 'Bad@Pass123' });
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(Date.now() + 16 * 60_000);
    expect((await post('/api/auth/login', { username: 'omar.hassan', password: TEMP_PASSWORD })).status).toBe(200);
  });

  it('a disabled user cannot sign in (ACCOUNT_DISABLED) and a user with no password gets INVALID_CREDENTIALS', async () => {
    await setPw('u-mona');
    const cookie = await login(s.url, 'mona.adel', TEMP_PASSWORD);
    const off = await adm('PUT', '/users/u-mona', { name: 'Mona Adel', title: 'Viewer', platformAdmin: false, active: false });
    expect(off.status).toBe(200);
    expect((await api(s.url, 'GET', '/api/auth/me', undefined, cookie)).status).toBe(401);
    const r = await post('/api/auth/login', { username: 'mona.adel', password: TEMP_PASSWORD });
    expect(r.status).toBe(403);
    expect(r.json.code).toBe('ACCOUNT_DISABLED');
    const none = await post('/api/auth/login', { username: 'karim.nabil', password: 'Anything@123' });
    expect(none.json.code).toBe('INVALID_CREDENTIALS');
    expect((await adm('GET', '/users')).json.find((u: { id: string }) => u.id === 'u-karim').hasPassword).toBe(false);
    await adm('PUT', '/users/u-mona', { name: 'Mona Adel', title: 'Viewer', platformAdmin: false, active: true });
  });
});

describe('QA-33 / QA-34: forced password change', () => {
  it('the gate returns 403 PASSWORD_CHANGE_REQUIRED on data and admin routes, but allows me and logout', async () => {
    await adm('POST', '/users', newUser('gate.user', { memberships: [{ companyId: 'adwia', role: 'VIEWER' }] }));
    const c = await login(s.url, 'gate.user', TEMP_PASSWORD);
    expect((await api(s.url, 'GET', '/api/auth/me', undefined, c)).json.mustChangePassword).toBe(true);
    for (const p of ['/platform', '/companies/adwia/company', '/companies/adwia/export']) {
      const r = await call(s.url, 'GET', p, undefined, c);
      expect(r.status).toBe(403);
      expect(r.json.code).toBe('PASSWORD_CHANGE_REQUIRED');
    }
    expect((await api(s.url, 'GET', '/api/admin/users', undefined, c)).json.code).toBe('PASSWORD_CHANGE_REQUIRED');
    expect((await post('/api/auth/logout', undefined, c)).status).toBe(200);
  });

  it('change password: wrong current, weak, same, then success clears the flag and ends other sessions', async () => {
    await adm('POST', '/users', newUser('change.user', { memberships: [{ companyId: 'adwia', role: 'VIEWER' }] }));
    const c1 = await login(s.url, 'change.user', TEMP_PASSWORD);
    const c2 = await login(s.url, 'change.user', TEMP_PASSWORD);
    const wrong = await post('/api/auth/change-password', { currentPassword: 'Nope@Pass123', newPassword: FINAL_PASSWORD }, c1);
    expect([wrong.status, wrong.json.code]).toEqual([400, 'WRONG_PASSWORD']);
    const weak = await post('/api/auth/change-password', { currentPassword: TEMP_PASSWORD, newPassword: 'short' }, c1);
    expect([weak.status, weak.json.code]).toEqual([400, 'WEAK_PASSWORD']);
    expect(weak.json.failed).toEqual(expect.arrayContaining(['length', 'upper', 'digit', 'special']));
    const same = await post('/api/auth/change-password', { currentPassword: TEMP_PASSWORD, newPassword: TEMP_PASSWORD }, c1);
    expect([same.status, same.json.code]).toEqual([400, 'SAME_PASSWORD']);
    const ok = await post('/api/auth/change-password', { currentPassword: TEMP_PASSWORD, newPassword: FINAL_PASSWORD }, c1);
    expect(ok.json).toEqual({ ok: true });
    expect((await api(s.url, 'GET', '/api/auth/me', undefined, c1)).json.mustChangePassword).toBe(false);
    expect((await call(s.url, 'GET', '/companies/adwia/company', undefined, c1)).status).toBe(200);
    expect((await api(s.url, 'GET', '/api/auth/me', undefined, c2)).status).toBe(401);
    expect((await post('/api/auth/login', { username: 'change.user', password: TEMP_PASSWORD })).status).toBe(401);
    expect((await post('/api/auth/login', { username: 'change.user', password: FINAL_PASSWORD })).json.mustChangePassword).toBe(false);
    const row = (await adm('GET', '/users')).json.find((u: { username: string }) => u.username === 'change.user');
    expect(row.passwordChangedAt).not.toBeNull();
  });

  it('QA-32: change-password and create enforce the policy, including password equal to username', async () => {
    const c = await login(s.url, 'change.user', FINAL_PASSWORD);
    expect((await post('/api/auth/change-password', { currentPassword: FINAL_PASSWORD, newPassword: 'x' }, c)).json.code).toBe('WEAK_PASSWORD');
    const r = await adm('POST', '/users', newUser('eq.user.1', { password: 'eq.user.1' }));
    expect([r.status, r.json.code]).toEqual([400, 'WEAK_PASSWORD']);
  });
});

describe('QA-35..QA-37: administration', () => {
  it('QA-35: create a user; duplicate username (any case) is USERNAME_TAKEN; hashes only in credentials.json', async () => {
    const body = newUser('new.person', { name: 'New Person', memberships: [{ companyId: 'nova-labs', role: 'QA_OFFICER' }] });
    const r = await adm('POST', '/users', body);
    expect(r.status).toBe(201);
    expect(r.json).toMatchObject({ username: 'new.person', hasPassword: true, mustChangePassword: true, active: true });
    expect((await adm('POST', '/users', { ...body, username: 'NEW.person' })).json.code).toBe('USERNAME_TAKEN');
    expect((await adm('POST', '/users', { ...body, username: 'ab' })).status).toBe(400);
    expect((await adm('POST', '/users', { ...body, username: 'other.one', password: 'weak' })).json.code).toBe('WEAK_PASSWORD');
    expect((await adm('POST', '/users', { ...body, username: 'other.two', memberships: [{ companyId: 'ghost', role: 'VIEWER' }] })).status).toBe(400);
    const platformText = fs.readFileSync(path.join(s.dir, 'platform.json'), 'utf8');
    expect(platformText).not.toMatch(/passwordHash|salt/);
    expect(platformText).toContain('new.person');
    expect(creds().items.find((i) => i.userId === r.json.id)?.mustChangePassword).toBe(true);
    expect(fs.readFileSync(credsFile(), 'utf8')).not.toContain(TEMP_PASSWORD);
  });

  it('only a platform admin may create users, set passwords, edit and unlock', async () => {
    const nadia = await userSession(s.url, 'u-nadia', 'nadia.farouk');
    const as = (m: string, p: string, b?: unknown) => api(s.url, m, `/api/admin${p}`, b, nadia);
    expect((await as('POST', '/users', newUser('x.y.z'))).status).toBe(403);
    expect((await as('POST', '/users/u-omar/password', { password: TEMP_PASSWORD })).status).toBe(403);
    expect((await as('PUT', '/users/u-omar', { name: 'O', title: '', platformAdmin: true, active: true })).status).toBe(403);
    expect((await as('POST', '/users/u-omar/unlock')).status).toBe(403);
    expect((await api(s.url, 'POST', '/api/admin/users', {}, undefined)).status).toBe(401);
  });

  it('QA-36: set password sets the flag and ends every session of that user', async () => {
    const c = await userSession(s.url, 'u-mona', 'mona.adel');
    expect((await api(s.url, 'GET', '/api/auth/me', undefined, c)).json.mustChangePassword).toBe(false);
    expect((await setPw('u-mona', 'Another@Pass99')).status).toBe(200);
    expect((await api(s.url, 'GET', '/api/auth/me', undefined, c)).status).toBe(401);
    expect(creds().items.find((i) => i.userId === 'u-mona')!.mustChangePassword).toBe(true);
    expect((await setPw('u-mona', 'weak')).json.code).toBe('WEAK_PASSWORD');
    expect((await post('/api/auth/login', { username: 'mona.adel', password: 'Another@Pass99' })).json.mustChangePassword).toBe(true);
    expect((await setPw('u-ghost')).status).toBe(404);
  });

  it('QA-37: the last active platform admin cannot be deactivated or lose the flag; with a second admin it can', async () => {
    const off = await adm('PUT', '/users/u-sara', { name: 'System Administrator', title: '', platformAdmin: true, active: false });
    expect([off.status, off.json.code]).toEqual([422, 'LAST_ADMIN']);
    const demote = await adm('PUT', '/users/u-sara', { name: 'System Administrator', title: '', platformAdmin: false, active: true });
    expect(demote.json.code).toBe('LAST_ADMIN');
    const platform = (await call(s.url, 'GET', '/platform', undefined, admin)).json;
    platform.users.find((u: { id: string }) => u.id === 'u-sara').platformAdmin = false;
    expect((await call(s.url, 'PUT', '/platform', platform, admin)).json.code).toBe('LAST_ADMIN');
    const second = await adm('POST', '/users', newUser('second.admin', { platformAdmin: true }));
    expect(second.status).toBe(201);
    expect((await adm('PUT', '/users/u-sara', { name: 'System Administrator', title: '', platformAdmin: true, active: false })).status).toBe(200);
    const c2 = await login(s.url, 'second.admin', TEMP_PASSWORD);
    await post('/api/auth/change-password', { currentPassword: TEMP_PASSWORD, newPassword: FINAL_PASSWORD }, c2);
    const r = await api(s.url, 'PUT', '/api/admin/users/u-sara', { name: 'System Administrator', title: '', platformAdmin: true, active: true }, c2);
    expect(r.status).toBe(200);
    admin = await adminSession(s.url);
  });
});

describe('QA-38: QA_MANAGER and memberships', () => {
  it('a manager lists only users of own companies and changes roles only there', async () => {
    const nadia = await userSession(s.url, 'u-nadia', 'nadia.farouk');
    const list = await api(s.url, 'GET', '/api/admin/users', undefined, nadia);
    expect(list.status).toBe(200);
    const ids = list.json.map((u: { id: string }) => u.id);
    expect(ids).toEqual(expect.arrayContaining(['u-nadia', 'u-omar', 'u-mona', 'u-karim']));
    expect(ids).not.toContain('u-sara');
    const put = (id: string, memberships: unknown) => api(s.url, 'PUT', `/api/admin/users/${id}/memberships`, { memberships }, nadia);
    expect((await put('u-omar', [{ companyId: 'adwia', role: 'QA_MANAGER' }])).status).toBe(200);
    const bad = await put('u-karim', [{ companyId: 'adwia', role: 'QA_OFFICER' }, { companyId: 'nova-labs', role: 'VIEWER' }]);
    expect([bad.status, bad.json.code]).toEqual([403, 'FORBIDDEN']);
    expect((await put('u-karim', [{ companyId: 'nova-labs', role: 'QA_MANAGER' }, { companyId: 'adwia', role: 'QA_OFFICER' }])).status).toBe(200);
    // two managers (nadia, omar): nadia may step down
    expect((await put('u-nadia', [{ companyId: 'adwia', role: 'VIEWER' }])).status).toBe(200);
  });

  it('a manager adds a user of another company, cannot touch the other entry, and removes only own-company membership', async () => {
    const dir = await adm('POST', '/users', newUser('multi.user', { memberships: [{ companyId: 'nova-labs', role: 'QA_OFFICER' }] }));
    const id = dir.json.id as string;
    const nadia = await userSession(s.url, 'u-nadia', 'nadia.farouk'); // manager of adwia (restored by the previous test? ensure below)
    await adm('PUT', `/users/u-nadia/memberships`, { memberships: [{ companyId: 'adwia', role: 'QA_MANAGER' }] });
    const put = (memberships: unknown) => api(s.url, 'PUT', `/api/admin/users/${id}/memberships`, { memberships }, nadia);
    const added = await put([{ companyId: 'adwia', role: 'VIEWER' }]);
    expect(added.status).toBe(200);
    expect(added.json.memberships).toEqual(expect.arrayContaining([{ companyId: 'nova-labs', role: 'QA_OFFICER' }, { companyId: 'adwia', role: 'VIEWER' }]));
    expect(added.json.memberships).toHaveLength(2);
    expect((await put([{ companyId: 'adwia', role: 'VIEWER' }, { companyId: 'nova-labs', role: 'QA_OFFICER' }])).status).toBe(200); // same entry repeated is ignored
    const bad = await put([{ companyId: 'adwia', role: 'VIEWER' }, { companyId: 'nova-labs', role: 'QA_MANAGER' }]);
    expect([bad.status, bad.json.code]).toEqual([403, 'FORBIDDEN']);
    const removed = await put([]);
    expect(removed.status).toBe(200);
    expect(removed.json.memberships).toEqual([{ companyId: 'nova-labs', role: 'QA_OFFICER' }]);
    await adm('PUT', '/users/u-nadia/memberships', { memberships: [{ companyId: 'adwia', role: 'VIEWER' }] }); // restore: omar is the only adwia manager again
  });

  it('the last QA_MANAGER of a company cannot be removed or demoted by a manager', async () => {
    const omar = await userSession(s.url, 'u-omar', 'omar.hassan'); // omar is now the only adwia manager
    const r = await api(s.url, 'PUT', '/api/admin/users/u-omar/memberships', { memberships: [] }, omar);
    expect([r.status, r.json.code]).toEqual([422, 'LAST_MANAGER']);
    const r2 = await api(s.url, 'PUT', '/api/admin/users/u-omar/memberships', { memberships: [{ companyId: 'adwia', role: 'VIEWER' }] }, omar);
    expect(r2.json.code).toBe('LAST_MANAGER');
    // the platform admin is not bound by QA-38 and can still fix things
    expect((await api(s.url, 'PUT', '/api/admin/users/u-nadia/memberships', { memberships: [{ companyId: 'adwia', role: 'QA_MANAGER' }] }, admin)).status).toBe(200);
  });

  it('the user directory gives active users as {id, name, username} to a manager or admin, 403 to viewer and officer', async () => {
    const nadia = await userSession(s.url, 'u-nadia', 'nadia.farouk');
    const r = await api(s.url, 'GET', '/api/admin/users/directory', undefined, nadia);
    expect(r.status).toBe(200);
    expect(r.json.length).toBeGreaterThan(3);
    for (const u of r.json) expect(Object.keys(u).sort()).toEqual(['id', 'name', 'username']);
    expect(r.json.map((u: { id: string }) => u.id)).toContain('u-sara'); // users outside her companies are listed too
    await adm('PUT', '/users/u-karim', { name: 'Karim Nabil', title: '', platformAdmin: false, active: false });
    const asAdmin = await api(s.url, 'GET', '/api/admin/users/directory', undefined, admin);
    expect(asAdmin.json.map((u: { id: string }) => u.id)).not.toContain('u-karim'); // inactive users are left out
    await adm('PUT', '/users/u-karim', { name: 'Karim Nabil', title: '', platformAdmin: false, active: true });
    expect((await api(s.url, 'GET', '/api/admin/users/directory')).status).toBe(401);
    const mona = await userSession(s.url, 'u-mona', 'mona.adel');
    expect((await api(s.url, 'GET', '/api/admin/users/directory', undefined, mona)).status).toBe(403);
    await adm('PUT', '/users/u-omar/memberships', { memberships: [{ companyId: 'adwia', role: 'QA_OFFICER' }] });
    const omar = await userSession(s.url, 'u-omar', 'omar.hassan');
    expect((await api(s.url, 'GET', '/api/admin/users/directory', undefined, omar)).status).toBe(403);
    await adm('PUT', '/users/u-omar/memberships', { memberships: [{ companyId: 'adwia', role: 'QA_MANAGER' }] });
  });

  it('a viewer cannot use the admin user routes', async () => {
    const mona = await userSession(s.url, 'u-mona', 'mona.adel');
    expect((await api(s.url, 'GET', '/api/admin/users', undefined, mona)).status).toBe(403);
    expect((await api(s.url, 'PUT', '/api/admin/users/u-mona/memberships', { memberships: [{ companyId: 'adwia', role: 'QA_MANAGER' }] }, mona)).status).toBe(403);
  });
});

describe('D-23: access checks on /api/data', () => {
  it('401 without a session on every data route', async () => {
    for (const [m, p] of [['GET', '/platform'], ['GET', '/companies/adwia/company'], ['PUT', '/companies/adwia/suppliers'], ['POST', '/companies'], ['GET', '/companies/adwia/export']] as const) {
      const r = await call(s.url, m, p, m === 'GET' ? undefined : {});
      expect([r.status, r.json.code]).toEqual([401, 'UNAUTHENTICATED']);
    }
  });

  it('members read their company, non-members get 403, viewers cannot write, officers cannot import or reset', async () => {
    const karim = await userSession(s.url, 'u-karim', 'karim.nabil'); // manager of nova-labs, officer of adwia
    const mona = await userSession(s.url, 'u-mona', 'mona.adel'); // viewer of adwia
    expect((await call(s.url, 'GET', '/companies/nova-labs/suppliers', undefined, karim)).status).toBe(200);
    const sup = (await call(s.url, 'GET', '/companies/adwia/suppliers', undefined, mona)).json;
    expect(sup.items.length).toBeGreaterThan(0);
    const w = await call(s.url, 'PUT', '/companies/adwia/suppliers', sup, mona);
    expect([w.status, w.json.code]).toEqual([403, 'FORBIDDEN']);
    expect((await call(s.url, 'GET', '/companies/nova-labs/suppliers', undefined, mona)).status).toBe(403);
    expect((await call(s.url, 'GET', '/companies/nova-labs/export', undefined, mona)).status).toBe(403);
    expect((await call(s.url, 'PUT', '/companies/adwia/suppliers', sup, karim)).status).toBe(200);
    expect((await call(s.url, 'POST', '/companies/adwia/reset', undefined, karim)).status).toBe(403);
    expect((await call(s.url, 'POST', '/companies/adwia/import', {}, karim)).status).toBe(403);
    expect((await call(s.url, 'POST', '/companies/nova-labs/reset', undefined, karim)).status).toBe(200);
  });

  it('platform PUT and company creation need a platform admin; the admin sees every company', async () => {
    const mona = await userSession(s.url, 'u-mona', 'mona.adel');
    const doc = (await call(s.url, 'GET', '/platform', undefined, mona)).json;
    expect((await call(s.url, 'PUT', '/platform', doc, mona)).status).toBe(403);
    const company = (await call(s.url, 'GET', '/companies/adwia/company', undefined, admin)).json.company;
    expect((await call(s.url, 'POST', '/companies', { company: { ...company, id: 'zz-co' } }, mona)).status).toBe(403);
    expect((await call(s.url, 'GET', '/companies/nova-labs/company', undefined, admin)).status).toBe(200);
    expect((await call(s.url, 'GET', '/companies/ghost-co/consignments', undefined, admin)).status).toBe(404);
  });

  it('PUT /platform keeps usernames and activation: renames are rejected, activation is ignored, users cannot be added or removed', async () => {
    const doc = (await call(s.url, 'GET', '/platform', undefined, admin)).json;
    const renamed = structuredClone(doc);
    renamed.users[1].username = 'hacker';
    const r1 = await call(s.url, 'PUT', '/platform', renamed, admin);
    expect([r1.status, r1.json.code]).toEqual([400, 'VALIDATION_FAILED']);
    const noUsername = structuredClone(doc);
    delete noUsername.users[1].username;
    expect((await call(s.url, 'PUT', '/platform', noUsername, admin)).status).toBe(400);
    expect((await call(s.url, 'PUT', '/platform', { ...doc, users: doc.users.slice(0, -1) }, admin)).status).toBe(400);
    const flip = structuredClone(doc);
    const target = flip.users.find((u: { id: string }) => u.id === 'u-omar');
    target.active = false;
    target.title = 'Changed Title';
    const ok = await call(s.url, 'PUT', '/platform', flip, admin);
    expect(ok.status).toBe(200);
    expect(ok.json.users.find((u: { id: string }) => u.id === 'u-omar')).toMatchObject({ active: true, title: 'Changed Title' });
  });

  it('POST /companies with new users requires valid, unique usernames and creates passwordless users', async () => {
    const company = (await call(s.url, 'GET', '/companies/adwia/company', undefined, admin)).json.company;
    const nu = { id: 'u-newbie', username: 'newbie', name: 'Newbie', title: 'QA', platformAdmin: false, active: true, memberships: [] };
    const dup = await call(s.url, 'POST', '/companies', { company: { ...company, id: 'dup-co' }, newUsers: [{ ...nu, id: 'u-x', username: 'admin' }] }, admin);
    expect(dup.json.code).toBe('USERNAME_TAKEN');
    const r = await call(s.url, 'POST', '/companies', { company: { ...company, id: 'new-co' }, newUsers: [nu], memberships: [{ userId: 'u-newbie', role: 'QA_MANAGER' }] }, admin);
    expect(r.status).toBe(201);
    const u = (await adm('GET', '/users')).json.find((x: { id: string }) => x.id === 'u-newbie');
    expect(u).toMatchObject({ hasPassword: false, memberships: [{ companyId: 'new-co', role: 'QA_MANAGER' }] });
  });
});

describe('credentials never leak', () => {
  it('no GET response contains a hash, salt or credential field', async () => {
    const cookies = [admin, await userSession(s.url, 'u-mona', 'mona.adel')];
    const hashes = creds().items.flatMap((i) => [i.passwordHash, i.salt]);
    for (const cookie of cookies) {
      for (const p of ['/api/data/platform', '/api/admin/users', '/api/auth/me', '/api/data/companies/adwia/export', '/api/data/companies/adwia/company']) {
        const res = await fetch(`${s.url}${p}`, { headers: { Cookie: cookie } });
        const text = await res.text();
        expect(text).not.toMatch(/passwordHash|"salt"|failedAttempts/);
        for (const h of hashes) expect(text).not.toContain(h);
      }
    }
    expect(creds().items.length).toBeGreaterThan(1);
  });
});

describe('QA-39 / D-24b: remember me', () => {
  const sessionsFile = () => path.join(s.dir, 'sessions.json');
  const persisted = () => (fs.existsSync(sessionsFile()) ? (JSON.parse(fs.readFileSync(sessionsFile(), 'utf8')).items as { idHash: string; remember: boolean }[]) : []);
  const signIn = (remember?: boolean) => api(s.url, 'POST', '/api/auth/login', { username: 'admin', password: ADMIN_PASSWORD, remember });
  const cookieOf = (r: { setCookie: string | null }) => r.setCookie!.split(';')[0]!;

  it('a remembered cookie has Max-Age 30 days; a normal one has none; both keep HttpOnly, SameSite=Strict, Path=/', async () => {
    const on = await signIn(true);
    expect(on.setCookie).toContain('Max-Age=2592000');
    expect(on.setCookie).toMatch(/HttpOnly; SameSite=Strict; Path=\//);
    expect(on.json.remember).toBe(true);
    const off = await signIn(false);
    expect(off.setCookie).not.toMatch(/Max-Age|Expires/);
    expect((await api(s.url, 'GET', '/api/auth/me', undefined, cookieOf(on))).json.remember).toBe(true);
    expect((await api(s.url, 'GET', '/api/auth/me', undefined, cookieOf(off))).json.remember).toBe(false);
  });

  it('sessions.json holds only a hash of the id, and only remembered sessions', async () => {
    const on = await signIn(true);
    const off = await signIn(false);
    const text = fs.readFileSync(sessionsFile(), 'utf8');
    const rawOn = cookieOf(on).split('=')[1]!;
    expect(text).not.toContain(rawOn);
    expect(text).not.toContain(cookieOf(off).split('=')[1]!);
    expect(persisted().every((i) => i.remember && /^[0-9a-f]{64}$/.test(i.idHash))).toBe(true);
    expect(persisted().length).toBeGreaterThan(0);
  });

  it('a non-remembered session expires after 8 h idle; a remembered one does not, until 30 days', async () => {
    const off = cookieOf(await signIn(false));
    const on = cookieOf(await signIn(true));
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(Date.now() + 9 * 3600_000);
    expect((await api(s.url, 'GET', '/api/auth/me', undefined, off)).status).toBe(401);
    expect((await api(s.url, 'GET', '/api/auth/me', undefined, on)).status).toBe(200);
    vi.setSystemTime(Date.now() + 20 * 86400_000); // day 20, still active
    expect((await api(s.url, 'GET', '/api/auth/me', undefined, on)).status).toBe(200);
    vi.setSystemTime(Date.now() + 11 * 86400_000); // day 31 after sign-in
    expect((await api(s.url, 'GET', '/api/auth/me', undefined, on)).status).toBe(401);
  });

  it('revocation removes persisted entries: logout, admin set password, deactivation; change-password keeps the current one', async () => {
    const count = () => persisted().length;
    await adm('PUT', '/users/u-nadia/memberships', { memberships: [{ companyId: 'adwia', role: 'QA_MANAGER' }] });
    await setPw('u-karim'); // fresh start for karim
    const k = async () => cookieOf(await api(s.url, 'POST', '/api/auth/login', { username: 'karim.nabil', password: TEMP_PASSWORD, remember: true }));
    const k1 = await k();
    const k2 = await k();
    const base = count();
    expect((await post('/api/auth/change-password', { currentPassword: TEMP_PASSWORD, newPassword: FINAL_PASSWORD }, k1)).status).toBe(200);
    expect(count()).toBe(base - 1); // k2 ended, k1 kept
    expect((await api(s.url, 'GET', '/api/auth/me', undefined, k1)).status).toBe(200);
    expect((await api(s.url, 'GET', '/api/auth/me', undefined, k2)).status).toBe(401);
    expect((await post('/api/auth/logout', undefined, k1)).status).toBe(200);
    expect(count()).toBe(base - 2);
    await post('/api/auth/login', { username: 'karim.nabil', password: FINAL_PASSWORD, remember: true });
    const before = count();
    await setPw('u-karim');
    expect(count()).toBe(before - 1);
    await post('/api/auth/login', { username: 'karim.nabil', password: TEMP_PASSWORD, remember: true });
    const before2 = count();
    await adm('PUT', '/users/u-karim', { name: 'Karim Nabil', title: '', platformAdmin: false, active: false });
    expect(count()).toBe(before2 - 1);
    await adm('PUT', '/users/u-karim', { name: 'Karim Nabil', title: '', platformAdmin: false, active: true });
  });

  it('a remembered session survives a plugin restart (same data dir); a normal one does not', async () => {
    const on = cookieOf(await signIn(true));
    const off = cookieOf(await signIn(false));
    s = await s.restart();
    expect((await api(s.url, 'GET', '/api/auth/me', undefined, on)).json.user.username).toBe('admin');
    expect((await api(s.url, 'GET', '/api/auth/me', undefined, off)).status).toBe(401);
    admin = await adminSession(s.url);
  });
});
