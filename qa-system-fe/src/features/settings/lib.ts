import type { AppUser, Company, EvaluationTemplate, FormMeta, Role } from '@/domain/schemas';
import { bundleSchema, COMPANY_ID_RE } from '@/domain/schemas';
import { validateTemplate, type TemplateIssue } from '@/domain/templateValidation';
import { maxPoints } from '@/domain/scoring';

/** QA-29 related: logo limits for the branding page (stricter than the shared LogoUpload). */
export const LOGO_MAX_BYTES = 200 * 1024;
export const LOGO_TYPES = ['image/png', 'image/svg+xml', 'image/jpeg'] as const;
export type LogoProblem = 'TYPE' | 'SIZE';
export function checkLogoFile(file: { type: string; size: number }): LogoProblem | null {
  if (!(LOGO_TYPES as readonly string[]).includes(file.type)) return 'TYPE';
  if (file.size > LOGO_MAX_BYTES) return 'SIZE';
  return null;
}

/* ------------------------------------------------------------------ template */
export type TemplateProblemCode = TemplateIssue | 'LABEL_EMPTY' | 'NAME_EMPTY' | 'BAND_RANGE' | 'NOT_A_NUMBER';
export interface TemplateProblem {
  code: TemplateProblemCode;
  detail?: string;
}

/** QA-27 plus the editor's own checks (labels, numeric ranges). */
export function templateProblems(t: EvaluationTemplate): TemplateProblem[] {
  const out: TemplateProblem[] = [...validateTemplate(t)];
  const add = (code: TemplateProblemCode, detail?: string) => out.push({ code, detail });
  if (!t.name.trim()) add('NAME_EMPTY');
  const blank = (x: { en: string; ar: string }) => !x.en.trim() || !x.ar.trim();
  for (const c of t.criteria) {
    if (blank(c.label)) add('LABEL_EMPTY', c.key);
    if (!Number.isFinite(c.weight)) add('NOT_A_NUMBER', c.key);
    for (const o of c.options) {
      if (blank(o.label)) add('LABEL_EMPTY', `${c.key}.${o.key}`);
      if (!Number.isFinite(o.points)) add('NOT_A_NUMBER', `${c.key}.${o.key}`);
    }
  }
  for (const d of t.decisions) if (blank(d.label)) add('LABEL_EMPTY', d.key);
  for (const b of t.bands) {
    if (blank(b.label)) add('LABEL_EMPTY', b.key);
    if (!Number.isFinite(b.minPercent) || b.minPercent < 0 || b.minPercent > 100) add('BAND_RANGE', b.key);
  }
  return out;
}

export function nextKey(prefix: string, existing: string[]): string {
  let n = existing.length + 1;
  while (existing.includes(`${prefix}${n}`)) n += 1;
  return `${prefix}${n}`;
}

export function moveItem<T>(list: T[], from: number, to: number): T[] {
  if (to < 0 || to >= list.length || from === to) return list;
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item!);
  return next;
}

export interface BandRow {
  key: string;
  label: { en: string; ar: string };
  tone: EvaluationTemplate['bands'][number]['tone'];
  from: number;
  /** exclusive upper bound; null for the top band (100) */
  to: number | null;
}
/** Bands sorted high to low with their percent range, for the live preview. */
export function bandTable(t: EvaluationTemplate): BandRow[] {
  const sorted = [...t.bands].sort((a, b) => b.minPercent - a.minPercent);
  return sorted.map((b, i) => ({ key: b.key, label: b.label, tone: b.tone, from: b.minPercent, to: i === 0 ? null : sorted[i - 1]!.minPercent }));
}
export const templateMax = (t: EvaluationTemplate) => maxPoints(t);

/* ------------------------------------------------------------------ users */
export type MemberChange = { userId: string; role: Role | null };
/** Members of a company: users with a membership (platform admins have implicit access and are listed apart). */
export const membersOf = (users: AppUser[], companyId: string) =>
  users.filter((u) => u.memberships.some((m) => m.companyId === companyId)).map((u) => ({ user: u, role: u.memberships.find((m) => m.companyId === companyId)!.role }));

export const managersOf = (users: AppUser[], companyId: string) => membersOf(users, companyId).filter((m) => m.role === 'QA_MANAGER');

/** A change (new role, or null = remove) is refused when it would leave the company without a QA_MANAGER member. */
export function leavesNoManager(users: AppUser[], companyId: string, change: MemberChange): boolean {
  const managers = managersOf(users, companyId);
  const isManager = managers.some((m) => m.user.id === change.userId);
  if (!isManager) return false;
  if (change.role === 'QA_MANAGER') return false;
  return managers.length <= 1;
}

export function applyMemberChange(users: AppUser[], companyId: string, change: MemberChange): AppUser[] {
  return users.map((u) => {
    if (u.id !== change.userId) return u;
    const rest = u.memberships.filter((m) => m.companyId !== companyId);
    return { ...u, memberships: change.role ? [...rest, { companyId, role: change.role }] : rest };
  });
}

export const slug = (s: string) =>
  s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);

export function newUserId(name: string, users: Pick<AppUser, 'id'>[]): string {
  const base = `u-${slug(name) || 'user'}`;
  let id = base;
  let n = 2;
  while (users.some((u) => u.id === id)) id = `${base}-${n++}`;
  return id;
}

/* ------------------------------------------------------------------ data bundle */
export type BundleResult =
  | { ok: true; bundle: ReturnType<typeof bundleSchema.parse> }
  | { ok: false; reason: 'JSON' | 'SCHEMA' | 'OTHER_COMPANY'; issues: string[] };

/** QA-19: the whole bundle must pass schema validation (and belong to this company) before anything is replaced. */
export function parseBundle(text: string, companyId: string): BundleResult {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return { ok: false, reason: 'JSON', issues: [] };
  }
  const r = bundleSchema.safeParse(json);
  if (!r.success) return { ok: false, reason: 'SCHEMA', issues: r.error.issues.slice(0, 6).map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`) };
  if (r.data.company.company.id !== companyId) return { ok: false, reason: 'OTHER_COMPANY', issues: [r.data.company.company.id] };
  return { ok: true, bundle: r.data };
}

export function exportFileName(companyId: string, now = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${companyId}-${now.getFullYear()}${p(now.getMonth() + 1)}${p(now.getDate())}.json`;
}

export function downloadJson(name: string, data: unknown): void {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export const blankForm = (): FormMeta => ({ title: '', code: '', issueNo: '', issueDate: '' });

export { COMPANY_ID_RE };
export type { Company };
