import { Copyright } from '@/components/brand/Copyright';
import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { BadgeCheck, KeyRound, LoaderCircle, ScanSearch, Sparkles } from 'lucide-react';
import { useLicense } from '@/data/hooks';
import { ErrorState } from '@/components/ui';
import { HeroLockup, LanguageSwitch } from '@/features/auth/AuthBrand';
import { SpellMark } from '@/components/brand/SpellLogo';
import { formatDate } from '@/i18n';
import { InstallationId, LicenseKeyForm } from './LicenseParts';
import type { LicenseStatus } from './types';

const FEATURES = [
  { icon: ScanSearch, key: 'f1' },
  { icon: BadgeCheck, key: 'f2' },
  { icon: Sparkles, key: 'f3' },
] as const;

function Splash() {
  const { t } = useTranslation('license');
  return (
    <div role="status" aria-busy className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-bg">
      <SpellMark size={56} glow />
      <LoaderCircle className="size-5 animate-spin text-fg-subtle" aria-hidden />
      <span className="sr-only">{t('checking')}</span>
    </div>
  );
}

/** QA-42: while the installation is unlicensed only the activation page is shown (not even sign-in). */
export function LicenseGate({ children }: { children: ReactNode }) {
  const q = useLicense();
  if (q.isPending) return <Splash />;
  const status = q.data as LicenseStatus | undefined;
  // a LICENSE_REQUIRED answer without a status body is treated as "ask again"
  if (q.isError || !status) return <div className="mx-auto max-w-xl p-10"><ErrorState error={q.error} onRetry={() => void q.refetch()} /></div>;
  if (!status.licensed) return <ActivationPage status={status} />;
  return <>{children}</>;
}

function failureText(t: (k: string, o?: Record<string, unknown>) => string, s: LicenseStatus): string | null {
  switch (s.failure) {
    case 'EXPIRED':
      return t('failure.EXPIRED', { date: s.expires ? formatDate(s.expires) : '' });
    case 'OTHER_INSTALLATION':
      return t('failure.OTHER_INSTALLATION');
    case 'INVALID':
      return t('failure.INVALID');
    default:
      return null;
  }
}

/** Full-screen activation page in the login brand style. */
export function ActivationPage({ status }: { status: LicenseStatus }) {
  const { t } = useTranslation('license');
  const { t: tc } = useTranslation();
  const nav = useNavigate();
  const failure = failureText(t as never, status);
  return (
    <div className="grid min-h-dvh grid-cols-[minmax(0,1fr)] lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <section className="brand-panel relative isolate hidden overflow-hidden p-14 text-white lg:flex lg:flex-col lg:justify-between xl:p-16">
        <div aria-hidden className="bg-grid absolute inset-0 -z-10" />
        <HeroLockup />
        <div>
          <h2 className="max-w-md text-[34px] font-semibold leading-[1.1] tracking-tight">{tc('auth.heroTitle')}</h2>
          <ul className="mt-8 space-y-4">
            {FEATURES.map(({ icon: Icon, key }) => (
              <li key={key} className="flex items-start gap-3.5">
                <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-[#6C8BFF]"><Icon className="size-4" aria-hidden /></span>
                <span>
                  <span className="block text-sm font-medium">{tc(`auth.${key}Title`)}</span>
                  <span className="block text-[13px] text-[#9db0d8]">{tc(`auth.${key}Body`)}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
        <Copyright className="!text-[#9db0d8]" />
      </section>

      <main className="flex min-w-0 flex-col bg-bg px-5 py-8 sm:px-10">
        <div className="flex items-center justify-between">
          <span className="lg:hidden"><SpellMark size={36} title={tc('brand.full')} /></span>
          <span className="ms-auto"><LanguageSwitch /></span>
        </div>
        <div className="mx-auto flex w-full max-w-lg flex-1 flex-col justify-center py-10">
          <span className="mb-4 flex size-11 items-center justify-center rounded-xl bg-brand-soft text-brand-ink" aria-hidden><KeyRound className="size-5" strokeWidth={1.8} /></span>
          <h1 className="text-2xl font-semibold tracking-tight text-fg">{t('title')}</h1>
          <p className="mt-1.5 text-sm leading-relaxed text-fg-subtle">{t('help')}</p>
          {failure && (
            <p role="alert" data-testid="license-failure" className="mt-5 rounded-xl border border-warning-line bg-warning-soft p-3.5 text-[13px] text-warning-ink">{failure}</p>
          )}
          <div className="mt-6 space-y-5">
            <InstallationId id={status.installationId} />
            <LicenseKeyForm submitLabel={t('activate')} onActivated={() => nav('/login', { replace: true })} />
          </div>
          <Copyright className="mt-8 text-center lg:hidden" />
        </div>
      </main>
    </div>
  );
}
