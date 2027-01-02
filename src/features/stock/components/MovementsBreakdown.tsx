import { useState } from 'react'
import { IN_COLOR, OUT_COLOR } from '@/components/analytics/chartTokens'
import { granularityForRange, toApiDateTime, toDateInputValue, type DateRange } from '@/components/analytics/dateRange'
import { formatNumber, formatPeriod } from '@/components/analytics/formatters'
import type { Granularity, TopProductsDirection, TopProductsMetric } from '@/components/analytics/types'
import { SmallSelect } from '@/components/SmallSelect'
import { RankedBars } from '@/components/summary/bars'
import { PairColumns, PairLegend, type PairPoint } from '@/components/summary/PairColumns'
import { SummaryCard } from '@/components/summary/SummaryCard'
import { daysOrWeeks } from '@/components/summary/weeks'
import { useMovementsOverTime } from '@/features/analytics/hooks/useMovementsOverTime'
import { useTopProducts } from '@/features/analytics/hooks/useTopProducts'
import { useApiQuery } from '@/data/useApiQuery'
import { usePlace } from '@/features/branches/usePlace'
import { formatMoney } from '@/features/selling/money'
import { salesReportApi } from '@/features/selling/sales/salesReportApi'
import type { SalesReport } from '@/features/selling/sales/types'

const SERIES = [
  { name: 'Came in', color: IN_COLOR },
  { name: 'Went out', color: OUT_COLOR },
]

/** The day, or the Monday or first of the month it falls in: how movements-over-time names its periods. */
function periodStart(day: string, granularity: Granularity): string {
  const at = new Date(`${day}T00:00:00`)
  if (granularity === 'week') at.setDate(at.getDate() - ((at.getDay() + 6) % 7))
  if (granularity === 'month') at.setDate(1)
  return toDateInputValue(at)
}

/**
 * The stock charts, moved here from the dashboard (owner, 2027-01-01): when it came in and went out, and what moved
 * most. Analytics, so the page only draws this for VIEW_ANALYTICS.
 */
export function MovementsBreakdown({ range, branchId, recordsSales }: { range: DateRange; branchId?: string; recordsSales: boolean }) {
  const [metric, setMetric] = useState<TopProductsMetric>('value')
  const [direction, setDirection] = useState<TopProductsDirection>('out')
  const params = { from: toApiDateTime(range.from), to: toApiDateTime(range.to), ...(branchId ? { branchId } : {}) }
  const granularity = granularityForRange(range.from, range.to)
  const time = useMovementsOverTime({ ...params, granularity })
  const top = useTopProducts({ ...params, by: metric, direction, limit: 8 })

  const place = usePlace()
  const daily = { from: params.from, to: params.to, groupBy: 'day' as const, ...(branchId ? { branchId } : {}) }
  const sales = useApiQuery<SalesReport>({
    queryKey: ['sales-report', 'by-day', daily, ...place.key],
    queryFn: () => salesReportApi.report(daily),
    fallbackError: "Couldn't load your sales.",
    enabled: recordsSales && place.ready,
  })

  // As the page's Stock out value adds it up: sales from the Sales report (paid, not cancelled), everything else that
  // left at what it cost.
  const ready = time.data && (!recordsSales || sales.data)
  const error = time.error ?? (recordsSales ? sales.error : null)
  const byPeriod = new Map((time.data ?? []).map((point) => [point.period, { first: point.inValue, second: recordsSales ? (point.otherOutCost ?? 0) : point.outValue }]))
  for (const row of recordsSales ? (sales.data?.rows ?? []) : []) {
    if (!row.key) continue
    const period = periodStart(row.key, granularity)
    const found = byPeriod.get(period)
    byPeriod.set(period, { first: found?.first ?? 0, second: (found?.second ?? 0) + row.totals.salesAmount })
  }

  const now = new Date()
  const until = range.to > now ? now : range.to
  const points: PairPoint[] =
    granularity === 'day'
      ? daysOrWeeks(byPeriod, range.from, until < range.from ? range.to : until)
      : [...byPeriod].sort(([a], [b]) => a.localeCompare(b)).map(([period, sums]) => ({ label: formatPeriod(period, granularity, true), ...sums }))
  const moved = points.some((point) => point.first > 0 || point.second > 0)
  const by = granularity === 'month' ? 'month by month' : granularity === 'day' && points.length > 0 && !points.some((point) => point.label.includes('–')) ? 'day by day' : 'week by week'

  const moving = (top.data ?? []).filter((row) => (metric === 'value' ? row.value : row.quantity) > 0)

  return (
    <>
      <SummaryCard title={`Came in and went out, ${by}`}>
        {error && !ready && <p className="text-sm text-danger-700">{error}</p>}
        {!ready && !error && <div className="h-48 animate-pulse rounded-md bg-neutral-100" />}
        {ready && !moved && <p className="text-sm text-neutral-600">Nothing with a price moved in these days.</p>}
        {ready && moved && (
          <div className="flex flex-col gap-3">
            <PairColumns points={points} first={SERIES[0]} second={SERIES[1]} caption={`Stock that came in and went out, ${by}`} />
            <PairLegend series={SERIES} />
          </div>
        )}
      </SummaryCard>
      <SummaryCard title="What moved most">
        <div className="mb-4 flex flex-wrap gap-2">
          <SmallSelect label="Rank by" value={metric} onChange={(value) => setMetric(value as TopProductsMetric)}>
            <option value="value">By value</option>
            <option value="quantity">By quantity</option>
          </SmallSelect>
          <SmallSelect label="Came in or went out" value={direction} onChange={(value) => setDirection(value as TopProductsDirection)}>
            <option value="out">Went out</option>
            <option value="in">Came in</option>
          </SmallSelect>
        </div>
        {top.error && !top.data && <p className="text-sm text-danger-700">{top.error}</p>}
        {top.data && moving.length === 0 && <p className="text-sm text-neutral-600">Nothing {metric === 'value' ? 'with a price ' : ''}{direction === 'in' ? 'came in' : 'went out'} in these days.</p>}
        <RankedBars
          bar={direction === 'in' ? 'bg-primary-500' : 'bg-accent-600'}
          rows={moving.map((row) => ({
            key: row.productId,
            label: row.name,
            value: metric === 'value' ? row.value : row.quantity,
            text: metric === 'value' ? formatMoney(row.value) : formatNumber(row.quantity),
          }))}
        />
      </SummaryCard>
    </>
  )
}
