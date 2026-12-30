import { Copyright } from '@/components/brand/Copyright';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowRight, Building, LogOut } from 'lucide-react';
import { usePlatform } from '@/data/hooks';
import { setLanguage, useLang } from '@/i18n';
import { useAuth } from '@/app/auth';
import { BrandMark } from './AuthBrand';
import { CompanyMark } from '@/components/ui/CompanyMark';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/States';
import { roleIn } from '@/domain/permissions';

export function CompanyPickerPage() {
  const { t } = useTranslation();
  const lang = useLang();
  const { user, signOut } = useAuth();
  const platform = usePlatform();
  const companies = (platform.data?.companies ?? []).filter((c) => user && (user.platformAdmin || user.memberships.some((m) => m.companyId === c.id)));

  return (
    <div className="min-h-dvh bg-bg">
      <header className="flex h-14 items-center justify-between border-b border-line bg-surface px-4 sm:px-8">
        <BrandMark size="md" tagline glow />
        <div className="flex items-center gap-2">
          <Button size="sm" variant="ghost" onClick={() => void setLanguage(lang === 'en' ? 'ar' : 'en')}>{lang === 'en' ? 'العربية' : 'English'}</Button>
          <Button size="sm" variant="secondary" icon={<LogOut className="size-4" aria-hidden />} onClick={() => void signOut()}>
            {t('auth.signOut')}
          </Button>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-12 sm:px-8">
        <h1 className="text-2xl font-semibold tracking-tight text-fg">{t('picker.title', { name: user?.name.split(' ')[0] ?? '' })}</h1>
        <p className="mt-1.5 text-sm text-fg-subtle">{t('picker.body')}</p>

        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          {platform.isPending && [0, 1].map((i) => <Skeleton key={i} className="h-36 rounded-xl" />)}
          {platform.isError && <div className="sm:col-span-2"><ErrorState error={platform.error} onRetry={() => void platform.refetch()} /></div>}
          {companies.map((c) => {
            const role = roleIn(user, c.id);
            return (
              <Link
                key={c.id}
                to={`/c/${c.id}`}
                className="group relative overflow-hidden rounded-2xl border border-line bg-surface p-5 shadow-card transition-[box-shadow,border-color,transform] duration-200 hover:-translate-y-0.5 hover:shadow-pop"
                style={{ ['--hover' as string]: c.primaryColor }}
              >
                <span aria-hidden className="absolute inset-x-0 top-0 h-1" style={{ background: c.primaryColor }} />
                <div className="flex items-start gap-4">
                  <CompanyMark name={c.name} logoDataUrl={c.logoDataUrl} color={c.primaryColor} size="xl" />
                  <div className="min-w-0 flex-1">
                    <h2 className="truncate text-base font-semibold tracking-tight text-fg">{c.name}</h2>
                    <p className="text-[13px] text-fg-subtle">{c.shortName}</p>
                    <div className="mt-3 flex items-center gap-2">
                      {role && <Badge tone="brand" size="sm" dot={false}>{t(`roles.${role}`)}</Badge>}
                      {!c.active && <Badge tone="neutral" size="sm">{t('picker.inactive')}</Badge>}
                    </div>
                  </div>
                  <ArrowRight className="size-4 text-fg-subtle transition-transform group-hover:translate-x-0.5 rtl:rotate-180 rtl:group-hover:-translate-x-0.5" aria-hidden />
                </div>
              </Link>
            );
          })}
          {platform.data && companies.length === 0 && (
            <div className="sm:col-span-2"><EmptyState title={t('picker.noneTitle')} description={t('picker.noneBody')} /></div>
          )}
        </div>

        {user?.platformAdmin && (
          <div className="mt-8">
            <Link to="/platform/companies" className="inline-flex items-center gap-2 text-sm font-medium text-brand-ink hover:underline">
              <Building className="size-4" aria-hidden />
              {t('picker.managePlatform')}
            </Link>
          </div>
        )}
        <Copyright className="mt-10 text-center" />
      </main>
    </div>
  );
}
