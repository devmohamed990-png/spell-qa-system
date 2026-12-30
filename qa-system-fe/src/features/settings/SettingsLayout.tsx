import { NavLink, Outlet } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Building2, Database, FileText, Palette, ShieldAlert, Users, Workflow } from 'lucide-react';
import { useCompany, useSaveCompany } from '@/data/hooks';
import { useCan, useCompanyId } from '@/app/auth';
import { PageContainer, useBreadcrumbs } from '@/app/layout';
import { cn, ErrorState, PageHeader, Skeleton, useErrorMessage, useToast } from '@/components/ui';
import type { Company } from '@/domain/schemas';
import { SettingsContext } from './context';

const TABS = [
  { to: 'general', icon: Building2 },
  { to: 'branding', icon: Palette },
  { to: 'template', icon: Workflow },
  { to: 'forms', icon: FileText },
  { to: 'users', icon: Users },
  { to: 'data', icon: Database },
] as const;

export function SettingsLayout() {
  const { t } = useTranslation('settings');
  const companyId = useCompanyId();
  const company = useCompany(companyId);
  const saveMut = useSaveCompany(companyId);
  const canManage = useCan('settings.manage');
  const toast = useToast();
  const errMsg = useErrorMessage();
  useBreadcrumbs([{ label: t('title') }]);

  const save = async (next: Company): Promise<Company | null> => {
    try {
      const saved = await saveMut.mutateAsync(next);
      toast.success(t('saved'));
      return saved;
    } catch (e) {
      const stale = (e as { code?: string }).code === 'STALE_REVISION';
      toast.error(stale ? t('staleTitle') : t('saveFailed'), errMsg(e));
      return null;
    }
  };

  if (company.isPending)
    return (
      <PageContainer>
        <div role="status" aria-busy className="space-y-4">
          <Skeleton className="h-8 w-48" />
          <div className="grid gap-6 lg:grid-cols-[14rem_1fr]">
            <Skeleton className="h-64" />
            <Skeleton className="h-96" />
          </div>
        </div>
      </PageContainer>
    );
  if (company.isError || !company.data)
    return (
      <PageContainer>
        <ErrorState error={company.error} onRetry={() => void company.refetch()} />
      </PageContainer>
    );

  return (
    <SettingsContext.Provider value={{ company: company.data, companyId, canManage, saving: saveMut.isPending, save }}>
      <PageContainer>
        <PageHeader title={t('title')} description={t('subtitle')} />
        {!canManage && (
          <p role="status" data-testid="view-only" className="mb-5 flex items-center gap-2 rounded-lg border border-info-line bg-info-soft px-3 py-2 text-[13px] text-info-ink">
            <ShieldAlert className="size-4 shrink-0" aria-hidden />
            {t('viewOnly')}
          </p>
        )}
        <div className="grid gap-6 lg:grid-cols-[14rem_minmax(0,1fr)]">
          <nav aria-label={t('title')} className="flex gap-1 overflow-x-auto lg:flex-col lg:overflow-visible">
            {TABS.map(({ to, icon: Icon }) => (
              <NavLink
                key={to}
                to={`/c/${companyId}/settings/${to}`}
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-2.5 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                    isActive ? 'bg-brand-soft text-brand-ink' : 'text-fg-muted hover:bg-sunken hover:text-fg',
                  )
                }
              >
                <Icon className="size-4" aria-hidden />
                {t(`tabs.${to}`)}
              </NavLink>
            ))}
          </nav>
          <div className="min-w-0">
            <Outlet />
          </div>
        </div>
      </PageContainer>
    </SettingsContext.Provider>
  );
}
