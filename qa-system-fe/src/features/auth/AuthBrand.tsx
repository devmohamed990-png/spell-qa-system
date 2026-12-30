import { useTranslation } from 'react-i18next';
import { Languages } from 'lucide-react';
import { SpellLogo, SpellMark, type LogoSize } from '@/components/brand/SpellLogo';
import { setLanguage, useLang } from '@/i18n';

export function LanguageSwitch() {
  const lang = useLang();
  return (
    <button
      type="button"
      onClick={() => void setLanguage(lang === 'en' ? 'ar' : 'en')}
      className="inline-flex items-center gap-2 rounded-lg border border-line-strong bg-surface px-3 py-1.5 text-[13px] font-medium text-fg-muted shadow-xs hover:text-fg"
    >
      <Languages className="size-4" aria-hidden />
      {lang === 'en' ? 'العربية' : 'English'}
    </button>
  );
}

export function BrandMark({ className = '', size = 'md', tagline, glow, onDark }: { className?: string; size?: LogoSize; tagline?: boolean; glow?: boolean; onDark?: boolean }) {
  return <SpellLogo size={size} tagline={tagline} glow={glow} onDark={onDark} className={className} />;
}

/** Login brand panel hero: large mark with halo on top, then "Spell | QA System" and the tagline. Start-aligned. */
export function HeroLockup() {
  const { t } = useTranslation();
  return (
    <div data-testid="hero-lockup" className="flex flex-col items-start gap-6 text-white">
      <div className="relative">
        <span aria-hidden className="pointer-events-none absolute start-1/2 top-1/2 size-[220px] -translate-y-1/2 rounded-full opacity-25 blur-3xl ltr:-translate-x-1/2 rtl:translate-x-1/2 xl:size-[220px]" style={{ backgroundImage: 'linear-gradient(135deg, #1E44D6, #0AB8D2)' }} />
        <SpellMark size={88} glow title={t('brand.full')} className="hero-mark relative size-[72px] xl:size-[88px]" />
      </div>
      <div className="hero-text flex flex-col gap-2" style={{ ['--i' as string]: 0 }}>
        <div className="flex items-center gap-4 whitespace-nowrap leading-none">
          <span dir="ltr" className="font-['Inter',ui-sans-serif,system-ui,sans-serif] text-[40px] font-bold tracking-[-0.02em]">Spell</span>
          <span aria-hidden className="logo-divider h-9 w-[1.5px] shrink-0 rounded-full" />
          <span className="logo-gradient-text-light pb-1 text-[32px] font-medium leading-[1.3]">{t('brand.product')}</span>
        </div>
        <span className="text-xs font-medium uppercase leading-none tracking-[0.12em] text-[#9db0d8] rtl:normal-case rtl:tracking-normal">{t('app.tagline')}</span>
      </div>
    </div>
  );
}
