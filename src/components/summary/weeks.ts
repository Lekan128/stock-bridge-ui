import type { PairPoint } from '@/components/summary/PairColumns'
import { toDateInputValue } from '@/components/analytics/dateRange'

/** Days ("2026-12-31") gathered into sevens from the first day - "1–7", "8–14" - or day by day for eight days or fewer. */
export function daysOrWeeks(days: Map<string, { first: number; second: number }>, from: Date, to: Date): PairPoint[] {
  const all: { at: Date; first: number; second: number }[] = []
  for (const at = new Date(from.getFullYear(), from.getMonth(), from.getDate()); at <= to; at.setDate(at.getDate() + 1)) {
    const found = days.get(toDateInputValue(at))
    all.push({ at: new Date(at), first: found?.first ?? 0, second: found?.second ?? 0 })
  }
  const size = all.length <= 8 ? 1 : 7
  const oneMonth = from.getMonth() === to.getMonth() && from.getFullYear() === to.getFullYear()
  const name = (at: Date, short: boolean) => (short ? String(at.getDate()) : at.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }))
  const points: PairPoint[] = []
  for (let i = 0; i < all.length; i += size) {
    const week = all.slice(i, i + size)
    const first = week[0].at
    const last = week[week.length - 1].at
    points.push({
      label: week.length === 1 ? (size === 1 ? first.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric' }) : name(first, oneMonth)) : oneMonth ? `${name(first, true)}–${name(last, true)}` : name(first, false),
      first: week.reduce((sum, day) => sum + day.first, 0),
      second: week.reduce((sum, day) => sum + day.second, 0),
    })
  }
  return points
}
