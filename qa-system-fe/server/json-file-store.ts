import fsp from 'node:fs/promises';
import path from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';
import type { ZodType } from 'zod';
import { USERNAME_RE } from '../src/domain/password.ts';
import { createAuth } from './auth.ts';
import { createLicense } from './license.ts';
import { HttpError, readBody, send, sendError, type Result } from './http.ts';
import type { AppUser } from '../src/domain/schemas.ts';
import {
  bundleSchema,
  COLLECTIONS,
  COMPANY_ID_RE,
  collectionSchemas,
  companySummarySchema,
  createCompanyBodySchema,
  platformDocSchema,
  type CollectionName,
  type Company,
} from '../src/domain/schemas.ts';

/**
 * JSON file store (TECHNICAL §3). Runs inside the React project's dev and preview servers.
 * File I/O and structural validation only; business rules stay in src/domain.
 */
export interface StoreOptions {
  dataDir: string;
  /** Defaults to <dataDir>/seed */
  seedDir?: string;
  /** Tests only: raw 32-byte Ed25519 public key (base64) used instead of the compiled-in Spell key. Production never passes it. */
  licensePublicKey?: string;
  /** D-33: only these seed companies are copied on first start (QA_SEED_COMPANIES). Defaults to nova-labs in demo mode. */
  seedCompanies?: string[];
  /** D-34: hosted demo mode (QA_DEMO=1) with the public demo password (QA_DEMO_PASSWORD). */
  demo?: boolean;
  demoPassword?: string;
  /** D-34: password of the bootstrap admin (QA_ADMIN_PASSWORD). */
  adminPassword?: string;
  /** D-35: fixed installation ID (QA_INSTALLATION_ID) and license key (QA_LICENSE_KEY) for hosts without a persistent disk. */
  installationId?: string;
  licenseKey?: string;
}

const FILES: Record<CollectionName, string> = {
  company: 'company.json',
  consignments: 'consignments.json',
  suppliers: 'suppliers.json',
  evaluations: 'evaluations.json',
  'repeat-groups': 'repeat-groups.json',
};
const MAX_BODY = 40 * 1024 * 1024;

export interface Store {
  handle: (req: IncomingMessage, res: ServerResponse, next: (err?: unknown) => void) => void;
  ensureSeeds: () => Promise<void>;
  dataDir: string;
}

/** D-33: keep only the listed companies, their memberships, and users that still belong somewhere (or are platform admins). */
function filterPlatform(doc: { companies: { id: string }[]; users: AppUser[] }, only: string[]) {
  const users = doc.users
    .map((u) => ({ ...u, memberships: u.memberships.filter((m) => only.includes(m.companyId)) }))
    .filter((u) => u.platformAdmin || u.memberships.length > 0);
  return { ...doc, companies: doc.companies.filter((c) => only.includes(c.id)), users };
}

export function createStore(opts: StoreOptions): Store {
  const dataDir = path.resolve(opts.dataDir);
  const seedDir = path.resolve(opts.seedDir ?? path.join(dataDir, 'seed'));
  const companiesDir = path.join(dataDir, 'companies');
  const platformFile = path.join(dataDir, 'platform.json');
  const queues = new Map<string, Promise<unknown>>();

  /** One in-process queue serializes all writes (a single global lock keeps multi-file operations consistent). */
  function enqueue<T>(key: string, job: () => Promise<T>): Promise<T> {
    const prev = queues.get(key) ?? Promise.resolve();
    const run = prev.then(job, job);
    queues.set(key, run.catch(() => undefined));
    return run;
  }
  const lock = <T>(job: () => Promise<T>) => enqueue('store', job);

  const exists = (p: string) => fsp.access(p).then(() => true, () => false);
  const readBodyData = (req: IncomingMessage) => readBody(req, MAX_BODY);

  async function readJson<T = any>(file: string): Promise<T> {
    try {
      return JSON.parse(await fsp.readFile(file, 'utf8')) as T;
    } catch (e: any) {
      if (e?.code === 'ENOENT') throw new HttpError(404, 'NOT_FOUND', 'File not found');
      throw new HttpError(500, 'CORRUPT_FILE', `Cannot read ${path.basename(file)}: ${e?.message}`);
    }
  }

  async function writeAtomic(file: string, data: unknown) {
    await fsp.mkdir(path.dirname(file), { recursive: true });
    const tmp = `${file}.${process.pid}.tmp`;
    await fsp.writeFile(tmp, JSON.stringify(data, null, 2) + '\n', 'utf8');
    await fsp.rename(tmp, file);
  }

  function companyPath(companyId: string, collection?: CollectionName): string {
    if (!COMPANY_ID_RE.test(companyId)) throw new HttpError(400, 'VALIDATION_FAILED', 'Invalid company id');
    const dir = path.join(companiesDir, companyId);
    if (path.dirname(dir) !== companiesDir) throw new HttpError(400, 'VALIDATION_FAILED', 'Invalid company id');
    return collection ? path.join(dir, FILES[collection]) : dir;
  }

  function validate<T>(schema: ZodType<T>, body: unknown): T {
    const r = schema.safeParse(body);
    if (!r.success) {
      throw new HttpError(400, 'VALIDATION_FAILED', 'Validation failed', {
        issues: r.error.issues.slice(0, 20).map((i) => ({ path: i.path.join('.'), message: i.message })),
      });
    }
    return r.data;
  }

  const license = createLicense({ dataDir, publicKeyB64: opts.licensePublicKey, installationId: opts.installationId, licenseKey: opts.licenseKey, readJson, writeAtomic, exists, lock });
  const auth = createAuth({ dataDir, seedDir, platformFile, readJson, writeAtomic, exists, lock, demo: opts.demo ? { password: opts.demoPassword } : undefined, adminPassword: opts.adminPassword });
  const onlyCompanies = opts.seedCompanies?.length ? opts.seedCompanies : opts.demo ? ['nova-labs'] : null;

  /** Copies seed files to live data where missing (first start), then migrates users and credentials. */
  async function ensureSeeds() {
    await license.init();
    if (!(await exists(seedDir))) return;
    await fsp.mkdir(companiesDir, { recursive: true });
    if (!(await exists(platformFile)) && (await exists(path.join(seedDir, 'platform.json')))) {
      if (!onlyCompanies) await fsp.copyFile(path.join(seedDir, 'platform.json'), platformFile);
      else await writeAtomic(platformFile, filterPlatform(await readJson(path.join(seedDir, 'platform.json')), onlyCompanies));
    }
    for (const entry of await fsp.readdir(seedDir, { withFileTypes: true })) {
      if (!entry.isDirectory() || !COMPANY_ID_RE.test(entry.name)) continue;
      if (onlyCompanies && !onlyCompanies.includes(entry.name)) continue;
      const target = path.join(companiesDir, entry.name);
      if (!(await exists(target))) await fsp.cp(path.join(seedDir, entry.name), target, { recursive: true });
    }
    await auth.migrate();
    await auth.ensureOperatorAccounts();
    await auth.loadSessions();
  }

  const hasSeed = (companyId: string) => exists(path.join(seedDir, companyId, FILES.company));

  async function getDoc(file: string) {
    return readJson(file);
  }

  async function putDoc(file: string, schema: ZodType<any>, body: any, transform?: (parsed: any, current: any) => any) {
    let parsed = validate(schema, body);
    const current = (await exists(file)) ? await readJson(file) : null;
    const currentRev = current?.revision ?? 0;
    if (parsed.revision !== currentRev) {
      throw new HttpError(409, 'STALE_REVISION', 'The file was changed by someone else', { currentRevision: currentRev });
    }
    if (transform) parsed = transform(parsed, current);
    const next = { ...parsed, revision: currentRev + 1, updatedAt: new Date().toISOString() };
    await writeAtomic(file, next);
    return next;
  }

  async function syncSummary(company: Company) {
    if (!(await exists(platformFile))) return;
    const platform = await readJson(platformFile);
    const i = platform.companies.findIndex((c: { id: string }) => c.id === company.id);
    const summary = {
      id: company.id,
      name: company.name,
      shortName: company.shortName,
      primaryColor: company.primaryColor,
      logoDataUrl: company.logoDataUrl,
      active: company.active,
      hasSeed: i >= 0 ? platform.companies[i].hasSeed : undefined,
    };
    if (i >= 0) platform.companies[i] = summary;
    else platform.companies.push(summary);
    platform.revision += 1;
    platform.updatedAt = new Date().toISOString();
    await writeAtomic(platformFile, platform);
  }

  async function createCompany(body: unknown) {
    const parsed = validate(createCompanyBodySchema, body);
    const dir = companyPath(parsed.company.id);
    if (await exists(dir)) throw new HttpError(409, 'COMPANY_EXISTS', 'A company with this id already exists');
    const now = new Date().toISOString();
    const empty = { revision: 1, updatedAt: now, items: [] };
    await writeAtomic(path.join(dir, FILES.company), { revision: 1, updatedAt: now, company: parsed.company });
    for (const c of ['consignments', 'suppliers', 'evaluations', 'repeat-groups'] as const) await writeAtomic(path.join(dir, FILES[c]), empty);
    const platform = (await exists(platformFile)) ? await readJson(platformFile) : { revision: 0, companies: [], users: [] };
    const co = parsed.company;
    platform.companies.push(validate(companySummarySchema, { id: co.id, name: co.name, shortName: co.shortName, primaryColor: co.primaryColor, logoDataUrl: co.logoDataUrl, active: co.active, hasSeed: false }));
    for (const u of parsed.newUsers ?? []) {
      if (platform.users.some((x: { id: string }) => x.id === u.id)) continue;
      const username = u.username.trim().toLowerCase();
      if (!USERNAME_RE.test(username)) throw new HttpError(400, 'VALIDATION_FAILED', 'Invalid username for a new user', { issues: [{ path: 'newUsers.username', message: username }] });
      if (platform.users.some((x: AppUser) => x.username.toLowerCase() === username)) throw new HttpError(409, 'USERNAME_TAKEN', 'This username is already used');
      // New users have no password until the administrator sets one (Platform > Users).
      platform.users.push({ ...u, username, active: true });
    }
    for (const m of parsed.memberships ?? []) {
      const u = platform.users.find((x: { id: string }) => x.id === m.userId);
      if (u) {
        u.memberships = (u.memberships as { companyId: string }[]).filter((x) => x.companyId !== co.id);
        u.memberships.push({ companyId: co.id, role: m.role });
      }
    }
    platform.revision += 1;
    platform.updatedAt = now;
    await writeAtomic(platformFile, validate(platformDocSchema, platform));
    return { company: co };
  }

  async function exportBundle(companyId: string) {
    const dir = companyPath(companyId);
    if (!(await exists(dir))) throw new HttpError(404, 'NOT_FOUND', 'Company not found');
    return {
      format: 'spell-qa-company-bundle',
      version: 1,
      exportedAt: new Date().toISOString(),
      company: await readJson(companyPath(companyId, 'company')),
      consignments: await readJson(companyPath(companyId, 'consignments')),
      suppliers: await readJson(companyPath(companyId, 'suppliers')),
      evaluations: await readJson(companyPath(companyId, 'evaluations')),
      repeatGroups: await readJson(companyPath(companyId, 'repeat-groups')),
    };
  }

  /** QA-19: validate the whole bundle, then replace all files (two-phase: write tmp files, then rename). */
  async function importBundle(companyId: string, body: unknown) {
    const bundle = validate(bundleSchema, body);
    if (bundle.company.company.id !== companyId) throw new HttpError(400, 'VALIDATION_FAILED', 'The bundle belongs to another company');
    const dir = companyPath(companyId);
    if (!(await exists(dir))) throw new HttpError(404, 'NOT_FOUND', 'Company not found');
    const now = new Date().toISOString();
    const pairs: [CollectionName, any][] = [
      ['company', bundle.company],
      ['consignments', bundle.consignments],
      ['suppliers', bundle.suppliers],
      ['evaluations', bundle.evaluations],
      ['repeat-groups', bundle.repeatGroups],
    ];
    const staged: [string, string][] = [];
    for (const [name, doc] of pairs) {
      const file = companyPath(companyId, name);
      const cur = (await exists(file)) ? (await readJson(file)).revision : 0;
      const tmp = `${file}.${process.pid}.import.tmp`;
      await fsp.writeFile(tmp, JSON.stringify({ ...doc, revision: cur + 1, updatedAt: now }, null, 2) + '\n', 'utf8');
      staged.push([tmp, file]);
    }
    for (const [tmp, file] of staged) await fsp.rename(tmp, file);
    await syncSummary(bundle.company.company);
    return { ok: true };
  }

  async function resetCompany(companyId: string) {
    if (!(await hasSeed(companyId))) throw new HttpError(404, 'NOT_FOUND', 'This company has no seed');
    const dir = companyPath(companyId);
    const src = path.join(seedDir, companyId);
    const revs: Record<string, number> = {};
    for (const name of COLLECTIONS) {
      const f = companyPath(companyId, name);
      revs[name] = (await exists(f)) ? (await readJson(f)).revision : 0;
    }
    await fsp.mkdir(dir, { recursive: true });
    for (const name of COLLECTIONS) {
      const doc = await readJson(path.join(src, FILES[name]));
      await writeAtomic(companyPath(companyId, name), { ...doc, revision: (revs[name] ?? 0) + 1, updatedAt: new Date().toISOString() });
    }
    const company = (await readJson(companyPath(companyId, 'company'))).company as Company;
    await syncSummary(company);
    return { ok: true };
  }

  async function route(method: string, parts: string[], req: IncomingMessage, user: AppUser): Promise<Result> {
    // parts: segments after /api/data
    auth.checkDataAccess(user, method, parts);
    if (parts[0] === 'platform' && parts.length === 1) {
      if (method === 'GET') {
        const doc = await getDoc(platformFile);
        // Profile and memberships only: credential fields are never part of this response.
        return { status: 200, body: { ...doc, users: (doc.users as AppUser[]).map((u) => ({ id: u.id, username: u.username, name: u.name, title: u.title, platformAdmin: u.platformAdmin, active: u.active ?? true, memberships: u.memberships })) } };
      }
      if (method === 'PUT') {
        const body = await readBodyData(req);
        const doc = await lock(() => putDoc(platformFile, platformDocSchema, body, (parsed, current) => auth.sanitizePlatformPut(current, parsed)));
        return { status: 200, body: doc };
      }
    }
    if (parts[0] === 'companies') {
      if (parts.length === 1 && method === 'POST') {
        const body = await readBodyData(req);
        return { status: 201, body: await lock(() => createCompany(body)) };
      }
      const id = parts[1];
      const what = parts[2];
      if (parts.length === 3 && id && what) {
        if (what === 'export' && method === 'GET') return { status: 200, body: await exportBundle(id) };
        if (what === 'import' && method === 'POST') {
          const body = await readBodyData(req);
          return { status: 200, body: await lock(() => importBundle(id, body)) };
        }
        if (what === 'reset' && method === 'POST') return { status: 200, body: await lock(() => resetCompany(id)) };
        if ((COLLECTIONS as readonly string[]).includes(what)) {
          const name = what as CollectionName;
          const file = companyPath(id, name);
          if (method === 'GET') return { status: 200, body: await getDoc(file) };
          if (method === 'PUT') {
            const body = await readBodyData(req);
            const doc = await lock(() => putDoc(file, collectionSchemas[name], body));
            if (name === 'company') await lock(() => syncSummary((doc as { company: Company }).company));
            return { status: 200, body: doc };
          }
        }
      }
    }
    throw new HttpError(404, 'NOT_FOUND', 'Unknown API route');
  }

  let seeded: Promise<void> | null = null;
  const ready = () => (seeded ??= ensureSeeds());

  const handle: Store['handle'] = (req, res, next) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    const isData = url.pathname === '/api/data' || url.pathname.startsWith('/api/data/');
    const isAuth = /^\/api\/(auth|admin)(\/|$)/.test(url.pathname);
    const isDemo = url.pathname === '/api/demo';
    const isLicense = url.pathname === '/api/license' || url.pathname === '/api/license/activate';
    if (!url.pathname.startsWith('/api/')) return next();
    const method = (req.method ?? 'GET').toUpperCase();
    const segments = (prefix: string) => url.pathname.slice(prefix.length).split('/').filter(Boolean).map(decodeURIComponent);
    ready()
      .then(async () => {
        if (isDemo) return method === 'GET' ? { status: 200, body: auth.demoInfo() } : Promise.reject(new HttpError(405, 'NOT_FOUND', 'Method not allowed'));
        if (isLicense) {
          auth.checkOrigin(req);
          return license.route(method, segments('/api'), req, () => auth.requireSession(req));
        }
        // QA-42: nothing else works without a valid license, including sign-in.
        if (!license.isLicensed()) throw new HttpError(403, 'LICENSE_REQUIRED', 'A valid license is required');
        if (!isData && !isAuth) throw new HttpError(404, 'NOT_FOUND', 'Unknown API route');
        if (isAuth) return auth.route(method, segments('/api'), req);
        auth.checkOrigin(req);
        const sess = await auth.requireSession(req);
        return route(method, segments('/api/data'), req, sess.user);
      })
      .then(({ status, body, headers }) => send(res, status, 'application/json', body, headers))
      .catch((err) => sendError(res, err));
  };

  return { handle, ensureSeeds: ready, dataDir };
}

export function jsonFileStore(opts: StoreOptions): Plugin {
  const store = createStore(opts);
  const attach = (server: { middlewares: { use: (fn: Store['handle']) => void } }) => {
    void store.ensureSeeds().catch(() => undefined);
    server.middlewares.use(store.handle);
  };
  return {
    name: 'spell-qa-json-file-store',
    configureServer: (server) => {
      attach(server);
    },
    configurePreviewServer: (server) => {
      attach(server);
    },
  };
}
