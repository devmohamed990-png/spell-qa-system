import type { Tone } from '@/domain/schemas';

export type ToneName = Tone | 'info' | 'brand';

/** Static class strings so Tailwind can see them. Tones map from template `tone`. */
export const TONE_SOFT: Record<ToneName, string> = {
  success: 'bg-success-soft text-success-ink border-success-line',
  danger: 'bg-danger-soft text-danger-ink border-danger-line',
  warning: 'bg-warning-soft text-warning-ink border-warning-line',
  info: 'bg-info-soft text-info-ink border-info-line',
  neutral: 'bg-neutral-soft text-neutral-ink border-neutral-line',
  brand: 'bg-brand-soft text-brand-ink border-brand-soft-line',
};
export const TONE_DOT: Record<ToneName, string> = {
  success: 'bg-success',
  danger: 'bg-danger',
  warning: 'bg-warning',
  info: 'bg-info',
  neutral: 'bg-neutral',
  brand: 'bg-brand',
};
export const TONE_TEXT: Record<ToneName, string> = {
  success: 'text-success-ink',
  danger: 'text-danger-ink',
  warning: 'text-warning-ink',
  info: 'text-info-ink',
  neutral: 'text-neutral-ink',
  brand: 'text-brand-ink',
};
export const TONE_VAR: Record<ToneName, string> = {
  success: 'var(--success)',
  danger: 'var(--danger)',
  warning: 'var(--warning)',
  info: 'var(--info)',
  neutral: 'var(--neutral)',
  brand: 'var(--brand)',
};
