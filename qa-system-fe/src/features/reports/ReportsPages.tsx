import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowUpRight, CalendarClock, CircleAlert, ShieldAlert, Trophy, type LucideIcon } from 'lucide-react';
import { useCompanyId } from '@/app/auth';
import { PageContainer, useBreadcrumbs } from '@/app/layout';
import { ButtonLink, Card, NotFoundState, PageHeader, TONE_SOFT, cn, type ToneName } from '@/components/ui';
import { useQualityData } from '@/features/suppliers/useQualityData';
import { ExpiryReport } from './ExpiryReport';
import { IncompleteReport } from './IncompleteReport';
import { RankingReport } from './RankingReport';
import { RejectsReport } from './RejectsReport';
import { ReportGate } from './common';

export const REPORTS = [
  { key: 'rejects', icon: ShieldAlert, tone: 'danger' },
  { key: 'expiry', icon: CalendarClock, tone: 'warning' },
  { key: 'ranking', icon: Trophy, tone: 'success' },
  { key: 'incomplete', icon: CircleAlert, tone: 'info' },
] as const satisfies readonly { key: string; icon: LucideIcon; tone: ToneName }[];

export function ReportsIndexPage() {
  const { t } = useTranslation('reports');
  const companyId = useCompanyId();
  useBreadcrumbs([{ label: t('title') }]);
  return (
    <PageContainer>
      <PageHeader title={t('title')} description={t('description')} />
      <div className="grid gap-4 md:grid-cols-2">
        {REPORTS.map(({ key, icon: Icon, tone }) => (
          <Link key={key} to={`/c/${companyId}/reports/${key}`} className="group block rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
            <Card interactive className="h-full">
              <div className="flex items-start gap-4">
                <span className={cn('flex size-11 shrink-0 items-center justify-center rounded-xl border [&_svg]:size-5', TONE_SOFT[tone])} aria-hidden>
                  <Icon />
                </span>
                <div className="min-w-0 flex-1">
                  <h2 className="text-[15px] font-semibold tracking-tight text-fg">{t(`${key}.title`)}</h2>
                  <p className="mt-1 text-[13px] text-fg-subtle">{t(`${key}.summary`)}</p>
                </div>
                <ArrowUpRight className="size-4 text-fg-subtle transition-transform group-hover:translate-x-0.5 rtl:-scale-x-100" aria-hidden />
              </div>
            </Card>
          </Link>
        ))}
      </div>
    </PageContainer>
  );
}

export function ReportPage() {
  const { report } = useParams();
  const companyId = useCompanyId();
  const { t } = useTranslation('reports');
  const q = useQualityData();
  if (!REPORTS.some((r) => r.key === report)) {
    return (
      <PageContainer narrow>
        <NotFoundState actions={<ButtonLink to={`/c/${companyId}/reports`}>{t('backToReports')}</ButtonLink>} />
      </PageContainer>
    );
  }
  return (
    <ReportGate q={q}>
      {(ready) => {
        switch (report) {
          case 'rejects': return <RejectsReport q={ready} />;
          case 'expiry': return <ExpiryReport q={ready} />;
          case 'ranking': return <RankingReport q={ready} />;
          default: return <IncompleteReport q={ready} />;
        }
      }}
    </ReportGate>
  );
}
