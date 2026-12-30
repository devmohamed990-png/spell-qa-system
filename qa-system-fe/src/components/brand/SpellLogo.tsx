import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/components/ui/cn';

export interface SpellMarkProps {
  /** Pixel size (square). */
  size?: number;
  /** Accessible name. Without it the mark is decorative (aria-hidden). */
  title?: string;
  className?: string;
  /** Soft brand glow for large contexts (login, picker). */
  glow?: boolean;
}

/** The Spell mark (rounded square, blue-to-cyan gradient, white "S" and a dot). Geometry and colours are fixed. */
export function SpellMark({ size = 32, title, className, glow }: SpellMarkProps) {
  const gid = `spell-bg-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="147 147 730 730"
      width={size}
      height={size}
      className={cn('shrink-0', glow && 'spell-glow', className)}
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      focusable="false"
    >
      <defs>
        <linearGradient id={gid} x1="170" y1="160" x2="860" y2="870" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#1E44D6" />
          <stop offset="0.5" stopColor="#1680D6" />
          <stop offset="1" stopColor="#0AB8D2" />
        </linearGradient>
      </defs>
      <rect x="147" y="147" width="730" height="730" rx="186" fill={`url(#${gid})`} />
      <path
        d="M632 391C592 358 548 343 512 343C442 343 385 377 385 436C385 497 452 516 512 529C590 546 635 572 635 631C635 691 580 721 512 721C450 721 405 700 373 669"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="48"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="698" cy="341" r="46" fill="#E6F1FC" />
    </svg>
  );
}

export type LogoSize = 'sm' | 'md' | 'lg';
const SCALE: Record<LogoSize, { mark: number; word: number; product: number; tag: number }> = {
  sm: { mark: 32, word: 17, product: 15, tag: 11 },
  md: { mark: 40, word: 23, product: 16, tag: 11 },
  lg: { mark: 56, word: 32, product: 21, tag: 12 },
};

export interface SpellLogoProps {
  size?: LogoSize;
  variant?: 'full' | 'mark';
  /** Show the tagline under the lockup (large contexts). */
  tagline?: boolean;
  /** Brand glow behind the mark (large contexts only). */
  glow?: boolean;
  /** Use the lighter gradient and muted tones for dark surfaces (login brand panel). */
  onDark?: boolean;
  /** Sits on the sidebar: follows the sidebar tokens in every theme. */
  onNav?: boolean;
  /** Text only (used under a separate large mark). */
  hideMark?: boolean;
  /** Short product name ("QA") regardless of width, for tight bars. */
  short?: boolean;
  className?: string;
}

/**
 * Lockup: [mark] Spell | QA System (+ tagline). Mirrors in RTL (the mark sits at the start); "Spell" stays LTR.
 * Below 360px the product name shortens to "QA". The text block is centred on the mark; the tagline lines up with "Spell".
 */
export function SpellLogo({ size = 'md', variant = 'full', tagline, glow, onDark, onNav, hideMark, short, className }: SpellLogoProps) {
  const { t } = useTranslation();
  const k = SCALE[size];
  if (variant === 'mark') return <SpellMark size={k.mark} title={t('brand.full')} glow={glow} className={className} />;
  const grad = onNav ? 'logo-gradient-text-nav' : onDark ? 'logo-gradient-text-light' : 'logo-gradient-text';
  return (
    <span className={cn('inline-flex min-w-0 max-w-full items-center gap-3.5', className)} data-testid="spell-logo">
      {!hideMark && <SpellMark size={k.mark} glow={glow} className="shadow-[0_1px_2px_rgb(10_20_60/0.25)] rounded-[22%]" />}
      <span className="flex min-w-0 flex-col justify-center gap-1.5">
        <span className="flex min-w-0 items-center gap-3 whitespace-nowrap leading-none">
          <span dir="ltr" className={cn("font-['Inter',ui-sans-serif,system-ui,sans-serif] font-bold tracking-[-0.02em]", onNav && 'text-nav-strong')} style={{ fontSize: k.word }}>Spell</span>
          <span aria-hidden className="logo-divider shrink-0 rounded-full" style={{ width: 1.5, height: k.word * 0.9 }} />
          <span className={cn('min-w-0 truncate pb-0.5 font-medium leading-[1.3]', grad)} style={{ fontSize: k.product }}>
            {short ? (
              t('brand.productShort')
            ) : (
              <>
                <span className="hidden min-[360px]:inline">{t('brand.product')}</span>
                <span className="min-[360px]:hidden">{t('brand.productShort')}</span>
              </>
            )}
          </span>
        </span>
        {tagline && (
          <span
            className={cn('truncate font-medium uppercase leading-none tracking-[0.12em] rtl:normal-case rtl:tracking-normal', onNav || onDark ? 'text-nav-muted' : 'text-fg-subtle')}
            style={{ fontSize: k.tag }}
          >
            {t('app.tagline')}
          </span>
        )}
      </span>
    </span>
  );
}
