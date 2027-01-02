import { api } from '@/api/client'
import { IN_COLOR, OUT_COLOR } from '@/components/analytics/chartTokens'
import { DateRangeControl } from '@/components/analytics/DateRangeControl'
import { toDateInputValue, withDates, type DateRange } from '@/components/analytics/dateRange'
import { formatDateRange } from '@/components/analytics/formatters'
import { PartsBar, PartsList, RankedBars } from '@/components/summary/bars'
import { PairColumns, PairLegend } from '@/components/summary/PairColumns'
import { SummaryCard } from '@/components/summary/SummaryCard'
import { daysOrWeeks } from '@/components/summary/weeks'
import { useApiQuery } from '@/data/useApiQuery'
import { usePlace } from '@/features/branches/usePlace'
import { viewingAreaParams, viewingBranchId } from '@/features/branches/viewingBranch'
import { WholeCompanyNote } from '@/features/dashboard/components/ProfitCard'
import type { ExpenseReport } from '@/features/expenses/expensesApi'
import { formatNumber } from '@/features/products/unitCopy'
import { formatMoney } from '@/features/selling/money'

interface StockUse {
  cameIn: number
  used: number
  cameInNoCost: number
  usedNoCost: number
  days: { day: string; cameIn: number; used: number }[]
  mostUsed: { productId: string; name: string; cost: number }[]
}

const SERIES = [
  { name: 'Came in', color: IN_COLOR },
  { name: 'Used', color: OUT_COLOR },
]

/** Stock in and out at cost this month, and last month's up to the same date, or on the dates picked and as many days
 * before: a company that records no sales. */
export function useStockUse(range: DateRange, enabled: boolean) {
  const place = usePlace()
  return useApiQuery<{ month: StockUse; usedBefore: number }>({
    queryKey: ['analytics', 'stock-use', range.preset, toDateInputValue(range.from), toDateInputValue(range.to), toDateInputValue(new Date()), ...place.key],
    queryFn: async () => {
      const now = new Date()
      const ask = (from: Date, to: Date) =>
        api
          .get<StockUse>('/api/analytics/stock-use', { params: { from: from.toISOString(), to: to.toISOString(), branchId: viewingBranchId(), ...viewingAreaParams() } })
          .then((r) => r.data)
      const end = range.to > now && range.from <= now ? now : range.to
      const before = comparedWith(range, end)
      const [month, last] = await Promise.all([ask(range.from, end), ask(before.from, before.to)])
      return { month, usedBefore: last.used }
    },
    fallbackError: "Couldn't load what came in and was used.",
    enabled: enabled && place.ready,
  })
}

type Use = ReturnType<typeof useStockUse>

/** What a card's name ends with: the dates themselves are on the picker, or under the figure. */
function ofThese(range: DateRange): string {
  return range.preset === 'thisMonth' ? ' this month' : ''
}

/** This month is set against last month up to the same date; any other dates against as many days just before them. */
function comparedWith(range: DateRange, end: Date): { from: Date; to: Date; name: string } {
  if (range.preset === 'thisMonth') {
    const from = new Date(end.getFullYear(), end.getMonth() - 1, 1)
    const to = new Date(end)
    to.setFullYear(from.getFullYear(), from.getMonth(), Math.min(end.getDate(), new Date(end.getFullYear(), end.getMonth(), 0).getDate()))
    return { from, to, name: `${from.toLocaleDateString(undefined, { month: 'long' })} by this date` }
  }
  const days = Math.round((Date.UTC(end.getFullYear(), end.getMonth(), end.getDate()) - Date.UTC(range.from.getFullYear(), range.from.getMonth(), range.from.getDate())) / 86_400_000) + 1
  const back = (date: Date) => {
    const at = new Date(date)
    at.setDate(at.getDate() - days)
    return at
  }
  return { from: back(range.from), to: back(end), name: days === 1 ? 'the day before' : `the ${days} days before` }
}

export function StockInOutCard({ use, seesMovements, range, onRange }: { use: Use; seesMovements: boolean; range: DateRange; onRange: (range: DateRange) => void }) {
  const data = use.data
  const now = new Date()
  const end = range.to > now && range.from <= now ? now : range.to
  const month = data?.month
  const change = data && data.usedBefore > 0 ? Math.round(((data.month.used - data.usedBefore) / data.usedBefore) * 100) : null
  const before = comparedWith(range, end).name
  const noCost = month ? month.cameInNoCost + month.usedNoCost : 0
  return (
    <SummaryCard
      title={`Stock in and out${ofThese(range)}`}
      aside={<DateRangeControl small align="end" value={range} onChange={onRange} />}
      link={seesMovements ? { to: withDates('/app/stock-movements', range), label: 'See all' } : null}
    >
      {use.error && !data && <p className="text-sm text-danger-700">{use.error}</p>}
      {!data && !use.error && <div className="h-64 animate-pulse rounded-md bg-neutral-100" />}
      {month && (
        <>
          <p className="text-4xl font-semibold text-neutral-900 tabular-nums" data-stock-used>
            {formatMoney(month.used)} used
          </p>
          <p className="mt-1 text-sm text-neutral-600 tabular-nums">
            {formatMoney(month.cameIn)} came in
            {change != null && ` · used ${change === 0 ? 'the same as' : `${Math.abs(change)}% ${change > 0 ? 'more' : 'less'} than`} ${before}`}
          </p>
          {month.cameIn > 0 || month.used > 0 ? (
            <div className="mt-4 flex flex-col gap-3">
              <PairColumns
                points={daysOrWeeks(new Map(month.days.map((day) => [day.day, { first: day.cameIn, second: day.used }])), range.from, end)}
                first={SERIES[0]}
                second={SERIES[1]}
                caption={`Stock that came in and was used${ofThese(range) || `, ${formatDateRange(range.from, range.to)}`}`}
              />
              <PairLegend series={SERIES} />
            </div>
          ) : (
            <p className="mt-4 rounded-md bg-neutral-50 px-4 py-6 text-center text-sm text-neutral-600">{range.preset === 'thisMonth' ? 'What comes in and what is used shows here through the month.' : 'Nothing came in or was used on these dates.'}</p>
          )}
          {noCost > 0 && (
            <p className="mt-3 text-[13px] text-neutral-600">
              Leaves out {formatNumber(noCost)} {noCost === 1 ? 'entry' : 'entries'} with no cost recorded.
            </p>
          )}
        </>
      )}
    </SummaryCard>
  )
}

export function SpentCard({ use, report, range }: { use: Use; report: ExpenseReport | undefined; range: DateRange }) {
  const cameIn = use.data?.month.cameIn
  return (
    <SummaryCard title={`Spent${ofThese(range)}`} link={{ to: withDates('/app/expenses', range), label: 'See expenses' }}>
      {cameIn == null || !report ? (
        <div className="h-28 animate-pulse rounded-md bg-neutral-100" />
      ) : (
        (() => {
          const parts = [
            { key: 'stock', label: 'Stock that came in', value: cameIn, text: formatMoney(cameIn), color: 'bg-primary-900' },
            { key: 'expenses', label: 'Expenses', value: report.total, text: formatMoney(report.total), color: 'bg-primary-500' },
          ]
          return (
            <>
              <p className="text-3xl font-semibold text-neutral-900 tabular-nums" data-dashboard-spent>
                {formatMoney(cameIn + report.total)}
              </p>
              <p className="mt-1 mb-4 text-sm text-neutral-600">{range.preset === 'thisMonth' ? '' : `${formatDateRange(range.from, range.to)} · `}On stock and running costs</p>
              <div className="flex flex-col gap-3">
                <PartsBar parts={parts} />
                <PartsList parts={parts} />
              </div>
              <WholeCompanyNote report={report} />
            </>
          )
        })()
      )}
    </SummaryCard>
  )
}

export function MostUsedCard({ use, seesMovements, range }: { use: Use; seesMovements: boolean; range: DateRange }) {
  const rows = use.data?.month.mostUsed ?? []
  return (
    <SummaryCard title={`Most used${ofThese(range)}`} link={seesMovements ? { to: withDates('/app/stock-movements?movementType=OUT', range), label: 'See all' } : null}>
      {use.data && rows.length === 0 && <p className="text-sm text-neutral-600">{range.preset === 'thisMonth' ? 'Nothing used yet this month.' : 'Nothing used on these dates.'}</p>}
      <RankedBars bar="bg-accent-600" rows={rows.map((row) => ({ key: row.productId, label: row.name, value: row.cost, text: formatMoney(row.cost) }))} />
    </SummaryCard>
  )
}
