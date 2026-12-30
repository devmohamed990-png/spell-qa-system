import type { ReactNode } from 'react';
import { Check } from 'lucide-react';
import { cn } from './cn';

export interface StepperProps {
  steps: { key: string; label: ReactNode; description?: ReactNode }[];
  /** zero-based */
  current: number;
  onStepClick?: (index: number) => void;
  className?: string;
}
export function Stepper({ steps, current, onStepClick, className }: StepperProps) {
  return (
    <ol className={cn('flex items-center gap-2', className)} aria-label="Progress">
      {steps.map((s, i) => {
        const done = i < current;
        const active = i === current;
        const clickable = !!onStepClick && i <= current;
        const inner = (
          <>
            <span
              className={cn(
                'tabular flex size-7 shrink-0 items-center justify-center rounded-full border text-xs font-semibold transition-colors',
                done && 'border-brand bg-brand text-brand-on',
                active && 'border-brand bg-brand-soft text-brand-ink ring-4 ring-brand/15',
                !done && !active && 'border-line-strong bg-surface text-fg-subtle',
              )}
            >
              {done ? <Check className="size-3.5" strokeWidth={3} aria-hidden /> : i + 1}
            </span>
            <span className="hidden min-w-0 text-start sm:block">
              <span className={cn('block truncate text-[13px] font-medium', active ? 'text-fg' : 'text-fg-muted')}>{s.label}</span>
              {s.description && <span className="block truncate text-xs text-fg-subtle">{s.description}</span>}
            </span>
          </>
        );
        return (
          <li key={s.key} className={cn('flex items-center gap-2', i < steps.length - 1 && 'flex-1')} aria-current={active ? 'step' : undefined}>
            {clickable ? (
              <button type="button" onClick={() => onStepClick?.(i)} className="flex items-center gap-2.5 rounded-lg">
                {inner}
              </button>
            ) : (
              <div className="flex items-center gap-2.5">{inner}</div>
            )}
            {i < steps.length - 1 && <span aria-hidden className={cn('h-px min-w-4 flex-1', done ? 'bg-brand' : 'bg-line-strong')} />}
          </li>
        );
      })}
    </ol>
  );
}
