import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { api, call, login, patchSeedCredentials, startStore, ADMIN_PASSWORD, type TestServer } from './helpers';

const dirs: string[] = [];
const servers: TestServer[] = [];
afterEach(async () => {
  for (const s of servers.splice(0)) await s.close();
  for (const d of dirs.splice(0)) fs.rmSync(d, { recursive: true, force: true });
});

function oldDataDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'qa-mig-'));
  dirs.push(dir);
  fs.cpSync(path.resolve('data/seed'), path.join(dir, 'seed'), { recursive: true });
  patchSeedCredentials(path.join(dir, 'seed'));
  // The previous format: no username, no active, the admin was "Sara Platform"
  const seed = JSON.parse(fs.readFileSync(path.join(dir, 'seed', 'platform.json'), 'utf8'));
  const old = {
    ...seed,
    revision: 7,
    users: [
      ...seed.users.map((u: any) => ({ id: u.id, name: u.id === 'u-sara' ? 'Sara Platform' : u.name, title: u.title, platformAdmin: u.platformAdmin, memberships: u.memberships })),
      { id: 'u-extra', name: 'Extra Person', title: 'QA', platformAdmin: false, memberships: [] },
    ],
  };
  fs.writeFileSync(path.join(dir, 'platform.json'), JSON.stringify(old, null, 2));
  return dir;
}

describe('migration of an old data folder (D-19, D-20)', () => {
  it('adds username and active from the seed by id, derives one for unknown users, creates credentials.json', async () => {
    const dir = oldDataDir();
    const s = await startStore(dir);
    servers.push(s);
    const cookie = await login(s.url, 'admin', ADMIN_PASSWORD);
    const platform = (await call(s.url, 'GET', '/platform', undefined, cookie)).json;
    expect(platform.revision).toBe(8);
    const by = (id: string) => platform.users.find((u: { id: string }) => u.id === id);
    expect(by('u-sara')).toMatchObject({ username: 'admin', name: 'System Administrator', active: true });
    expect(by('u-nadia')).toMatchObject({ username: 'nadia.farouk', active: true });
    expect(by('u-karim').username).toBe('karim.nabil');
    expect(by('u-extra')).toMatchObject({ username: 'extra.person', active: true });
    const creds = JSON.parse(fs.readFileSync(path.join(dir, 'credentials.json'), 'utf8'));
    expect(creds.items.map((i: { userId: string }) => i.userId)).toEqual(['u-sara']);
    expect(fs.readFileSync(path.join(dir, 'platform.json'), 'utf8')).not.toMatch(/passwordHash/);
    // nobody but the admin has a password yet
    expect((await api(s.url, 'POST', '/api/auth/login', { username: 'nadia.farouk', password: ADMIN_PASSWORD })).json.code).toBe('INVALID_CREDENTIALS');
  });

  it('is idempotent: a second start does not change the platform file again', async () => {
    const dir = oldDataDir();
    let s = await startStore(dir);
    servers.push(s);
    await call(s.url, 'GET', '/platform', undefined, await login(s.url, 'admin', ADMIN_PASSWORD));
    s = await s.restart();
    servers.push(s);
    const p = (await call(s.url, 'GET', '/platform', undefined, await login(s.url, 'admin', ADMIN_PASSWORD))).json;
    expect(p.revision).toBe(8);
  });

  it('forgotten admin password: removing the admin entry from credentials.json and restarting re-seeds it', async () => {
    const dir = oldDataDir();
    let s = await startStore(dir);
    servers.push(s);
    const cookie = await login(s.url, 'admin', ADMIN_PASSWORD);
    await api(s.url, 'POST', '/api/auth/change-password', { currentPassword: ADMIN_PASSWORD, newPassword: 'Changed@Pass12' }, cookie);
    await expect(login(s.url, 'admin', ADMIN_PASSWORD)).rejects.toThrow();
    const file = path.join(dir, 'credentials.json');
    const doc = JSON.parse(fs.readFileSync(file, 'utf8'));
    doc.items = doc.items.filter((i: { userId: string }) => i.userId !== 'u-sara');
    fs.writeFileSync(file, JSON.stringify(doc));
    s = await s.restart();
    servers.push(s);
    expect(await login(s.url, 'admin', ADMIN_PASSWORD)).toMatch(/^qa_session=/);
  });
});
