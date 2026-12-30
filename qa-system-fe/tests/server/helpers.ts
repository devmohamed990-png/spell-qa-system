import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import crypto from 'node:crypto';
import { createStore } from '../../server/json-file-store';

export interface TestServer { url: string; dir: string; close: () => Promise<void>; restart: () => Promise<TestServer> }

/** Throwaway password of the test `admin`: the seed hash of the real bootstrap password is replaced in every temp seed copy. */
export const ADMIN_PASSWORD = 'Test-Only-Pass-1!';
export const TEMP_PASSWORD = 'Temp@Pass1234';
export const FINAL_PASSWORD = 'Final@Pass5678';

/** A throwaway Ed25519 pair made at test time. The private half never leaves this process (D-27, D-31). */
const kit = crypto.generateKeyPairSync('ed25519');
export const TEST_PUBLIC_KEY = (kit.publicKey.export({ format: 'jwk' }) as { x: string }).x.replace(/-/g, '+').replace(/_/g, '/') + '=';
export const TEST_INSTALLATION = 'QA-ABCD-EFGH-JKLM-NPQR';

/** Issues a key like the vendor tool does (test pair only). */
export function issueKey(payload: { d: string; n?: string; i?: string; e?: string | null }, opts: { sigLength?: number } = {}): string {
  return issueRaw({ n: 'Test Licensee', i: '2026-01-01', e: null, ...payload }, opts);
}

/** Signs exactly this payload (for malformed-payload tests). */
export function issueRaw(payload: unknown, opts: { sigLength?: number } = {}): string {
  const body = Buffer.from(JSON.stringify(payload));
  let sig = crypto.sign(null, body, kit.privateKey);
  if (opts.sigLength) sig = sig.subarray(0, opts.sigLength);
  return `${body.toString('base64url')}.${sig.toString('base64url')}`;
}

export interface StartOptions extends Partial<Pick<import('../../server/json-file-store').StoreOptions, 'seedDir' | 'seedCompanies' | 'demo' | 'demoPassword' | 'adminPassword' | 'installationId' | 'licenseKey'>> { /** default true: the temp installation is pre-activated with a key signed by the test pair */ licensed?: boolean }

/** Replaces the admin credential of a (temp) seed folder with the hash of ADMIN_PASSWORD. */
export function patchSeedCredentials(seedDir: string): void {
  const file = path.join(seedDir, 'credentials.json');
  const doc = JSON.parse(fs.readFileSync(file, 'utf8'));
  const salt = crypto.randomBytes(16);
  doc.items[0].salt = salt.toString('hex');
  doc.items[0].passwordHash = crypto.scryptSync(ADMIN_PASSWORD, salt, 64, { N: 16384, r: 8, p: 1 }).toString('hex');
  fs.writeFileSync(file, JSON.stringify(doc, null, 2));
}

/** A temp copy of data/seed that the test admin can sign in with. */
export function makeSeedDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'qa-seed-'));
  fs.cpSync(path.resolve('data/seed'), dir, { recursive: true });
  patchSeedCredentials(dir);
  return dir;
}

export async function startStore(dir?: string, opts: StartOptions = {}): Promise<TestServer> {
  const dataDir = dir ?? fs.mkdtempSync(path.join(os.tmpdir(), 'qa-store-'));
  if (!dir && !opts.seedDir) {
    fs.cpSync(path.resolve('data/seed'), path.join(dataDir, 'seed'), { recursive: true });
    patchSeedCredentials(path.join(dataDir, 'seed'));
  }
  const licenseFile = path.join(dataDir, 'license.json');
  if (opts.licensed !== false && !fs.existsSync(licenseFile)) {
    fs.writeFileSync(licenseFile, JSON.stringify({ installationId: TEST_INSTALLATION, key: issueKey({ d: TEST_INSTALLATION }), activatedAt: '2026-01-01T00:00:00.000Z', activatedBy: 'test' }));
  }
  const { licensed: _licensed, ...storeOpts } = opts;
  const store = createStore({ dataDir, licensePublicKey: TEST_PUBLIC_KEY, ...storeOpts });
  const server = http.createServer((req, res) => store.handle(req, res, () => { res.statusCode = 404; res.end(); }));
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const close = () => new Promise<void>((r) => server.close(() => r()));
  return { url, dir: dataDir, close, restart: async () => { await close(); return startStore(dataDir, opts); } };
}

export interface ApiResult { status: number; type: string; json: any; setCookie: string | null }

/** Any path (including /api/auth and /api/admin). `cookie` is the value returned by `login`. */
export async function api(base: string, method: string, fullPath: string, body?: unknown, cookie?: string, extraHeaders?: Record<string, string>): Promise<ApiResult> {
  const headers: Record<string, string> = { ...extraHeaders };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (cookie) headers.Cookie = cookie;
  const res = await fetch(`${base}${fullPath}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await res.text();
  return { status: res.status, type: res.headers.get('content-type') ?? '', json: text ? JSON.parse(text) : undefined, setCookie: res.headers.get('set-cookie') };
}

/** /api/data call; sessions are required (D-23), so pass the cookie of a signed-in user. */
export const call = (base: string, method: string, p: string, body?: unknown, cookie?: string) => api(base, method, `/api/data${p}`, body, cookie);

/** Signs in and returns the `qa_session=...` cookie. Throws when the sign-in fails. */
export async function login(base: string, username: string, password: string): Promise<string> {
  const r = await api(base, 'POST', '/api/auth/login', { username, password });
  if (r.status !== 200 || !r.setCookie) throw new Error(`login failed: ${r.status} ${JSON.stringify(r.json)}`);
  return r.setCookie.split(';')[0]!;
}

export const adminSession = (base: string) => login(base, 'admin', ADMIN_PASSWORD);

/** Demo users have no password in the seed: the admin sets one, the user signs in and sets their own. Returns a ready session. */
export async function userSession(base: string, userId: string, username: string): Promise<string> {
  const admin = await adminSession(base);
  const set = await api(base, 'POST', `/api/admin/users/${userId}/password`, { password: TEMP_PASSWORD }, admin);
  if (set.status !== 200) throw new Error(`set password failed: ${JSON.stringify(set.json)}`);
  const cookie = await login(base, username, TEMP_PASSWORD);
  const ch = await api(base, 'POST', '/api/auth/change-password', { currentPassword: TEMP_PASSWORD, newPassword: FINAL_PASSWORD }, cookie);
  if (ch.status !== 200) throw new Error(`change password failed: ${JSON.stringify(ch.json)}`);
  return cookie;
}
