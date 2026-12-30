import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { TriangleAlert, X } from 'lucide-react';
import { useLicense } from '@/data/hooks';
import { useAuth } from '@/app/auth';
import { cn } from '@/components/ui';
import { formatDate } from '@/i18n';
import { LICENSE_CRITICAL_DAYS, LICENSE_WARN_DAYS, type LicenseStatus } from './types';

const KEY = 'qa.licenseBannerDismissed'; // sessionStorage: UI preference for this browser session

const dismissedFor = (): string | null => {
  try {
    return sessionStorage.getItem(KEY);
  } catch {
    return null;
  }
};

/** QA-44: platform admins are warned from 30 days before expiry; red from 7 days. Dismissible for the session. */
export function LicenseExpiryBanner() {
  const { t } = useTranslation('license');
  const { user } = useAuth();
  const q = useLicense();
  const [dismissed, setDismissed] = useState(dismissedFor);
  const s = q.data as LicenseStatus | undefined;
  if (!user?.platformAdmin || !s?.licensed || s.daysLeft === null || s.daysLeft > LICENSE_WARN_DAYS) return null;
  const critical = s.daysLeft <= LICENSE_CRITICAL_DAYS;
  // a dismissal holds for the amber stage; reaching the red stage shows the banner again
  const stage = critical ? 'critical' : 'warn';
  if (dismissed === stage || (dismissed === 'critical' && critical)) return null;
  const dismiss = () => {
    try {
      sessionStorage.setItem(KEY, stage);
    } catch {
      /* session only */
    }
    setDismissed(stage);
  };
  const title = s.daysLeft <= 0 ? t('banner.today') : s.daysLeft === 1 ? t('banner.tomorrow') : t('banner.title', { count: s.daysLeft });
  return (
    <div
      role="status"
      data-testid="license-banner"
      data-level={stage}
      className={cn('flex items-start gap-3 border-b px-4 py-2.5 text-[13px] sm:px-6', critical ? 'border-danger-line bg-danger-soft text-danger-ink' : 'border-warning-line bg-warning-soft text-warning-ink')}
    >
      <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
      <p className="min-w-0 flex-1">
        <span className="font-semibold">{title}. </span>
        {t('banner.body', { date: s.expires ? formatDate(s.expires) : '' })}{' '}
        <Link to="/platform/license" className="font-semibold underline underline-offset-2">{t('banner.open')}</Link>
      </p>
      <button type="button" onClick={dismiss} aria-label={t('banner.dismiss')} className="rounded p-0.5 hover:bg-black/5">
        <X className="size-4" aria-hidden />
      </button>
    </div>
  );
}
