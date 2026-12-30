import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { BarSeries } from './BarSeriesChart';
import { AXIS, ChartTooltip, GRID, colorOf } from './shared';

export interface TrendChartProps {
  data: Record<string, string | number | null>[];
  xKey: string;
  series: BarSeries[];
  yDomain?: [number, number];
  /** data key holding the full label shown in the tooltip (when the axis label is shortened) */
  fullLabelKey?: string;
  /** tilt the x labels (degrees, e.g. -30) when they are long */
  tickAngle?: number;
  /** clicking a point reports its data row */
  onPointClick?: (row: Record<string, string | number | null>) => void;
}
export function TrendChart({ data, xKey, series, yDomain = [0, 100], fullLabelKey, tickAngle, onPointClick }: TrendChartProps) {
  const rtl = typeof document !== 'undefined' && document.documentElement.dir === 'rtl';
  return (
    <ResponsiveContainer width="100%" height="100%">
      <LineChart
        data={data}
        margin={{ top: 8, bottom: tickAngle ? 8 : 0, left: tickAngle && !rtl ? 52 : 0, right: tickAngle && rtl ? 52 : 8 }}
        style={onPointClick ? { cursor: 'pointer' } : undefined}
        onClick={onPointClick ? (st) => { const i = Number(st?.activeTooltipIndex); if (Number.isFinite(i) && data[i]) onPointClick(data[i]!); } : undefined}
      >
        <CartesianGrid stroke={GRID} strokeDasharray="3 3" vertical={false} />
        <XAxis
          dataKey={xKey}
          tick={AXIS}
          axisLine={{ stroke: GRID }}
          tickLine={false}
          reversed={rtl}
          interval={tickAngle ? 0 : 'preserveEnd'}
          {...(tickAngle ? { angle: tickAngle, textAnchor: rtl ? 'start' : 'end', height: 78 } : {})}
        />
        <YAxis tick={AXIS} axisLine={false} tickLine={false} width={36} domain={yDomain} orientation={rtl ? 'right' : 'left'} />
        <Tooltip content={(tp) => <ChartTooltip active={tp.active} payload={tp.payload as never} label={fullLabelKey ? String((tp.payload?.[0]?.payload as Record<string, unknown> | undefined)?.[fullLabelKey] ?? tp.label) : tp.label} />} />
        {series.length > 1 && <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, paddingTop: tickAngle ? 10 : 0 }} />}
        {series.map((s, i) => (
          <Line key={s.key} dataKey={s.key} name={s.name} type="monotone" stroke={colorOf(s.tone, i)} strokeWidth={2.25} dot={{ r: 3, strokeWidth: 2, fill: 'var(--surface)' }} activeDot={{ r: 5 }} connectNulls isAnimationActive={false} />
        ))}
      </LineChart>
    </ResponsiveContainer>
  );
}
