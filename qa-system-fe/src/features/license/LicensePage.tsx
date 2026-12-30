import { useTranslation } from 'react-i18next';
import { useLicense } from '@/data/hooks';
import { useAuth } from '@/app/auth';
import { PageContainer, useBreadcrumbs } from '@/app/layout';
import { ErrorState, PageHeader, Skeleton } from '@/components/ui';
import { LicenseCard } from './LicenseCard';
import type { LicenseStatus } from './types';

/** Platform -> License (needs platform.manage; the router guards the area). */
export function LicensePage() {
  const { t } = useTranslation('license');
  const { user } = useAuth();
  const q = useLicense();
  useBreadcrumbs([{ label: t('page.title') }]);
  return (
    <PageContainer narrow>
      <PageHeader title={t('page.title')} description={t('page.subtitle')} />
      {q.isError ? (
        <ErrorState error={q.error} onRetry={() => void q.refetch()} />
      ) : q.isPending || !q.data ? (
        <div role="status" aria-busy><Skeleton className="h-72 w-full" /></div>
      ) : (
        <LicenseCard status={q.data as unknown as LicenseStatus} canReplace={!!user?.platformAdmin} />
      )}
    </PageContainer>
  );
}
