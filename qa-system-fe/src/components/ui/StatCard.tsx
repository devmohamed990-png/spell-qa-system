import type { ReactNode } from 'react';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { cn } from './cn';
import { TONE_SOFT, type ToneName } from './tones';

export interface StatCardProps {
  label: ReactNode;
  value: ReactNode;
  hint?: ReactNode;
  icon?: ReactNode;
  tone?: ToneName;
  /** positive = up arrow, negative = down arrow (formatted by the caller) */
  delta?: { value: string; direction: 'up' | 'down'; good?: boolean };
  loading?: boolean;
  className?: string;
}
export function StatCard({ label, value, hint, icon, tone = 'brand', delta, loading, className }: StatCardProps) {
  return (
    <div className={cn('group relative overflow-hidden rounded-xl border border-line bg-surface p-5 shadow-card', className)}>
      <div className="flex items-start justify-between gap-3">
        <p className="text-[13px] font-medium text-fg-muted">{label}</p>
        {icon && (
          <span className={cn('flex size-8 shrink-0 items-center justify-center rounded-lg border [&_svg]:size-4', TONE_SOFT[tone])} aria-hidden>
            {icon}
          </span>
        )}
      </div>
      {loading ? (
        <div className="skeleton mt-3 h-8 w-24 rounded-md" />
      ) : (
        <p className="tabular mt-2 text-[28px] font-semibold leading-9 tracking-tight text-fg">{value}</p>
      )}
      {(hint || delta) && (
        <div className="mt-1 flex items-center gap-2 text-xs text-fg-subtle">
          {delta && (
            <span
              className={cn(
                'tabular inline-flex items-center gap-0.5 font-medium',
                delta.good === undefined ? 'text-fg-muted' : delta.good ? 'text-success-ink' : 'text-danger-ink',
              )}
            >
              {delta.direction === 'up' ? <ArrowUp className="size-3" aria-hidden /> : <ArrowDown className="size-3" aria-hidden />}
              {delta.value}
            </span>
          )}
          {hint && <span>{hint}</span>}
        </div>
      )}
    </div>
  );
}

export function StatGrid({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('grid gap-4 sm:grid-cols-2 xl:grid-cols-4', className)}>{children}</div>;
}
