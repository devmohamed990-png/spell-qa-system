import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import type { ReactNode } from 'react';
import type { ToneName } from '../ui/tones';
import { ChartTooltip, colorOf } from './shared';

export interface DonutDatum {
  name: string;
  value: number;
  tone?: ToneName;
}
export interface DonutChartProps {
  data: DonutDatum[];
  centerLabel?: ReactNode;
  centerValue?: ReactNode;
  className?: string;
}
export function DonutChart({ data, centerLabel, centerValue, className }: DonutChartProps) {
  const total = data.reduce((s, d) => s + d.value, 0);
  return (
    <div className={`flex size-full items-center gap-4 ${className ?? ''}`}>
      <div className="relative aspect-square h-full max-w-[48%] shrink-0" role="img" aria-label={data.map((d) => `${d.name}: ${d.value}`).join(', ')}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={data} dataKey="value" nameKey="name" innerRadius="64%" outerRadius="92%" paddingAngle={data.length > 1 ? 2 : 0} stroke="var(--surface)" strokeWidth={2} isAnimationActive={false}>
              {data.map((d, i) => (
                <Cell key={d.name} fill={colorOf(d.tone, i)} />
              ))}
            </Pie>
            <Tooltip content={<ChartTooltip />} />
          </PieChart>
        </ResponsiveContainer>
        {/* the hole is 64% of the ring: keep the centre text inside it */}
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <div className="flex max-w-[52%] flex-col items-center text-center">
            <span className="tabular text-2xl font-semibold leading-none tracking-tight text-fg">{centerValue ?? total}</span>
            {centerLabel && <span className="mt-1 line-clamp-2 text-[11px] leading-tight text-fg-subtle">{centerLabel}</span>}
          </div>
        </div>
      </div>
      <ul className="min-w-0 flex-1 space-y-2 text-[13px]">
        {data.map((d, i) => (
          <li key={d.name} className="flex items-center gap-2">
            <span className="size-2.5 shrink-0 rounded-sm" style={{ background: colorOf(d.tone, i) }} aria-hidden />
            <span className="min-w-0 truncate text-fg-muted" title={d.name}>{d.name}</span>
            <span className="tabular ms-auto ps-3 font-semibold text-fg">{d.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
