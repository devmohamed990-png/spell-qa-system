import { useTranslation } from 'react-i18next';
import { useDemo as useDemoQuery } from '@/data/hooks';

export interface DemoInfo {
  demo: boolean;
  username?: string;
  password?: string;
}
export const DEMO_USERNAME = 'demo';

/** Demo mode and the public demo credentials (D-33/D-34). Any error means "not a demo". */
export function useDemo(): DemoInfo {
  const q = useDemoQuery();
  return q.isError || !q.data ? { demo: false } : q.data;
}

/** True for the shared demo account, whose password cannot be changed (D-34). */
export const isDemoUser = (user: { username: string } | null | undefined): boolean => user?.username === DEMO_USERNAME;

/** Slim "Demo" badge shown next to the lockup when the server runs in demo mode. */
export function DemoBadge({ className = '' }: { className?: string }) {
  const { t } = useTranslation();
  const { demo } = useDemo();
  if (!demo) return null;
  return (
    <span data-testid="demo-badge" className={`inline-flex items-center rounded-full border border-brand-soft-line bg-brand-soft px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-brand-ink ${className}`}>
      {t('demo.badge')}
    </span>
  );
}
