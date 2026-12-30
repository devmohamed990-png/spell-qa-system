import { cn } from './cn';
import { TONE_TEXT, TONE_VAR, type ToneName } from './tones';

export interface ScoreRingProps {
  /** 0..100 (clamped) */
  value: number;
  tone?: ToneName;
  size?: number;
  stroke?: number;
  label?: string;
  /** Hide the number in the centre. */
  hideValue?: boolean;
  suffix?: string;
  className?: string;
}
export function ScoreRing({ value, tone = 'brand', size = 96, stroke = 9, label, hideValue, suffix = '%', className }: ScoreRingProps) {
  const v = Number.isFinite(value) ? Math.min(100, Math.max(0, value)) : 0;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const shown = Number.isInteger(v) ? String(v) : v.toFixed(1);
  return (
    <div
      className={cn('relative inline-flex shrink-0 items-center justify-center', className)}
      style={{ width: size, height: size }}
      role="meter"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={v}
      aria-label={label ?? 'Score'}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--sunken)" strokeWidth={stroke} />
        <circle
          data-testid="score-ring-arc"
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={TONE_VAR[tone]}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - v / 100)}
          className="transition-[stroke-dashoffset] duration-700 ease-out"
        />
      </svg>
      {!hideValue && (
        <span className={cn('tabular absolute inset-0 flex items-center justify-center font-semibold tracking-tight', TONE_TEXT[tone])} style={{ fontSize: size * 0.26 }}>
          {shown}
          <span className="ms-px text-[0.55em] font-medium opacity-70">{suffix}</span>
        </span>
      )}
    </div>
  );
}

export interface CompletenessMeterProps {
  /** scored criteria */
  done: number;
  total: number;
  label?: string;
  className?: string;
}
export function CompletenessMeter({ done, total, label, className }: CompletenessMeterProps) {
  const pct = total > 0 ? Math.round((done / total) * 100) : 0;
  const tone: ToneName = pct === 100 ? 'success' : pct === 0 ? 'neutral' : 'warning';
  return (
    <div className={cn('flex items-center gap-2', className)}>
      <div
        className="h-1.5 w-20 overflow-hidden rounded-full bg-sunken"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={done}
        aria-label={label ?? 'Completeness'}
      >
        <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${pct}%`, background: TONE_VAR[tone] }} />
      </div>
      <span className="tabular text-xs text-fg-muted">
        {done}/{total}
      </span>
    </div>
  );
}
