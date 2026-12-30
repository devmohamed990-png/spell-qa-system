import crypto from 'node:crypto';
import path from 'node:path';
import type { IncomingMessage } from 'node:http';
import { z } from 'zod';
import { HttpError, readBody, type Result } from './http.ts';

/**
 * License activation (LICENSE_DESIGN D-26..D-31, QA-40..QA-44). Same scheme as the ERP:
 * key = base64url(JSON {d,n,i,e}) "." base64url(Ed25519 signature). Only the Spell PUBLIC key lives here.
 * Keys are never logged.
 */
/** Raw 32-byte Ed25519 public key (base64). Compiled in on purpose; tests inject their own through the plugin options. */
export const PUBLIC_KEY_B64 = 'm0F2kjWEY0fUYhtW8yDUCkWTiGRXkHBn0R1YTAzH+rQ=';
export const INSTALLATION_RE = /^QA-[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{4}(-[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{4}){3}$/;
export const INSTALLATION_PREFIX = 'QA-';
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export type LicenseFailure = 'INVALID' | 'OTHER_INSTALLATION' | 'EXPIRED';
export interface LicenseInfo { installationId: string; licensee: string; issued: string; expires: string | null }
export interface LicenseVerdict { info: LicenseInfo | null; failure: LicenseFailure | null }
export interface LicenseStatus {
  installationId: string;
  /** 'env' while the key comes from QA_LICENSE_KEY, 'file' for a key stored in data/license.json. */
  source: 'env' | 'file';
  licensed: boolean;
  failure: 'MISSING' | LicenseFailure | null;
  licensee: string | null;
  issued: string | null;
  expires: string | null;
  daysLeft: number | null;
}
interface LicenseFile { installationId: string; key: string | null; activatedAt: string | null; activatedBy: string | null }

const URLSAFE = /^[A-Za-z0-9_-]+$/;
const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Day number of a YYYY-MM-DD date, or null if it is not a real date. */
function dayNumber(date: string): number | null {
  const m = DATE.exec(date);
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const t = Date.UTC(y, mo - 1, d);
  const back = new Date(t);
  if (back.getUTCFullYear() !== y || back.getUTCMonth() !== mo - 1 || back.getUTCDate() !== d) return null;
  return t / 86_400_000;
}
/** Today by the server's local date. */
const todayNumber = () => {
  const n = new Date();
  return Date.UTC(n.getFullYear(), n.getMonth(), n.getDate()) / 86_400_000;
};
const todayKey = () => {
  const n = new Date();
  return `${n.getFullYear()}-${n.getMonth()}-${n.getDate()}`;
};

export function publicKeyFromB64(b64: string): crypto.KeyObject {
  const raw = Buffer.from(b64, 'base64');
  if (raw.length !== 32) throw new Error('Bad license public key');
  return crypto.createPublicKey({ key: { kty: 'OKP', crv: 'Ed25519', x: raw.toString('base64url') }, format: 'jwk' });
}

/** QA-40: verifies a key for an installation on a given day (day number, see todayNumber). */
export function verifyLicense(publicKey: crypto.KeyObject, key: string | null, installationId: string, today = todayNumber()): LicenseVerdict {
  const invalid: LicenseVerdict = { info: null, failure: 'INVALID' };
  if (!key) return invalid;
  const parts = key.trim().split('.');
  if (parts.length !== 2 || !parts.every((p) => URLSAFE.test(p))) return invalid;
  try {
    const payload = Buffer.from(parts[0]!, 'base64url');
    const sig = Buffer.from(parts[1]!, 'base64url');
    if (sig.length !== 64) return invalid;
    if (!crypto.verify(null, payload, publicKey, sig)) return invalid;
    const j = JSON.parse(payload.toString('utf8')) as Record<string, unknown> | null;
    if (!j || typeof j !== 'object' || Array.isArray(j)) return invalid;
    const { d, n, i, e } = j;
    if (typeof d !== 'string' || typeof n !== 'string' || typeof i !== 'string') return invalid;
    if (e !== null && e !== undefined && typeof e !== 'string') return invalid;
    const expires = typeof e === 'string' ? e : null;
    const expiryDay = expires === null ? null : dayNumber(expires);
    if (expires !== null && expiryDay === null) return invalid;
    const info: LicenseInfo = { installationId: d, licensee: n, issued: i, expires };
    if (d !== installationId) return { info, failure: 'OTHER_INSTALLATION' };
    // The license works until the end of its expiry day.
    if (expiryDay !== null && today > expiryDay) return { info, failure: 'EXPIRED' };
    return { info, failure: null };
  } catch {
    return invalid;
  }
}

export function newInstallationId(): string {
  let out = INSTALLATION_PREFIX;
  for (let g = 0; g < 4; g++) {
    if (g > 0) out += '-';
    for (let c = 0; c < 4; c++) out += ALPHABET[crypto.randomInt(ALPHABET.length)];
  }
  return out;
}

export interface LicenseDeps {
  dataDir: string;
  publicKeyB64?: string;
  /** D-35: environment overrides (QA_INSTALLATION_ID, QA_LICENSE_KEY). */
  installationId?: string;
  licenseKey?: string;
  readJson: <T = any>(file: string) => Promise<T>;
  writeAtomic: (file: string, data: unknown) => Promise<void>;
  exists: (p: string) => Promise<boolean>;
  lock: <T>(job: () => Promise<T>) => Promise<T>;
}

export function createLicense(deps: LicenseDeps) {
  const file = path.join(deps.dataDir, 'license.json');
  const publicKey = publicKeyFromB64(deps.publicKeyB64 ?? PUBLIC_KEY_B64);
  if (deps.installationId && !INSTALLATION_RE.test(deps.installationId)) throw new Error('QA_INSTALLATION_ID must look like QA-XXXX-XXXX-XXXX-XXXX');
  let state: LicenseFile | null = null;
  let source: 'env' | 'file' = 'file';
  let cache: { key: string | null; day: string; verdict: LicenseVerdict } | null = null;

  /** Creates data/license.json with a new installation ID on first start. */
  async function init(): Promise<void> {
    if (state) return;
    await load();
    // Environment wins over the file (hosts without a persistent disk); a UI activation replaces it until the next restart.
    if (deps.installationId) state = { ...state!, installationId: deps.installationId };
    if (deps.licenseKey) {
      state = { ...state!, key: deps.licenseKey.replace(/\s+/g, '') };
      source = 'env';
    }
  }

  async function load(): Promise<void> {
    if (await deps.exists(file)) {
      const f = await deps.readJson<Partial<LicenseFile>>(file);
      if (typeof f.installationId === 'string' && f.installationId) {
        state = { installationId: f.installationId, key: f.key ?? null, activatedAt: f.activatedAt ?? null, activatedBy: f.activatedBy ?? null };
        return;
      }
    }
    state = { installationId: deps.installationId ?? newInstallationId(), key: null, activatedAt: null, activatedBy: null };
    await deps.writeAtomic(file, state);
  }

  /** Verification result, recomputed when the key or the (local) date changes. */
  function verdict(): LicenseVerdict {
    const s = state!;
    const day = todayKey();
    if (!cache || cache.key !== s.key || cache.day !== day) cache = { key: s.key, day, verdict: verifyLicense(publicKey, s.key, s.installationId) };
    return cache.verdict;
  }

  const isLicensed = () => !!state?.key && verdict().failure === null;

  function status(): LicenseStatus {
    const s = state!;
    if (!s.key) return { installationId: s.installationId, source, licensed: false, failure: 'MISSING', licensee: null, issued: null, expires: null, daysLeft: null };
    const v = verdict();
    const exp = v.info?.expires ? dayNumber(v.info.expires) : null;
    return {
      installationId: s.installationId,
      source,
      licensed: v.failure === null,
      failure: v.failure,
      licensee: v.info?.licensee ?? null,
      issued: v.info?.issued ?? null,
      expires: v.info?.expires ?? null,
      daysLeft: exp === null ? null : exp - todayNumber(),
    };
  }

  const body = z.object({ key: z.string().max(4000) });

  /** Routes /api/license (GET) and /api/license/activate (POST). `session` resolves the signed-in user or rejects with 401. */
  async function route(method: string, parts: string[], req: IncomingMessage, session: () => Promise<{ user: { username: string; platformAdmin: boolean } }>): Promise<Result> {
    if (parts.length === 1 && method === 'GET') return { status: 200, body: status() };
    if (parts.length === 2 && parts[1] === 'activate' && method === 'POST') {
      const parsed = body.safeParse(await readBody(req, 64 * 1024));
      if (!parsed.success) throw new HttpError(400, 'VALIDATION_FAILED', 'A license key is required');
      let by = 'anonymous';
      if (isLicensed()) {
        const sess = await session(); // 401 when not signed in
        if (!sess.user.platformAdmin) throw new HttpError(403, 'FORBIDDEN', 'Only a platform administrator can replace the license');
        by = sess.user.username;
      } else {
        by = await session().then((s) => s.user.username, () => 'anonymous');
      }
      const key = parsed.data.key.replace(/\s+/g, '');
      const v = verifyLicense(publicKey, key, state!.installationId);
      if (v.failure) {
        const code = v.failure === 'OTHER_INSTALLATION' ? 'LICENSE_OTHER_INSTALLATION' : v.failure === 'EXPIRED' ? 'LICENSE_EXPIRED' : 'LICENSE_INVALID';
        throw new HttpError(422, code, 'License key rejected');
      }
      await deps.lock(async () => {
        source = 'file';
        state = { ...state!, key, activatedAt: new Date().toISOString(), activatedBy: by };
        await deps.writeAtomic(file, state);
      });
      return { status: 200, body: status() };
    }
    throw new HttpError(404, 'NOT_FOUND', 'Unknown API route');
  }

  return { init, isLicensed, status, route };
}

export type License = ReturnType<typeof createLicense>;
