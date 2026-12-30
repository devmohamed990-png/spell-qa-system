import { COMPANY_ID_RE } from '@/domain/schemas';
import type { AppUser, Company, EvaluationTemplate, FormMeta, Role } from '@/domain/schemas';

export type SlugProblem = 'REQUIRED' | 'INVALID' | 'TAKEN';

/** QA-28: lowercase letters, digits and dashes, 2 to 40 characters, unique among companies. */
export function validateSlug(id: string, existingIds: string[]): SlugProblem | null {
  if (!id) return 'REQUIRED';
  if (!COMPANY_ID_RE.test(id)) return 'INVALID';
  if (existingIds.includes(id)) return 'TAKEN';
  return null;
}

/** Suggests an id from the company name (Latin letters and digits only). */
export function suggestSlug(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/g, '');
}

export interface WizardMember {
  userId: string;
  role: Role;
  /** present when the user is created together with the company */
  newUser?: AppUser;
}

export interface WizardDraft {
  name: string;
  shortName: string;
  id: string;
  idTouched: boolean;
  department: string;
  qcNoPattern: string;
  expiryWarningDays: number;
  logoDataUrl: string | null;
  primaryColor: string;
  libraryId: string;
  template: EvaluationTemplate;
  forms: Company['forms'];
  members: WizardMember[];
}

export function buildCompany(d: WizardDraft, now = new Date()): Company {
  return {
    id: d.id,
    name: d.name.trim(),
    shortName: d.shortName.trim(),
    department: d.department.trim(),
    logoDataUrl: d.logoDataUrl,
    primaryColor: d.primaryColor,
    qcNoPattern: d.qcNoPattern.trim(),
    materialTypes: [],
    forms: d.forms,
    expiryWarningDays: d.expiryWarningDays,
    templates: [{ ...d.template, version: 1 }],
    activeTemplateVersion: 1,
    active: true,
    createdAt: now.toISOString(),
  };
}

/** Body of POST /companies: memberships for every member, user records only for newly created users. */
export function buildBody(d: WizardDraft, now = new Date()) {
  return {
    company: buildCompany(d, now),
    templateId: d.libraryId || undefined,
    memberships: d.members.map((m) => ({ userId: m.userId, role: m.role })),
    newUsers: d.members.flatMap((m) => (m.newUser ? [{ ...m.newUser, memberships: [] }] : [])),
  };
}

export const formDefaults = (title: string): FormMeta => ({ title, code: '', issueNo: '1', issueDate: '' });
