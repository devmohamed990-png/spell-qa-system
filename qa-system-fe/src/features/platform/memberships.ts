import type { Role } from '@/domain/schemas';

export type Membership = { companyId: string; role: Role };

/** Returns the list with the entry of one company set to `role`, added, or (role = null) removed. */
export function withMembership(list: Membership[], companyId: string, role: Role | null): Membership[] {
  const rest = list.filter((m) => m.companyId !== companyId);
  if (role === null) return rest;
  const existing = list.find((m) => m.companyId === companyId);
  return existing ? list.map((m) => (m.companyId === companyId ? { ...m, role } : m)) : [...rest, { companyId, role }];
}

export type UserStatus = 'active' | 'disabled' | 'locked' | 'mustChange' | 'noPassword';

export interface StatusInput {
  active: boolean;
  hasPassword: boolean;
  mustChangePassword: boolean;
  lockedUntil: string | null;
}

/** Status chips of an admin user. A user with no problem is just "active". */
export function statusesOf(u: StatusInput, now: number = Date.now()): UserStatus[] {
  const out: UserStatus[] = [];
  if (!u.active) out.push('disabled');
  if (u.lockedUntil && Date.parse(u.lockedUntil) > now) out.push('locked');
  if (!u.hasPassword) out.push('noPassword');
  else if (u.mustChangePassword) out.push('mustChange');
  return out.length ? out : ['active'];
}

/** Suggests a username from a name: Latin letters and digits joined with dots (3 to 40 chars when possible). */
export function suggestUsername(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '.')
    .replace(/^\.+|\.+$/g, '')
    .slice(0, 40);
}
