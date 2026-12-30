import type { AppUser, Role } from './schemas';

export const PERMISSIONS = [
  'platform.manage', 'dashboard.view', 'consignment.view', 'consignment.manage', 'supplier.view', 'supplier.manage',
  'evaluation.view', 'evaluation.manage', 'evaluation.approve', 'report.view', 'settings.view', 'settings.manage',
] as const;
export type Permission = (typeof PERMISSIONS)[number];

const MANAGER = PERMISSIONS.filter((p) => p !== 'platform.manage');
const ROLE_PERMS: Record<Role, readonly Permission[]> = {
  QA_MANAGER: MANAGER,
  QA_OFFICER: ['dashboard.view', 'consignment.view', 'consignment.manage', 'supplier.view', 'evaluation.view', 'evaluation.manage', 'report.view', 'settings.view'],
  VIEWER: ['dashboard.view', 'consignment.view', 'supplier.view', 'evaluation.view', 'report.view'],
};

export function roleIn(user: AppUser | null, companyId: string | undefined): Role | null {
  if (!user || !companyId) return null;
  if (user.platformAdmin) return 'QA_MANAGER';
  return user.memberships.find((m) => m.companyId === companyId)?.role ?? null;
}

/** QA-20 / QA-21: permissions of a user inside one company (platform admin: manager rights everywhere). */
export function can(user: AppUser | null, companyId: string | undefined, perm: Permission): boolean {
  if (!user) return false;
  if (perm === 'platform.manage') return user.platformAdmin;
  const role = roleIn(user, companyId);
  return role ? ROLE_PERMS[role].includes(perm) : false;
}

export const canAccessCompany = (user: AppUser | null, companyId: string): boolean =>
  !!user && (user.platformAdmin || user.memberships.some((m) => m.companyId === companyId));
