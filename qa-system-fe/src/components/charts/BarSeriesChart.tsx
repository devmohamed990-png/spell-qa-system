import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { ToneName } from '../ui/tones';
import { AXIS, ChartTooltip, GRID, colorOf } from './shared';

export interface BarSeries {
  key: string;
  name: string;
  tone?: ToneName;
}
export interface BarSeriesChartProps {
  data: Record<string, string | number>[];
  xKey: string;
  series: BarSeries[];
  stacked?: boolean;
  /** horizontal bars (categories on the vertical axis) */
  horizontal?: boolean;
  yDomain?: [number, number];
}
export function BarSeriesChart({ data, xKey, series, stacked, horizontal, yDomain }: BarSeriesChartProps) {
  const rtl = typeof document !== 'undefined' && document.documentElement.dir === 'rtl';
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} layout={horizontal ? 'vertical' : 'horizontal'} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} barCategoryGap="28%">
        <CartesianGrid stroke={GRID} strokeDasharray="3 3" vertical={!!horizontal} horizontal={!horizontal} />
        {horizontal ? (
          <>
            <XAxis type="number" tick={AXIS} axisLine={false} tickLine={false} domain={yDomain} reversed={rtl} />
            <YAxis type="category" dataKey={xKey} tick={AXIS} axisLine={false} tickLine={false} width={96} orientation={rtl ? 'right' : 'left'} />
          </>
        ) : (
          <>
            <XAxis dataKey={xKey} tick={AXIS} axisLine={{ stroke: GRID }} tickLine={false} reversed={rtl} />
            <YAxis tick={AXIS} axisLine={false} tickLine={false} width={36} domain={yDomain} orientation={rtl ? 'right' : 'left'} allowDecimals={false} />
          </>
        )}
        <Tooltip content={<ChartTooltip />} cursor={{ fill: 'var(--sunken)', opacity: 0.6 }} />
        {series.length > 1 && <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} />}
        {series.map((s, i) => (
          <Bar key={s.key} dataKey={s.key} name={s.name} stackId={stacked ? 'a' : undefined} fill={colorOf(s.tone, i)} radius={stacked ? 0 : [4, 4, 0, 0]} maxBarSize={36} isAnimationActive={false} />
        ))}
      </BarChart>
    </ResponsiveContainer>
  );
}
