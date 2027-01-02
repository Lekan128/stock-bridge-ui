import { useState } from 'react'
import { resolvePresetRange, toDateInputValue, withDates, type DateRange } from '@/components/analytics/dateRange'
import { formatDateRange } from '@/components/analytics/formatters'
import { RankedBars } from '@/components/summary/bars'
import { SummaryCard } from '@/components/summary/SummaryCard'
import { useApiQuery } from '@/data/useApiQuery'
import { usePlace } from '@/features/branches/usePlace'
import { formatMoney } from '@/features/selling/money'
import { salesReportApi } from '@/features/selling/sales/salesReportApi'
import type { SalesReport } from '@/features/selling/sales/types'

/** What sold most in the last seven days - not "this week", which is empty every Monday - or on the
 * dates picked. Only for VIEW_ANALYTICS. */
export function TopSellersCard({ picked }: { picked: DateRange | null }) {
  const place = usePlace()
  const [week] = useState<DateRange>(() => {
    const today = resolvePresetRange('today')
    return { preset: 'custom', from: new Date(today.from.getFullYear(), today.from.getMonth(), today.from.getDate() - 6), to: today.to }
  })
  const range = picked ?? week
  const { data, error } = useApiQuery<SalesReport>({
    queryKey: ['sales-report', 'top-sellers', toDateInputValue(range.from), toDateInputValue(range.to), ...place.key],
    queryFn: () => salesReportApi.report({ from: range.from.toISOString(), to: range.to.toISOString(), groupBy: 'product' }),
    fallbackError: "Couldn't load what sold most.",
    enabled: place.ready,
  })
  const rows = (data?.rows ?? []).filter((row) => row.totals.salesAmount > 0).sort((a, b) => b.totals.salesAmount - a.totals.salesAmount).slice(0, 5)
  return (
    <SummaryCard title="Top sellers" link={{ to: withDates('/app/sales', range), label: 'See sales' }}>
      <p className="mb-3 text-sm text-neutral-600">{picked ? formatDateRange(picked.from, picked.to) : 'Last 7 days'}</p>
      {error && !data && <p className="text-sm text-danger-700">{error}</p>}
      {!data && !error && <div className="h-40 animate-pulse rounded-md bg-neutral-100" />}
      {data && rows.length === 0 && <p className="text-sm text-neutral-600">{picked ? 'Nothing sold on these dates.' : 'Nothing sold in the last 7 days.'}</p>}
      <RankedBars rows={rows.map((row) => ({ key: row.key ?? row.label ?? '', label: row.label, value: row.totals.salesAmount, text: formatMoney(row.totals.salesAmount) }))} />
    </SummaryCard>
  )
}
