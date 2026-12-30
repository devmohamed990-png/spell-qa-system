import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, FileSpreadsheet } from 'lucide-react';
import { PageContainer, useBreadcrumbs } from '@/app/layout';
import { Button, EmptyState, ErrorState, PageHeader, Skeleton, useToast } from '@/components/ui';
import type { QualityData } from '@/features/suppliers/useQualityData';

export interface ReportShellProps {
  companyId: string;
  title: string;
  description: string;
  stats?: ReactNode;
  filters?: ReactNode;
  children: ReactNode;
  /** Writes the file; a rejection shows an error toast. */
  onExport: () => Promise<void>;
  exportDisabled?: boolean;
}
export function ReportShell({ companyId, title, description, stats, filters, children, onExport, exportDisabled }: ReportShellProps) {
  const { t } = useTranslation('reports');
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const runExport = async () => {
    setBusy(true);
    try {
      await onExport();
    } catch {
      toast.error(t('exportFailed'));
    } finally {
      setBusy(false);
    }
  };
  useBreadcrumbs([{ label: t('title'), to: `/c/${companyId}/reports` }, { label: title }]);
  return (
    <PageContainer className="space-y-5">
      <Link to={`/c/${companyId}/reports`} className="inline-flex items-center gap-1.5 text-[13px] font-medium text-fg-subtle hover:text-fg">
        <ArrowLeft className="size-4 rtl:rotate-180" aria-hidden />
        {t('backToReports')}
      </Link>
      <PageHeader
        title={title}
        description={description}
        actions={
          <Button variant="primary" icon={<FileSpreadsheet className="size-4" aria-hidden />} onClick={() => void runExport()} disabled={exportDisabled} loading={busy}>
            {t('exportExcel')}
          </Button>
        }
        className="mb-0!"
      />
      {stats && <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{stats}</div>}
      {filters}
      {children}
    </PageContainer>
  );
}

/** Loading / error gate shared by the four reports; renders `children` once the data is ready. */
export function ReportGate({ q, children }: { q: QualityData; children: (ready: QualityData & { company: NonNullable<QualityData['company']>; template: NonNullable<QualityData['template']> }) => ReactNode }) {
  const { t } = useTranslation('reports');
  if (q.error) return <PageContainer><ErrorState error={q.error} onRetry={q.refetch} /></PageContainer>;
  if (q.loading || !q.company || !q.template) {
    return (
      <PageContainer className="space-y-4">
        <div role="status" aria-busy aria-label={t('loading')} className="space-y-4">
          <Skeleton className="h-10 w-72" />
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-28 rounded-xl" />)}</div>
          <Skeleton className="h-96 w-full rounded-xl" />
        </div>
      </PageContainer>
    );
  }
  return <>{children({ ...q, company: q.company, template: q.template })}</>;
}

export const NoRows = () => {
  const { t } = useTranslation('reports');
  return <EmptyState compact title={t('noRowsTitle')} description={t('noRowsBody')} />;
};
