import { useTranslation } from 'react-i18next';
import { Hammer } from 'lucide-react';
import { PageContainer } from '@/app/layout';
import { EmptyState } from '@/components/ui/States';
import { PageHeader } from '@/components/ui/PageHeader';

/** Shown until a feature area ships its `routes.tsx`. */
export function ComingSoon({ area }: { area: string }) {
  const { t } = useTranslation();
  const title = t(`nav.${area}`, { defaultValue: area });
  return (
    <PageContainer>
      <PageHeader title={title} />
      <EmptyState icon={<Hammer />} title={t('comingSoon.title')} description={t('comingSoon.body', { area: title })} />
    </PageContainer>
  );
}
