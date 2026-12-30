import { TONE_VAR, type ToneName } from '../ui/tones';

export const AXIS = { fontSize: 12, fill: 'var(--fg-subtle)' } as const;
export const GRID = 'var(--line)';
export const SERIES_COLORS = ['var(--brand)', 'var(--info)', 'var(--warning)', 'var(--success)', 'var(--danger)', 'var(--neutral)'];
export const colorOf = (tone: ToneName | undefined, i: number): string => (tone ? TONE_VAR[tone] : SERIES_COLORS[i % SERIES_COLORS.length]!);

export function ChartTooltip({ active, payload, label }: { active?: boolean; payload?: { name?: string; value?: number | string; color?: string; fill?: string }[]; label?: string | number }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-line bg-surface px-3 py-2 text-xs shadow-pop">
      {label !== undefined && label !== '' && <p className="mb-1 font-medium text-fg">{label}</p>}
      {payload.map((p, i) => (
        <p key={i} className="tabular flex items-center gap-2 text-fg-muted">
          <span className="size-2 rounded-full" style={{ background: p.color ?? p.fill }} aria-hidden />
          <span>{p.name}</span>
          <span className="ms-auto ps-3 font-semibold text-fg">{p.value}</span>
        </p>
      ))}
    </div>
  );
}
