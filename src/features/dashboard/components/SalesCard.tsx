import { PairColumns, PairLegend } from '@/components/summary/PairColumns'
import { CardLink, SummaryCard } from '@/components/summary/SummaryCard'
import { DateRangeControl } from '@/components/analytics/DateRangeControl'
import { resolvePresetRange, withDates, type DateRange } from '@/components/analytics/dateRange'
import { formatDateRange } from '@/components/analytics/formatters'
import type { useSalesPace } from '@/features/selling/sales/useSalesPace'
import { formatMoney } from '@/features/selling/money'

const PERIODS: { value: 'today' | 'thisWeek' | 'thisMonth'; label: string }[] = [
  { value: 'today', label: 'Today' },
  { value: 'thisWeek', label: 'This week' },
  { value: 'thisMonth', label: 'This month' },
]

const NOW = '#1f56d1' // primary-600
const BEFORE = '#cbd0d8' // neutral-300

/** How selling is going (owner, 2027-01-01): so far, against the same stretch before; or any dates
 * (owner, 2027-01-02), which the other money cards then follow. Only for VIEW_ANALYTICS. */
export function SalesCard({ range, onRange, pace }: { range: DateRange; onRange: (range: DateRange) => void; pace: ReturnType<typeof useSalesPace> }) {
  const data = pace.data
  const period = PERIODS.find((one) => one.value === range.preset)
  const days = formatDateRange(range.from, range.to)
  const totals = data?.totals
  const profit = totals && (totals.profitKnownSalesAmount ?? 0) > 0 && totals.grossProfit != null ? `${formatMoney(totals.grossProfit)} profit` : null
  const best = data?.points.reduce<(typeof data.points)[number] | null>((top, point) => (point.second > (top?.second ?? 0) ? point : top), null)
  const series = data && [
    { name: period?.label ?? days, color: NOW },
    { name: data.previousName, color: BEFORE },
  ]
  return (
    <SummaryCard
      title="Sales"
      aside={
        <div role="group" aria-label="Sales for" className="flex rounded-md border border-neutral-200 bg-neutral-50 p-0.5">
          {PERIODS.map((one) => (
            <button
              key={one.value}
              type="button"
              aria-pressed={range.preset === one.value}
              onClick={() => onRange({ preset: one.value, ...resolvePresetRange(one.value) })}
              className={`min-h-9 rounded-sm px-2 text-[13px] font-medium whitespace-nowrap focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:outline-none sm:px-3 ${
                range.preset === one.value ? 'bg-white text-neutral-900 shadow-sm' : 'text-neutral-600 hover:text-neutral-900'
              }`}
            >
              {one.label}
            </button>
          ))}
          <DateRangeControl segment={{ label: 'Custom', on: !period }} presets={['lastMonth', 'thisQuarter']} value={range} onChange={onRange} />
        </div>
      }
    >
      {pace.error && !data && <p className="text-sm text-danger-700">{pace.error}</p>}
      {!data && !pace.error && <div className="h-64 animate-pulse rounded-md bg-neutral-100" />}
      {data && totals && (
        <>
          <p className="text-4xl font-semibold text-neutral-900 tabular-nums" data-sales-today={range.preset === 'today' ? '' : undefined} data-sales-so-far>
            {formatMoney(totals.salesAmount)}
          </p>
          <p className="mt-1 text-sm text-neutral-600 tabular-nums">
            {!period && `${days} · `}
            {totals.saleCount} {totals.saleCount === 1 ? 'sale' : 'sales'}
            {profit && ` · ${profit}`}
            {data.comparison && (
              <>
                {' · '}
                <span className={data.up ? 'font-semibold text-accent-700' : 'font-medium text-neutral-800'}>{data.comparison}</span>
              </>
            )}
          </p>
          {data.points.length > 0 ? (
            <div className="mt-3">
              {best && (
                <p className="mb-2 text-[13px] text-neutral-600 tabular-nums">
                  {period ? 'Best so far' : 'Best'}, {/^\d+$/.test(best.label) ? `${best.label} ${range.from.toLocaleDateString(undefined, { month: 'short' })}` : best.label}: {formatMoney(best.second)}
                  {best.first > 0 && ` · ${data.previousName} ${formatMoney(best.first)}`}
                </p>
              )}
              <PairColumns points={data.points} first={series![1]} second={series![0]} caption={`Sales, ${series![0].name} and ${series![1].name}`} />
            </div>
          ) : (
            <p className="mt-4 rounded-md bg-neutral-50 px-4 py-6 text-center text-sm text-neutral-600">{period ? 'Sales you record show here through the day.' : 'Nothing sold on these dates.'}</p>
          )}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            {data.points.length > 0 ? <PairLegend series={series!} /> : <span />}
            <CardLink to={withDates('/app/sales', range)} label="Open Sales" />
          </div>
        </>
      )}
    </SummaryCard>
  )
}
