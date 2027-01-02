import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { AXIS_LINE, GRIDLINE, TICK_TEXT } from '@/components/analytics/chartTokens'
import { formatMoneyCompact } from '@/utils/money'
import { formatMoney } from '@/features/selling/money'

export interface PairPoint {
  /** Under the columns: "1pm", "8–14". */
  label: string
  first: number
  second: number
}

export interface PairSeries {
  name: string
  color: string
}

/** Two columns side by side for each hour, day or week: today against last Thursday, came in against went out. */
export function PairColumns({ points, first, second, caption, height = 190 }: { points: PairPoint[]; first: PairSeries; second: PairSeries; caption: string; height?: number }) {
  return (
    <figure>
      <div aria-hidden="true">
        <ResponsiveContainer width="100%" height={height}>
          <BarChart data={points} margin={{ top: 8, right: 0, left: 0, bottom: 0 }} barGap={2} barCategoryGap="20%" accessibilityLayer={false}>
            <CartesianGrid stroke={GRIDLINE} vertical={false} />
            <XAxis dataKey="label" interval="preserveStartEnd" minTickGap={8} tick={{ fontSize: 12, fill: TICK_TEXT }} axisLine={{ stroke: AXIS_LINE }} tickLine={false} />
            <YAxis tickFormatter={(value: number) => formatMoneyCompact(value)} tickCount={3} tick={{ fontSize: 12, fill: TICK_TEXT }} axisLine={false} tickLine={false} width={52} />
            <Tooltip cursor={{ fill: 'rgba(59,130,246,0.08)' }} content={<PairTooltip />} />
            <Bar dataKey="first" name={first.name} fill={first.color} radius={[4, 4, 0, 0]} maxBarSize={22} isAnimationActive={false} />
            <Bar dataKey="second" name={second.name} fill={second.color} radius={[4, 4, 0, 0]} maxBarSize={22} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <figcaption className="sr-only">
        <table>
          <caption>{caption}</caption>
          <thead>
            <tr>
              <th scope="col">When</th>
              <th scope="col">{first.name}</th>
              <th scope="col">{second.name}</th>
            </tr>
          </thead>
          <tbody>
            {points.map((point) => (
              <tr key={point.label}>
                <th scope="row">{point.label}</th>
                <td>{formatMoney(point.first)}</td>
                <td>{formatMoney(point.second)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </figcaption>
    </figure>
  )
}

function PairTooltip({ active, payload, label }: { active?: boolean; payload?: { dataKey: string; name: string; value: number; color: string }[]; label?: string }) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm shadow-lg">
      <p className="text-xs font-medium text-neutral-500">{label}</p>
      {payload.map((entry) => (
        <p key={entry.dataKey} className="mt-1 flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: entry.color }} />
          <span className="text-neutral-600">{entry.name}</span>
          <span className="ml-auto font-semibold text-neutral-900 tabular-nums">{formatMoney(entry.value)}</span>
        </p>
      ))}
    </div>
  )
}

export function PairLegend({ series }: { series: PairSeries[] }) {
  return (
    <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-neutral-700">
      {series.map((one) => (
        <span key={one.name} className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: one.color }} aria-hidden="true" />
          {one.name}
        </span>
      ))}
    </p>
  )
}
