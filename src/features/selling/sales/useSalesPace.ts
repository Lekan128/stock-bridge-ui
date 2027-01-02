import type { PairPoint } from '@/components/summary/PairColumns'
import { toDateInputValue, type DateRange } from '@/components/analytics/dateRange'
import { formatDateRange } from '@/components/analytics/formatters'
import { useApiQuery } from '@/data/useApiQuery'
import { usePlace } from '@/features/branches/usePlace'
import { salesReportApi } from '@/features/selling/sales/salesReportApi'
import type { SalesReport, SalesTotals } from '@/features/selling/sales/types'

export interface SalesPace {
  totals: SalesTotals
  /** "up 14% on last Thursday by this time"; absent with nothing to compare. */
  comparison: string | null
  up: boolean
  /** "Last Thursday", "Last week", "November", "The 10 days before". */
  previousName: string
  /** `first` is the earlier period, `second` this one. */
  points: PairPoint[]
}

/**
 * Sales so far against the same stretch before - last Thursday up to this time, last month up to this date - so half a
 * day is never set against a whole one. Any other dates are set against as many days just before them, and a whole month
 * against the month before. For people who see the company's figures only: `enabled` is theirs to pass.
 */
export function useSalesPace(range: DateRange, enabled: boolean) {
  const place = usePlace()
  return useApiQuery<SalesPace>({
    queryKey: ['sales-report', 'pace', range.preset, toDateInputValue(range.from), toDateInputValue(range.to), toDateInputValue(new Date()), ...place.key],
    queryFn: () => load(range),
    fallbackError: "Couldn't load your sales.",
    enabled: enabled && place.ready,
  })
}

const SO_FAR = ['today', 'thisWeek', 'thisMonth']

async function load(range: DateRange): Promise<SalesPace> {
  const clock = new Date()
  const { preset, from } = range
  // Up to now when the dates reach past it.
  const now = range.to > clock && from <= clock ? clock : range.to
  const before = earlier(preset, from, now)
  const oneDay = from.toDateString() === now.toDateString()
  const groupBy = oneDay ? ('hour' as const) : ('day' as const)
  const [current, previous] = await Promise.all([
    salesReportApi.report({ from: from.toISOString(), to: now.toISOString(), groupBy }),
    salesReportApi.report({ from: before.from.toISOString(), to: before.to.toISOString(), groupBy }),
  ])
  const last = previousNames(preset, from, now, before.from)
  const now$ = current.totals.salesAmount
  const then = previous.totals.salesAmount
  const change = then > 0 ? Math.round(((now$ - then) / then) * 100) : null
  const by = !SO_FAR.includes(preset) ? '' : preset === 'thisMonth' ? ' by this date' : ' by this time'
  return {
    totals: current.totals,
    comparison:
      change == null
        ? now$ > 0
          ? `nothing ${/^(last|[A-Z].*\d)/.test(last.inText) ? '' : 'in '}${last.inText}${by}`
          : null
        : change === 0
          ? `level with ${last.inText}${by}`
          : `${change > 0 ? 'up' : 'down'} ${Math.abs(change)}% on ${last.inText}${by}`,
    up: (change ?? 0) > 0,
    previousName: last.name,
    points: oneDay ? hours(current, previous, now) : days(current, previous, from, now, before.from, preset),
  }
}

function daysBetween(from: Date, to: Date): number {
  return Math.round((Date.UTC(to.getFullYear(), to.getMonth(), to.getDate()) - Date.UTC(from.getFullYear(), from.getMonth(), from.getDate())) / 86_400_000) + 1
}

function isWholeMonth(from: Date, to: Date): boolean {
  return from.getDate() === 1 && from.getMonth() === to.getMonth() && from.getFullYear() === to.getFullYear() && new Date(to.getFullYear(), to.getMonth() + 1, 0).getDate() === to.getDate()
}

function earlier(preset: DateRange['preset'], from: Date, now: Date): { from: Date; to: Date } {
  if (preset === 'thisMonth' || (!SO_FAR.includes(preset) && isWholeMonth(from, now))) {
    const first = new Date(from.getFullYear(), from.getMonth() - 1, 1)
    const daysInIt = new Date(from.getFullYear(), from.getMonth(), 0).getDate()
    const to = new Date(now)
    to.setFullYear(first.getFullYear(), first.getMonth(), preset === 'thisMonth' ? Math.min(now.getDate(), daysInIt) : daysInIt)
    return { from: first, to }
  }
  const count = daysBetween(from, now)
  // One day, or this week, against the same weekdays; other dates against the days just before them.
  const shift = preset === 'thisWeek' || count === 1 ? 7 : count
  const back = (date: Date) => {
    const at = new Date(date)
    at.setDate(at.getDate() - shift)
    return at
  }
  return { from: back(from), to: back(now) }
}

function previousNames(preset: DateRange['preset'], from: Date, now: Date, before: Date): { name: string; inText: string } {
  if (preset === 'thisWeek') return { name: 'Last week', inText: 'last week' }
  if (preset === 'thisMonth' || (preset !== 'today' && isWholeMonth(from, now))) {
    const month = before.toLocaleDateString(undefined, { month: 'long' })
    return { name: month, inText: month }
  }
  if (preset === 'today') {
    const weekday = now.toLocaleDateString(undefined, { weekday: 'long' })
    return { name: `Last ${weekday}`, inText: `last ${weekday}` }
  }
  const count = daysBetween(from, now)
  if (count === 1) return { name: formatDateRange(before, before), inText: formatDateRange(before, before) }
  return { name: `The ${count} days before`, inText: `the ${count} days before` }
}

function hours(current: SalesReport, previous: SalesReport, now: Date): PairPoint[] {
  const byHour = (report: SalesReport) => new Map(report.rows.map((row) => [Number(row.key?.slice(11, 13)), row.totals.salesAmount]))
  const today = byHour(current)
  const then = byHour(previous)
  const sold = [...today.keys(), ...then.keys()]
  if (sold.length === 0) return []
  const points: PairPoint[] = []
  for (let hour = Math.min(...sold); hour <= Math.max(now.getHours(), ...sold); hour++) {
    points.push({ label: `${hour % 12 === 0 ? 12 : hour % 12}${hour < 12 ? 'am' : 'pm'}`, first: then.get(hour) ?? 0, second: today.get(hour) ?? 0 })
  }
  return points
}

function days(current: SalesReport, previous: SalesReport, from: Date, now: Date, before: Date, preset: DateRange['preset']): PairPoint[] {
  const byDay = (report: SalesReport) => new Map(report.rows.map((row) => [row.key, row.totals.salesAmount]))
  const these = byDay(current)
  const those = byDay(previous)
  if (these.size + those.size === 0) return []
  const count = daysBetween(from, now)
  const byMonthDay = isWholeMonth(from, now) || preset === 'thisMonth'
  // Up to a month day by day; longer, in sevens, then in twenty-eights, so the columns stay readable.
  const size = count <= 31 ? 1 : count <= 182 ? 7 : 28
  const oneMonth = from.getMonth() === now.getMonth() && from.getFullYear() === now.getFullYear()
  const points: PairPoint[] = []
  for (let i = 0; i < count; i++) {
    const at = new Date(from.getFullYear(), from.getMonth(), from.getDate() + i)
    const then = new Date(before.getFullYear(), before.getMonth(), before.getDate() + i)
    // The 31st has no day to be set against in a month of 30.
    const first = !byMonthDay || then.getMonth() === before.getMonth() ? (those.get(toDateInputValue(then)) ?? 0) : 0
    const second = these.get(toDateInputValue(at)) ?? 0
    if (i % size > 0) {
      const last = points[points.length - 1]
      last.first += first
      last.second += second
      continue
    }
    points.push({
      label:
        preset === 'thisWeek'
          ? at.toLocaleDateString(undefined, { weekday: 'short' })
          : oneMonth
            ? String(at.getDate())
            : at.toLocaleDateString(undefined, { day: 'numeric', month: 'short', ...(count > 300 ? { year: '2-digit' } : {}) }),
      first,
      second,
    })
  }
  return points
}
