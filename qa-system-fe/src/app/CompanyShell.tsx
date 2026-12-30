import { useEffect } from 'react';
import { Outlet } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useCompany } from '@/data/hooks';
import { ErrorState, Skeleton } from '@/components/ui/States';
import { AppShell } from './AppShell';
import { applyBrand, resetBrand } from './branding';
import { useCompanyId } from './auth';
import { CompanyContext } from './company';

/** Loads the company, applies its brand colour and logo, renders the shell. */
export function CompanyShell() {
  const { t } = useTranslation();
  const companyId = useCompanyId();
  const q = useCompany(companyId);
  const company = q.data;

  useEffect(() => {
    applyBrand(company?.primaryColor);
    return () => resetBrand();
  }, [company?.primaryColor]);

  useEffect(() => {
    if (company) document.title = `${company.shortName} · ${t('brand.full')}`;
    return () => {
      document.title = t('brand.full');
    };
  }, [company, t]);

  if (q.isError) return <div className="mx-auto max-w-xl p-10"><ErrorState error={q.error} onRetry={() => void q.refetch()} /></div>;
  if (!company)
    return (
      <div className="mx-auto max-w-5xl space-y-4 p-10" role="status" aria-busy>
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-40 w-full" />
      </div>
    );

  return (
    <CompanyContext.Provider value={company}>
      <AppShell
        mode="company"
        companyId={companyId}
        name={company.name}
        department={company.department}
        logoDataUrl={company.logoDataUrl}
        color={company.primaryColor}
        rootLabel={company.shortName}
        rootTo={`/c/${companyId}`}
      >
        <Outlet />
      </AppShell>
    </CompanyContext.Provider>
  );
}
