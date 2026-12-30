import type { LicenseStatus } from '@/domain/schemas';

export type { LicenseStatus };
export type LicenseFailure = LicenseStatus['failure'];

/** Days ahead of expiry when platform admins are warned (QA-44). */
export const LICENSE_WARN_DAYS = 30;
/** At or below this many days the warning turns red. */
export const LICENSE_CRITICAL_DAYS = 7;

export type LicenseBadge = 'active' | 'soon' | 'expired' | 'invalid';
export function badgeOf(s: LicenseStatus): LicenseBadge {
  if (!s.licensed) return s.failure === 'EXPIRED' ? 'expired' : 'invalid';
  return s.daysLeft !== null && s.daysLeft <= LICENSE_WARN_DAYS ? 'soon' : 'active';
}
