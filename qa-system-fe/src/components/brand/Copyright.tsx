import { useTranslation } from 'react-i18next';
import { cn } from '@/components/ui/cn';

/** "© <year> Spell Software. All rights reserved." Small muted text; the Arabic text isolates the Latin part (LRI/PDI). */
export function Copyright({ className, nav }: { className?: string; nav?: boolean }) {
  const { t } = useTranslation();
  return (
    <p data-testid="copyright" className={cn('text-xs', nav ? 'text-nav-muted' : 'text-fg-subtle', className)}>
      {t('brand.copyright', { year: new Date().getFullYear() })}
    </p>
  );
}
