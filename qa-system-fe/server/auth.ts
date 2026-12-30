import crypto from 'node:crypto';
import path from 'node:path';
import fsp from 'node:fs/promises';
import type { IncomingMessage } from 'node:http';
import { z } from 'zod';
import { checkPassword, USERNAME_RE } from '../src/domain/password.ts';
import { roleIn } from '../src/domain/permissions.ts';
import type { AppUser, Role } from '../src/domain/schemas.ts';
import { HttpError, readBody, type Result } from './http.ts';

/**
 * Sign-in, sessions and user administration (AUTH_DESIGN D-16..D-23, QA-30..QA-38).
 * Credentials live only in data/credentials.json (never in platform.json). Hashes never leave this module.
 * Request bodies are never logged.
 */
export const SESSION_COOKIE = 'qa_session';
export const DEMO_USERNAME = 'demo';
export const DEMO_COMPANY = 'nova-labs';
export const IDLE_MS = 8 * 60 * 60 * 1000;
export const REMEMBER_MS = 30 * 24 * 60 * 60 * 1000;
const SEEN_WRITE_MS = 60_000;
export const MAX_FAILED = 5;
export const LOCK_MS = 15 * 60 * 1000;
const MAX_AUTH_BODY = 256 * 1024;
const SCRYPT = { N: 16384, r: 8, p: 1 } as const;

export interface CredentialItem {
  userId: string;
  passwordHash: string;
  salt: string;
  mustChangePassword: boolean;
  passwordChangedAt: string | null;
  failedAttempts: number;
  lockedUntil: string | null;
}
interface CredentialsDoc {
  revision: number;
  updatedAt?: string;
  items: CredentialItem[];
}
interface PlatformFile {
  revision: number;
  updatedAt?: string;
  companies: { id: string }[];
  users: AppUser[];
}
interface Session {
  userId: string;
  last: number;
  mustChange: boolean;
  remember: boolean;
  createdAt: number;
  /** Absolute end (remember me: 30 days); null for a browser-session sign-in, which only has the idle timeout. */
  expiresAt: number | null;
  persistedAt: number;
}
export interface SessionInfo {
  sid: string;
  user: AppUser;
  mustChange: boolean;
  remember: boolean;
}

export interface AuthDeps {
  dataDir: string;
  seedDir: string;
  platformFile: string;
  readJson: <T = any>(file: string) => Promise<T>;
  writeAtomic: (file: string, data: unknown) => Promise<void>;
  exists: (p: string) => Promise<boolean>;
  /** The store's single write queue. Never call lock() from inside a lock() job. */
  lock: <T>(job: () => Promise<T>) => Promise<T>;
  /** D-34 demo mode: the account `demo` is created from `password` on every start and cannot be changed. */
  demo?: { password?: string };
  /** D-34: when set, the bootstrap admin's password is taken from here on every start (never logged). */
  adminPassword?: string;
}

const scrypt = (pw: string, salt: Buffer) =>
  new Promise<Buffer>((resolve, reject) => crypto.scrypt(pw, salt, 64, SCRYPT, (e, key) => (e ? reject(e) : resolve(key))));

export async function hashPassword(password: string): Promise<{ passwordHash: string; salt: string }> {
  const salt = crypto.randomBytes(16);
  return { passwordHash: (await scrypt(password, salt)).toString('hex'), salt: salt.toString('hex') };
}

const DUMMY: Pick<CredentialItem, 'passwordHash' | 'salt'> = { passwordHash: '0'.repeat(128), salt: '0'.repeat(32) };

/** Constant-time comparison. Unknown users are verified against a dummy hash so timing does not reveal them. */
async function verifyPassword(password: string, item: Pick<CredentialItem, 'passwordHash' | 'salt'>): Promise<boolean> {
  const expected = Buffer.from(item.passwordHash, 'hex');
  const actual = await scrypt(password, Buffer.from(item.salt, 'hex'));
  return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
}

export const publicUser = (u: AppUser): AppUser => ({
  id: u.id,
  username: u.username,
  name: u.name,
  title: u.title,
  platformAdmin: u.platformAdmin,
  active: u.active,
  memberships: u.memberships.map((m) => ({ companyId: m.companyId, role: m.role })),
});

const roleSchema = z.enum(['QA_MANAGER', 'QA_OFFICER', 'VIEWER']);
const membershipsSchema = z.array(z.object({ companyId: z.string(), role: roleSchema }));
const loginBody = z.object({ username: z.string().max(200), password: z.string().max(1000), remember: z.boolean().optional() });
const changeBody = z.object({ currentPassword: z.string().max(1000), newPassword: z.string().max(1000) });
const createBody = z.object({
  name: z.string().trim().min(1).max(200),
  title: z.string().max(200).default(''),
  username: z.string().max(100),
  password: z.string().max(1000),
  platformAdmin: z.boolean().default(false),
  memberships: membershipsSchema.default([]),
});
const updateBody = z.object({ name: z.string().trim().min(1).max(200), title: z.string().max(200), platformAdmin: z.boolean(), active: z.boolean() });
const membershipsBody = z.object({ memberships: membershipsSchema });
const passwordBody = z.object({ password: z.string().max(1000) });

function parse<T>(schema: z.ZodType<T, any>, body: unknown): T {
  const r = schema.safeParse(body);
  if (!r.success) {
    throw new HttpError(400, 'VALIDATION_FAILED', 'Validation failed', { issues: r.error.issues.slice(0, 20).map((i) => ({ path: i.path.join('.'), message: i.message })) });
  }
  return r.data;
}

const weak = (password: string, username: string) => {
  const c = checkPassword(password, username);
  if (!c.ok) throw new HttpError(400, 'WEAK_PASSWORD', 'The password does not meet the policy', { failed: c.failed });
};

export const slugUsername = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '.').replace(/^\.+|\.+$/g, '');

export function createAuth(deps: AuthDeps) {
  const { readJson, writeAtomic, exists, lock, platformFile } = deps;
  const credentialsFile = path.join(deps.dataDir, 'credentials.json');
  const sessionsFile = path.join(deps.dataDir, 'sessions.json');
  /** Keyed by sha256(session id): the raw id exists only in the browser cookie. */
  const sessions = new Map<string, Session>();
  const isDemoUser = (u: { username: string }) => !!deps.demo && u.username === DEMO_USERNAME;
  const demoRefused = () => new HttpError(403, 'DEMO_ACCOUNT', 'The demo account cannot be changed');
  const hashSid = (sid: string) => crypto.createHash('sha256').update(sid).digest('hex');

  /** Remembered sessions survive a restart (D-24b); browser-session sign-ins stay in memory only. */
  const persist = () =>
    lock(async () => {
      const items = [...sessions].filter(([, s]) => s.remember).map(([idHash, s]) => ({
        idHash, userId: s.userId, remember: true, createdAt: new Date(s.createdAt).toISOString(), lastSeenAt: new Date(s.persistedAt).toISOString(), expiresAt: new Date(s.expiresAt ?? s.createdAt + REMEMBER_MS).toISOString(),
      }));
      await writeAtomic(sessionsFile, { revision: 0, updatedAt: new Date().toISOString(), items });
    });

  async function loadSessions(): Promise<void> {
    if (!(await exists(sessionsFile))) return;
    const doc = await readJson<{ items: { idHash: string; userId: string; createdAt: string; lastSeenAt: string; expiresAt: string }[] }>(sessionsFile).catch(() => ({ items: [] }));
    const creds = await readCreds();
    const now = Date.now();
    for (const it of doc.items) {
      const expiresAt = Date.parse(it.expiresAt);
      if (!(expiresAt > now)) continue;
      const c = creds.items.find((i) => i.userId === it.userId);
      if (!c) continue;
      sessions.set(it.idHash, { userId: it.userId, last: now, mustChange: c.mustChangePassword, remember: true, createdAt: Date.parse(it.createdAt), expiresAt, persistedAt: Date.parse(it.lastSeenAt) });
    }
    await persist(); // drops expired entries from the file
  }

  /* ------------------------------------------------------------ files */
  const readCreds = async (): Promise<CredentialsDoc> => ((await exists(credentialsFile)) ? readJson<CredentialsDoc>(credentialsFile) : { revision: 0, items: [] });
  const writeCreds = (doc: CredentialsDoc) =>
    writeAtomic(credentialsFile, { ...doc, revision: doc.revision + 1, updatedAt: new Date().toISOString() });
  const readPlatform = async (): Promise<PlatformFile> => {
    const doc = await readJson<PlatformFile>(platformFile);
    doc.users = doc.users.map((u) => ({ ...u, username: u.username ?? '', active: u.active ?? true }));
    return doc;
  };
  const writePlatform = (doc: PlatformFile) =>
    writeAtomic(platformFile, { ...doc, revision: doc.revision + 1, updatedAt: new Date().toISOString() });

  /** Serialized read-modify-write on credentials.json. */
  const updateCreds = <T>(fn: (doc: CredentialsDoc) => T): Promise<T> =>
    lock(async () => {
      const doc = await readCreds();
      const out = fn(doc);
      await writeCreds(doc);
      return out;
    });

  /* ------------------------------------------------------------ migration (first start and every start) */
  async function migrate(): Promise<void> {
    const seedPlatformFile = path.join(deps.seedDir, 'platform.json');
    const seedCredsFile = path.join(deps.seedDir, 'credentials.json');
    const seedPlatform = (await exists(seedPlatformFile)) ? await readJson<PlatformFile>(seedPlatformFile) : null;
    let live: PlatformFile | null = null;
    if (await exists(platformFile)) {
      live = await readJson<PlatformFile>(platformFile);
      let changed = false;
      const taken = new Set(live.users.map((u) => u.username).filter(Boolean));
      for (const u of live.users) {
        const seedUser = seedPlatform?.users.find((s) => s.id === u.id);
        if (!u.username) {
          let name = seedUser?.username ?? slugUsername(u.name);
          if (!USERNAME_RE.test(name)) name = `user.${u.id.replace(/[^a-z0-9]/gi, '').toLowerCase()}`.slice(0, 40);
          let candidate = name;
          for (let i = 2; taken.has(candidate); i++) candidate = `${name.slice(0, 36)}${i}`;
          u.username = candidate;
          taken.add(candidate);
          if (seedUser?.platformAdmin && u.platformAdmin) {
            u.name = seedUser.name;
            u.title = seedUser.title;
          }
          changed = true;
        }
        if (typeof u.active !== 'boolean') {
          u.active = seedUser?.active ?? true;
          changed = true;
        }
      }
      if (changed) await writeAtomic(platformFile, { ...live, revision: live.revision + 1, updatedAt: new Date().toISOString() });
    }
    if (await exists(seedCredsFile)) {
      const seed = await readJson<CredentialsDoc>(seedCredsFile);
      if (!(await exists(credentialsFile))) {
        await fsp.mkdir(deps.dataDir, { recursive: true });
        await fsp.copyFile(seedCredsFile, credentialsFile);
      } else if (live) {
        // Re-seed: an entry from the seed that is missing in the live file (forgotten admin password: delete that entry).
        const doc = await readCreds();
        const missing = seed.items.filter((s) => !doc.items.some((i) => i.userId === s.userId) && live!.users.some((u) => u.id === s.userId));
        if (missing.length > 0) {
          doc.items.push(...missing);
          await writeCreds(doc);
        }
      }
    }
  }

  /** Demo user and env-supplied admin password (D-34); run on every start, after migrate(). */
  async function ensureOperatorAccounts(): Promise<void> {
    if (!(await exists(platformFile))) return;
    const setCred = async (userId: string, password: string) => {
      const cur = (await readCreds()).items.find((i) => i.userId === userId);
      if (cur && !cur.mustChangePassword && (await verifyPassword(password, cur))) return;
      const hashed = await hashPassword(password);
      await updateCreds((doc) => {
        const item: CredentialItem = { userId, ...hashed, mustChangePassword: false, passwordChangedAt: new Date().toISOString(), failedAttempts: 0, lockedUntil: null };
        const i = doc.items.findIndex((x) => x.userId === userId);
        if (i >= 0) doc.items[i] = item;
        else doc.items.push(item);
      });
    };
    if (deps.adminPassword) {
      const admin = (await readPlatform()).users.find((u) => u.username === 'admin' && u.platformAdmin);
      if (admin) await setCred(admin.id, deps.adminPassword);
    }
    if (deps.demo?.password) {
      const id = await lock(async () => {
        const platform = await readPlatform();
        const user = platform.users.find((u) => u.username === DEMO_USERNAME);
        const memberships = platform.companies.some((c) => c.id === DEMO_COMPANY) ? [{ companyId: DEMO_COMPANY, role: 'QA_MANAGER' as Role }] : [];
        const next: AppUser = { id: user?.id ?? 'u-demo', username: DEMO_USERNAME, name: 'Demo User', title: 'QA Manager (demo)', platformAdmin: false, active: true, memberships };
        if (!user) platform.users.push(next);
        else if (JSON.stringify(user) !== JSON.stringify(next)) Object.assign(user, next);
        else return next.id;
        await writePlatform(platform);
        return next.id;
      });
      await setCred(id, deps.demo.password);
    }
  }

  /* ------------------------------------------------------------ sessions */
  function cookieSid(req: IncomingMessage): string | null {
    const raw = req.headers.cookie;
    if (!raw) return null;
    for (const part of raw.split(';')) {
      const i = part.indexOf('=');
      if (i > 0 && part.slice(0, i).trim() === SESSION_COOKIE) return part.slice(i + 1).trim();
    }
    return null;
  }
  const isHttps = (req: IncomingMessage) => (req.socket as { encrypted?: boolean }).encrypted === true || String(req.headers['x-forwarded-proto'] ?? '').split(',')[0]!.trim() === 'https';
  const cookieHeader = (req: IncomingMessage, value: string, maxAge?: number) =>
    `${SESSION_COOKIE}=${value}; HttpOnly; SameSite=Strict; Path=/${maxAge === undefined ? '' : `; Max-Age=${maxAge}`}${isHttps(req) ? '; Secure' : ''}`;

  /** Ends sessions in memory and, for remembered ones, in sessions.json. */
  async function dropSessions(match: (key: string, s: Session) => boolean) {
    let persisted = false;
    for (const [key, s] of sessions) {
      if (!match(key, s)) continue;
      sessions.delete(key);
      persisted ||= s.remember;
    }
    if (persisted) await persist();
  }
  const endSessionsOf = (userId: string, exceptKey?: string) => dropSessions((key, s) => s.userId === userId && key !== exceptKey);

  /** CSRF defence in depth (the cookie is SameSite=Strict): state-changing calls must come from the same origin. */
  function checkOrigin(req: IncomingMessage) {
    const method = (req.method ?? 'GET').toUpperCase();
    if (method === 'GET' || method === 'HEAD') return;
    const origin = req.headers.origin;
    if (!origin) return;
    let host = '';
    try {
      host = new URL(origin).host;
    } catch {
      /* invalid origin */
    }
    const expected = String(req.headers['x-forwarded-host'] ?? req.headers.host ?? '').split(',')[0]!.trim();
    if (host !== expected) throw new HttpError(403, 'FORBIDDEN', 'Cross-origin request refused');
  }

  /** Valid session (idle timeout applied) or 401. Unless `allowPending`, a user who must change the password gets 403. */
  async function requireSession(req: IncomingMessage, allowPending = false): Promise<SessionInfo> {
    const raw = cookieSid(req);
    const sid = raw ? hashSid(raw) : null;
    const s = sid ? sessions.get(sid) : undefined;
    if (!sid || !s) throw new HttpError(401, 'UNAUTHENTICATED', 'Sign in required');
    const now = Date.now();
    // Remember me: absolute 30 days, no idle timeout. Otherwise 8 hours idle.
    if (s.remember ? now > (s.expiresAt ?? 0) : now - s.last > IDLE_MS) {
      await dropSessions((key) => key === sid);
      throw new HttpError(401, 'UNAUTHENTICATED', 'The session expired');
    }
    const user = (await readPlatform()).users.find((u) => u.id === s.userId);
    if (!user || !user.active) {
      await dropSessions((key) => key === sid);
      throw new HttpError(401, 'UNAUTHENTICATED', 'Sign in required');
    }
    s.last = now;
    if (s.remember && now - s.persistedAt > SEEN_WRITE_MS) {
      s.persistedAt = now;
      void persist().catch(() => undefined); // lastSeenAt: at most one write per session per minute
    }
    if (s.mustChange && !allowPending) throw new HttpError(403, 'PASSWORD_CHANGE_REQUIRED', 'You must change your password first');
    return { sid, user, mustChange: s.mustChange, remember: s.remember };
  }

  /* ------------------------------------------------------------ data route access (D-23) */
  function checkDataAccess(user: AppUser, method: string, parts: string[]) {
    const forbid = () => {
      throw new HttpError(403, 'FORBIDDEN', 'You do not have access to this resource');
    };
    if (parts[0] === 'platform') {
      if (method !== 'GET' && !user.platformAdmin) forbid();
      return;
    }
    if (parts[0] === 'companies') {
      if (parts.length === 1) {
        if (!user.platformAdmin) forbid();
        return;
      }
      const role = roleIn(user, parts[1]);
      if (!role) return forbid();
      const what = parts[2];
      if (what === 'import' || what === 'reset') {
        if (role !== 'QA_MANAGER') forbid();
      } else if (method !== 'GET' && role === 'VIEWER') forbid();
    }
  }

  /** PUT /api/data/platform: users are managed through /api/admin only (usernames, activation, no new or removed users). */
  function sanitizePlatformPut(current: PlatformFile, incoming: PlatformFile): PlatformFile {
    const bad = (message: string) => new HttpError(400, 'VALIDATION_FAILED', message);
    const cur = new Map(current.users.map((u) => [u.id, u]));
    if (incoming.users.length !== current.users.length || incoming.users.some((u) => !cur.has(u.id))) {
      throw bad('Users cannot be added or removed here; use the user administration');
    }
    for (const u of incoming.users) {
      const before = cur.get(u.id)!;
      if (u.username !== before.username) throw bad('Usernames cannot be changed here');
      if (isDemoUser(before) && (u.platformAdmin !== before.platformAdmin || JSON.stringify(u.memberships) !== JSON.stringify(before.memberships))) throw demoRefused();
    }
    const users = incoming.users.map((u) => ({ ...u, active: cur.get(u.id)!.active }));
    assertAdminRemains(users);
    return { ...incoming, users };
  }

  const assertAdminRemains = (users: AppUser[]) => {
    if (!users.some((u) => u.active && u.platformAdmin)) throw new HttpError(422, 'LAST_ADMIN', 'At least one active platform administrator is required');
  };

  /* ------------------------------------------------------------ handlers */
  async function login(req: IncomingMessage): Promise<Result> {
    const body = parse(loginBody, await readBody(req, MAX_AUTH_BODY));
    const name = body.username.trim().toLowerCase();
    const platform = (await exists(platformFile)) ? await readPlatform() : null;
    const user = platform?.users.find((u) => u.username.toLowerCase() === name);
    const item = user ? (await readCreds()).items.find((i) => i.userId === user.id) : undefined;
    const now = Date.now();
    if (item?.lockedUntil && Date.parse(item.lockedUntil) > now) {
      throw new HttpError(423, 'ACCOUNT_LOCKED', 'The account is locked', { minutesLeft: Math.ceil((Date.parse(item.lockedUntil) - now) / 60000) });
    }
    const ok = (await verifyPassword(body.password, item ?? DUMMY)) && !!item && !!user;
    if (!ok) {
      if (user && item) {
        const lockedUntil = await updateCreds((doc) => {
          const it = doc.items.find((i) => i.userId === user.id);
          if (!it) return null;
          it.failedAttempts += 1;
          if (it.failedAttempts >= MAX_FAILED) {
            it.failedAttempts = 0;
            it.lockedUntil = new Date(Date.now() + LOCK_MS).toISOString();
          }
          return it.lockedUntil;
        });
        if (lockedUntil && Date.parse(lockedUntil) > Date.now()) {
          throw new HttpError(423, 'ACCOUNT_LOCKED', 'The account is locked', { minutesLeft: Math.ceil((Date.parse(lockedUntil) - Date.now()) / 60000) });
        }
      }
      throw new HttpError(401, 'INVALID_CREDENTIALS', 'Wrong username or password');
    }
    if (!user!.active) throw new HttpError(403, 'ACCOUNT_DISABLED', 'The account is disabled');
    if (item!.failedAttempts > 0 || item!.lockedUntil) {
      await updateCreds((doc) => {
        const it = doc.items.find((i) => i.userId === user!.id);
        if (it) {
          it.failedAttempts = 0;
          it.lockedUntil = null;
        }
      });
    }
    const old = cookieSid(req);
    if (old) await dropSessions((key) => key === hashSid(old));
    const sid = crypto.randomBytes(32).toString('hex');
    const remember = body.remember === true;
    const t = Date.now();
    sessions.set(hashSid(sid), { userId: user!.id, last: t, mustChange: item!.mustChangePassword, remember, createdAt: t, expiresAt: remember ? t + REMEMBER_MS : null, persistedAt: t });
    if (remember) await persist();
    return { status: 200, body: { user: publicUser(user!), mustChangePassword: item!.mustChangePassword, remember }, headers: { 'Set-Cookie': cookieHeader(req, sid, remember ? REMEMBER_MS / 1000 : undefined) } };
  }

  async function changePassword(req: IncomingMessage, sess: SessionInfo): Promise<Result> {
    const body = parse(changeBody, await readBody(req, MAX_AUTH_BODY));
    if (isDemoUser(sess.user)) throw demoRefused();
    const item = (await readCreds()).items.find((i) => i.userId === sess.user.id);
    if (!item || !(await verifyPassword(body.currentPassword, item))) throw new HttpError(400, 'WRONG_PASSWORD', 'The current password is wrong');
    weak(body.newPassword, sess.user.username);
    if (body.newPassword === body.currentPassword) throw new HttpError(400, 'SAME_PASSWORD', 'The new password must differ from the current one');
    const hashed = await hashPassword(body.newPassword);
    await updateCreds((doc) => {
      const it = doc.items.find((i) => i.userId === sess.user.id);
      if (!it) throw new HttpError(401, 'UNAUTHENTICATED', 'Sign in required');
      Object.assign(it, hashed, { mustChangePassword: false, passwordChangedAt: new Date().toISOString(), failedAttempts: 0, lockedUntil: null });
    });
    const s = sessions.get(sess.sid);
    if (s) s.mustChange = false;
    await endSessionsOf(sess.user.id, sess.sid);
    return { status: 200, body: { ok: true } };
  }

  const isManagerOf = (u: AppUser) => u.memberships.filter((m) => m.role === 'QA_MANAGER').map((m) => m.companyId);

  async function listUsers(sess: SessionInfo): Promise<Result> {
    const caller = sess.user;
    const managed = isManagerOf(caller);
    if (!caller.platformAdmin && managed.length === 0) throw new HttpError(403, 'FORBIDDEN', 'Not allowed');
    const platform = await readPlatform();
    const creds = await readCreds();
    const scope = caller.platformAdmin ? platform.users : platform.users.filter((u) => u.memberships.some((m) => managed.includes(m.companyId)));
    return { status: 200, body: scope.map((u) => adminView(u, creds.items.find((i) => i.userId === u.id))) };
  }

  /** Active users for "Add member" pickers: id, name and username only. */
  async function directory(sess: SessionInfo): Promise<Result> {
    if (!sess.user.platformAdmin && isManagerOf(sess.user).length === 0) throw new HttpError(403, 'FORBIDDEN', 'Not allowed');
    const users = (await readPlatform()).users.filter((u) => u.active).map((u) => ({ id: u.id, name: u.name, username: u.username }));
    return { status: 200, body: users };
  }

  const adminView = (u: AppUser, c: CredentialItem | undefined) => ({
    ...publicUser(u),
    hasPassword: !!c,
    mustChangePassword: c?.mustChangePassword ?? false,
    lockedUntil: c?.lockedUntil && Date.parse(c.lockedUntil) > Date.now() ? c.lockedUntil : null,
    passwordChangedAt: c?.passwordChangedAt ?? null,
  });

  function validMemberships(platform: PlatformFile, memberships: { companyId: string; role: Role }[]) {
    const seen = new Set<string>();
    for (const m of memberships) {
      if (!platform.companies.some((c) => c.id === m.companyId)) throw new HttpError(400, 'VALIDATION_FAILED', `Unknown company ${m.companyId}`);
      if (seen.has(m.companyId)) throw new HttpError(400, 'VALIDATION_FAILED', 'Duplicate company in memberships');
      seen.add(m.companyId);
    }
  }

  async function createUser(req: IncomingMessage): Promise<Result> {
    const body = parse(createBody, await readBody(req, MAX_AUTH_BODY));
    const username = body.username.trim().toLowerCase();
    if (!USERNAME_RE.test(username)) throw new HttpError(400, 'VALIDATION_FAILED', 'Invalid username', { issues: [{ path: 'username', message: 'a-z, 0-9, dot, dash, underscore; 3 to 40 characters' }] });
    weak(body.password, username);
    const hashed = await hashPassword(body.password);
    const created = await lock(async () => {
      const platform = await readPlatform();
      if (platform.users.some((u) => u.username.toLowerCase() === username)) throw new HttpError(409, 'USERNAME_TAKEN', 'This username is already used');
      validMemberships(platform, body.memberships);
      const base = `u-${username.replace(/[^a-z0-9]/g, '-')}`;
      let id = base;
      while (platform.users.some((u) => u.id === id)) id = `${base}-${crypto.randomBytes(2).toString('hex')}`;
      const user: AppUser = { id, username, name: body.name, title: body.title, platformAdmin: body.platformAdmin, active: true, memberships: body.memberships };
      const creds = await readCreds();
      const now = new Date().toISOString();
      const item: CredentialItem = { userId: id, ...hashed, mustChangePassword: true, passwordChangedAt: now, failedAttempts: 0, lockedUntil: null };
      creds.items.push(item);
      await writeCreds(creds);
      platform.users.push(user);
      await writePlatform(platform);
      return adminView(user, item);
    });
    return { status: 201, body: created };
  }

  /** Mutate one user in platform.json under the lock. */
  async function editUser<T>(id: string, fn: (user: AppUser, platform: PlatformFile) => T): Promise<T> {
    return lock(async () => {
      const platform = await readPlatform();
      const user = platform.users.find((u) => u.id === id);
      if (!user) throw new HttpError(404, 'NOT_FOUND', 'User not found');
      const out = fn(user, platform);
      await writePlatform(platform);
      return out;
    });
  }

  async function updateUser(req: IncomingMessage, id: string): Promise<Result> {
    const body = parse(updateBody, await readBody(req, MAX_AUTH_BODY));
    const view = await editUser(id, (user, platform) => {
      if (isDemoUser(user)) throw demoRefused();
      Object.assign(user, body);
      assertAdminRemains(platform.users);
      return user;
    });
    if (!body.active) await endSessionsOf(id);
    const item = (await readCreds()).items.find((i) => i.userId === id);
    return { status: 200, body: adminView(view, item) };
  }

  async function updateMemberships(req: IncomingMessage, id: string, sess: SessionInfo): Promise<Result> {
    const { memberships } = parse(membershipsBody, await readBody(req, MAX_AUTH_BODY));
    const caller = sess.user;
    const managed = isManagerOf(caller);
    if (!caller.platformAdmin && managed.length === 0) throw new HttpError(403, 'FORBIDDEN', 'Not allowed');
    const user = await editUser(id, (target, platform) => {
      if (isDemoUser(target)) throw demoRefused();
      validMemberships(platform, memberships);
      let next = memberships;
      if (!caller.platformAdmin) {
        // Entries of companies the caller does not manage are kept as they are; a submitted entry for one may only repeat the existing one.
        const keptOther = target.memberships.filter((m) => !managed.includes(m.companyId));
        for (const m of memberships.filter((x) => !managed.includes(x.companyId))) {
          if (!keptOther.some((k) => k.companyId === m.companyId && k.role === m.role)) throw new HttpError(403, 'FORBIDDEN', 'You can only change memberships of your own company');
        }
        next = [...keptOther, ...memberships.filter((m) => managed.includes(m.companyId))];
        for (const companyId of managed) {
          const was = target.memberships.find((m) => m.companyId === companyId)?.role === 'QA_MANAGER';
          const will = next.find((m) => m.companyId === companyId)?.role === 'QA_MANAGER';
          if (was && !will) {
            const other = platform.users.some((u) => u.id !== target.id && u.active && u.memberships.some((m) => m.companyId === companyId && m.role === 'QA_MANAGER'));
            if (!other) throw new HttpError(422, 'LAST_MANAGER', 'A company needs at least one QA manager');
          }
        }
      }
      target.memberships = next;
      return target;
    });
    const item = (await readCreds()).items.find((i) => i.userId === id);
    return { status: 200, body: adminView(user, item) };
  }

  async function setPassword(req: IncomingMessage, id: string): Promise<Result> {
    const { password } = parse(passwordBody, await readBody(req, MAX_AUTH_BODY));
    const platform = await readPlatform();
    const user = platform.users.find((u) => u.id === id);
    if (!user) throw new HttpError(404, 'NOT_FOUND', 'User not found');
    if (isDemoUser(user)) throw demoRefused();
    weak(password, user.username);
    const hashed = await hashPassword(password);
    await updateCreds((doc) => {
      const now = new Date().toISOString();
      const it = doc.items.find((i) => i.userId === id);
      if (it) Object.assign(it, hashed, { mustChangePassword: true, passwordChangedAt: now, failedAttempts: 0, lockedUntil: null });
      else doc.items.push({ userId: id, ...hashed, mustChangePassword: true, passwordChangedAt: now, failedAttempts: 0, lockedUntil: null });
    });
    await endSessionsOf(id);
    return { status: 200, body: { ok: true } };
  }

  async function unlock(id: string): Promise<Result> {
    if (!(await readPlatform()).users.some((u) => u.id === id)) throw new HttpError(404, 'NOT_FOUND', 'User not found');
    await updateCreds((doc) => {
      const it = doc.items.find((i) => i.userId === id);
      if (it) {
        it.failedAttempts = 0;
        it.lockedUntil = null;
      }
    });
    return { status: 200, body: { ok: true } };
  }

  /** Routes under /api/auth and /api/admin. `parts` are the segments after /api. */
  async function route(method: string, parts: string[], req: IncomingMessage): Promise<Result> {
    checkOrigin(req);
    const [area, a, b, c] = parts;
    if (area === 'auth' && parts.length === 2) {
      if (a === 'login' && method === 'POST') return login(req);
      if (a === 'logout' && method === 'POST') {
        const sid = cookieSid(req);
        if (sid) await dropSessions((key) => key === hashSid(sid));
        return { status: 200, body: { ok: true }, headers: { 'Set-Cookie': cookieHeader(req, '', 0) } };
      }
      if (a === 'me' && method === 'GET') {
        const sess = await requireSession(req, true);
        return { status: 200, body: { user: publicUser(sess.user), mustChangePassword: sess.mustChange, remember: sess.remember } };
      }
      if (a === 'change-password' && method === 'POST') return changePassword(req, await requireSession(req, true));
    }
    if (area === 'admin' && a === 'users') {
      const sess = await requireSession(req);
      const admin = () => {
        if (!sess.user.platformAdmin) throw new HttpError(403, 'FORBIDDEN', 'Platform administrator only');
      };
      if (parts.length === 2) {
        if (method === 'GET') return listUsers(sess);
        if (method === 'POST') return admin(), createUser(req);
      }
      if (parts.length === 3 && b === 'directory' && method === 'GET') return directory(sess);
      if (parts.length === 3 && b && method === 'PUT') return admin(), updateUser(req, b);
      if (parts.length === 4 && b && c === 'memberships' && method === 'PUT') return updateMemberships(req, b, sess);
      if (parts.length === 4 && b && c === 'password' && method === 'POST') return admin(), setPassword(req, b);
      if (parts.length === 4 && b && c === 'unlock' && method === 'POST') return admin(), unlock(b);
    }
    throw new HttpError(404, 'NOT_FOUND', 'Unknown API route');
  }

  return { migrate, ensureOperatorAccounts, loadSessions, demoInfo: () => (!deps.demo ? { demo: false } : deps.demo.password ? { demo: true, username: DEMO_USERNAME, password: deps.demo.password } : { demo: true }), route, requireSession, checkOrigin, checkDataAccess, sanitizePlatformPut, assertAdminRemains };
}

export type Auth = ReturnType<typeof createAuth>;
