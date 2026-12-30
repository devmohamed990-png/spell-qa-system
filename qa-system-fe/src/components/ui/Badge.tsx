import type { ReactNode } from 'react';
import type { TemplateBand, TemplateDecision } from '@/domain/schemas';
import { useLocalText } from '@/i18n';
import { cn } from './cn';
import { TONE_DOT, TONE_SOFT, type ToneName } from './tones';

export interface BadgeProps {
  tone?: ToneName;
  dot?: boolean;
  size?: 'sm' | 'md';
  className?: string;
  children: ReactNode;
}
export function Badge({ tone = 'neutral', dot = true, size = 'md', className, children }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border font-medium leading-none',
        size === 'sm' ? 'px-2 py-1 text-[11px]' : 'px-2.5 py-1.5 text-xs',
        TONE_SOFT[tone],
        className,
      )}
    >
      {dot && <span aria-hidden className={cn('size-1.5 rounded-full', TONE_DOT[tone])} />}
      {children}
    </span>
  );
}

/** Consignment decision (company template decision: label + tone). */
export function DecisionBadge({ decision, size }: { decision: Pick<TemplateDecision, 'label' | 'tone'> | undefined; size?: 'sm' | 'md' }) {
  const lt = useLocalText();
  if (!decision) return <Badge tone="neutral" size={size}>-</Badge>;
  return (
    <Badge tone={decision.tone} size={size}>
      {lt(decision.label)}
    </Badge>
  );
}

/** Supplier performance band (company template band: label + tone). */
export function BandBadge({ band, size }: { band: Pick<TemplateBand, 'label' | 'tone'> | undefined; size?: 'sm' | 'md' }) {
  const lt = useLocalText();
  if (!band) return <Badge tone="neutral" size={size}>-</Badge>;
  return (
    <Badge tone={band.tone} size={size}>
      {lt(band.label)}
    </Badge>
  );
}
