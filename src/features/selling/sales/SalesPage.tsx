import { useWorkArea } from '@/features/branches/workArea'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ChevronDown, Download } from 'lucide-react'
import { PERMISSIONS } from '@/auth/permissions'
import { useAuth } from '@/auth/useAuth'
import { useOptionalWorkingBranch } from '@/features/branches/useWorkingBranch'
import { Button, buttonClassName } from '@/components/Button'
import { DateRangeControl } from '@/components/analytics/DateRangeControl'
import { rangeFromSearch, toApiDateTime, todayRange, type DateRange } from '@/components/analytics/dateRange'
import { formatDateRange } from '@/components/analytics/formatters'
import { EmptyState } from '@/components/EmptyState'
import { useToast } from '@/components/useToast'
import { useApiQuery } from '@/data/useApiQuery'
import { SmallSelect } from '@/components/SmallSelect'
import { PartsBar } from '@/components/summary/bars'
import { useSalesPace } from '@/features/selling/sales/useSalesPace'
import { useMediaQuery } from '@/hooks/useMediaQuery'
import { useOutboxState } from '@/features/outbox/useOutbox'
import { formatNumber, stockUnitWord } from '@/features/products/unitCopy'
import { formatMoney } from '@/features/selling/money'
import { SaleDetailSheet } from '@/features/selling/sales/SaleDetailSheet'
import { salesReportApi } from '@/features/selling/sales/salesReportApi'
import { CANCEL_REASON_LABELS } from '@/features/selling/sale/cancelReasons'
import { PaymentChip } from '@/features/selling/sale/payment'
import type { PaymentTotals, SalesFilter, SalesGrouping, SalesReport, SalesReportRow, SalesTotals } from '@/features/selling/sales/types'
import { useSellingPolicy } from '@/features/selling/useSellingPolicy'
import { downloadBlob } from '@/utils/downloadBlob'
import { currencySign } from '@/utils/money'

const TABS: { value: SalesGrouping; label: string }[] = [
  { value: 'sale', label: 'Sales' },
  { value: 'product', label: 'By product' },
  { value: 'day', label: 'By day' },
  { value: 'user', label: 'By person' },
  { value: 'category', label: 'By category' },
  { value: 'branch', label: 'By branch' },
]

/** The three an owner checks for leaks (§6.11), each with how many there are. */
const LEAKS: { value: SalesFilter; label: string; count: (totals: SalesTotals) => number }[] = [
  { value: 'belowUsualPrice', label: 'Sold below usual price', count: (t) => t.belowUsualPriceLineCount },
  { value: 'belowCost', label: 'Sold below cost', count: (t) => t.belowCostLineCount },
  { value: 'cancelled', label: 'Cancelled', count: (t) => t.cancelledLineCount },
]

const FIX_LABELS: Partial<Record<SalesFilter, string>> = {
  unpriced: 'Sales with no price',
  noCost: 'Sales with no cost',
}

/**
 * Sales (`SELLING_PRICE_PLAN.md` §6.11) - Inventory → Sales. Today's sales as a list first: the
 * shopkeeper's question at closing time. One figure at the top, what profit leaves out said once in
 * a shopkeeper's words, then the list or a breakdown by product, day or person. Every footer is the
 * server's, and equals the rows above it.
 */
export function SalesPage() {
  const { user } = useAuth()
  const { recordsSales, loaded } = useSellingPolicy()
  const { showToast } = useToast()
  const { ops } = useOutboxState()
  const canSell = user?.type === 'tenant' && user.permissions.includes(PERMISSIONS.STOCK_OUT)
  const [searchParams] = useSearchParams()
  const [range, setRange] = useState<DateRange>(() => rangeFromSearch(searchParams) ?? todayRange())
  const [tab, setTab] = useState<SalesGrouping>('sale')
  // "By branch" only in "All branches" at a multi-branch company (rule 1; at a branch it is one row).
  const branch = useOptionalWorkingBranch()
  const byBranch = (branch?.isMultiBranch ?? false) && (branch?.isAll ?? false)
  const shownTabs = TABS.filter((option) => option.value !== 'branch' || byBranch)
  const [filter, setFilter] = useState<SalesFilter | null>(null)
  const [openSale, setOpenSale] = useState<string | null>(null)
  const [exporting, setExporting] = useState(false)

  const from = toApiDateTime(range.from)
  const to = toApiDateTime(range.to)
  const params = { from, to, groupBy: tab, filter }
  // The branch and area being looked at are part of what's asked: before they were in the key, a page opened before
  // the branch was known kept showing every branch's sales (found 2026-11-18).
  const branchHere = useOptionalWorkingBranch()
  const work = useWorkArea(branchHere && !branchHere.isAll ? branchHere.working : null)
  const place = [branchHere?.isAll ? 'all' : (branchHere?.working?.id ?? null), work.area?.id ?? null]
  // The unfiltered report too: its totals are the headline and the chips' counts. While no filter is
  // on, it is the same request (and the same cache entry) as the one on screen.
  const base = useApiQuery<SalesReport>({
    queryKey: ['sales-report', from, to, tab, null, ...place],
    queryFn: () => salesReportApi.report({ from, to, groupBy: tab }),
    fallbackError: "Couldn't load your sales.",
    enabled: recordsSales,
    keepPrevious: true,
  })
  const shown = useApiQuery<SalesReport>({
    queryKey: ['sales-report', from, to, tab, filter, ...place],
    queryFn: () => salesReportApi.report(params),
    fallbackError: "Couldn't load your sales.",
    enabled: recordsSales && filter != null,
    keepPrevious: true,
  })
  // The same comparison as the dashboard's, for the same days.
  const pace = useSalesPace(range, recordsSales)
  const isLaptop = useMediaQuery('(min-width: 1024px)')
  const report = filter == null ? base.data : shown.data
  const totals = base.data?.totals
  const loading = filter == null ? base.loading : shown.loading
  const error = (filter == null ? base.error : shown.error) ?? null

  const waiting = new Set(
    ops.flatMap((op) => (op.kind === 'STOCK_OUT' && op.status === 'pending' && op.payload.saleId ? [op.payload.saleId] : [])),
  ).size

  function refresh() {
    base.refetch()
    if (filter) shown.refetch()
  }

  async function exportIt() {
    setExporting(true)
    try {
      downloadBlob(await salesReportApi.export(params), 'sales.xlsx')
    } catch {
      showToast("Couldn't download the sales. Try again.", 'error')
    } finally {
      setExporting(false)
    }
  }

  if (!loaded) return null
  if (!recordsSales) {
    return (
      <div className="mx-auto flex max-w-xl flex-col gap-3 py-8">
        <h1 className="text-xl font-semibold text-neutral-900 lg:text-2xl">Sales</h1>
        <p className="text-sm text-neutral-600">Your company doesn't record sales, so there is nothing to show here.</p>
        <Link to="/app/settings#record-sales" className="text-sm font-medium text-primary-600 hover:underline">
          Record sales: in Settings
        </Link>
      </div>
    )
  }

  const left = totals ? totals.unpricedLineCount + totals.unknownCostLineCount : 0
  const isToday = range.preset === 'today'
  const paid = totals?.byPayment && totals.saleCount > 0 ? <HowTheyPaid paid={totals.byPayment} ring={isLaptop} /> : null

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold text-neutral-900 lg:text-2xl">Sales</h1>
          <p className="mt-0.5 text-sm text-neutral-500">{formatDateRange(range.from, range.to)}</p>
        </div>
        <div className="flex shrink-0 items-stretch gap-2">
          <DateRangeControl value={range} onChange={setRange} align="end" />
          <Button variant="secondary" aria-label="Export" onClick={() => void exportIt()} loading={exporting} className="max-md:px-3">
            <Download className="h-4 w-4" aria-hidden="true" />
            <span className="hidden md:inline">Export</span>
          </Button>
        </div>
      </div>

      {/* One figure; everything else on the page explains it. */}
      {totals && (
        <div className="grid items-center gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]">
        <section aria-label="Sales total" className="flex min-w-0 flex-col gap-1">
          <p className="text-3xl font-semibold tabular-nums text-neutral-900" data-sales-total>
            {formatMoney(totals.salesAmount)}
          </p>
          <p className="text-sm text-neutral-600 tabular-nums">
            {formatNumber(totals.saleCount)} {totals.saleCount === 1 ? 'sale' : 'sales'}
            {(totals.profitKnownSalesAmount ?? 0) > 0 && totals.grossProfit != null && (
              <>
                {' · '}
                {formatMoney(totals.grossProfit)} profit
                {totals.margin != null && ` (${percent(totals.margin)})`}
              </>
            )}
          </p>
          {pace.data?.comparison && (
            <p className="text-sm text-neutral-600 first-letter:uppercase" data-sales-comparison>
              {pace.data.comparison}
            </p>
          )}
          {!isLaptop && paid}
          {/* Step 10 (V100): charges and taxes, apart from the food and drinks - taxes to pay over, service to share. */}
          {totals.charges && totals.charges.length > 0 && <ChargesLine totals={totals} />}
          {left > 0 && (
            <p className="text-sm text-neutral-600">
              Profit leaves out {formatNumber(left)} {left === 1 ? 'sale' : 'sales'}:{' '}
              {[
                totals.unpricedLineCount > 0 && `${formatNumber(totals.unpricedLineCount)} ${totals.unpricedLineCount === 1 ? 'has' : 'have'} no price`,
                totals.unknownCostLineCount > 0 && `${formatNumber(totals.unknownCostLineCount)} ${totals.unknownCostLineCount === 1 ? 'has' : 'have'} no cost`,
              ]
                .filter(Boolean)
                .join(' and ')}
              .{' '}
              <button
                type="button"
                onClick={() => {
                  setTab('sale')
                  setFilter(totals.unpricedLineCount > 0 ? 'unpriced' : 'noCost')
                }}
                className="-my-2 inline-flex min-h-11 items-center rounded-sm font-medium text-primary-700 underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
              >
                Fix these
              </button>
            </p>
          )}
          {waiting > 0 && (
            <p className="text-xs text-neutral-500">
              {waiting} {waiting === 1 ? 'sale is' : 'sales are'} saved on this phone, waiting to send. {waiting === 1 ? 'It shows' : 'They show'} here once sent.
            </p>
          )}
        </section>
        {isLaptop && paid}
        </div>
      )}

      {/* Five tabs don't fit a phone without one being cut off at the edge, which reads as broken;
          there it is one labelled choice instead. */}
      <div className="flex items-center gap-2 text-sm font-medium text-neutral-700 sm:hidden">
        <span aria-hidden="true">View</span>
        <SmallSelect label="View" value={tab} onChange={(value) => setTab(value as SalesGrouping)}>
          {shownTabs.map((option) => (
            <option key={option.value} value={option.value}>
              {option.value === 'sale' ? 'Each sale' : option.label}
            </option>
          ))}
        </SmallSelect>
      </div>
      <div role="tablist" aria-label="Show sales" className="hidden gap-1 self-start rounded-md border border-neutral-200 bg-neutral-50 p-0.5 sm:flex">
        {shownTabs.map((option) => (
          <button
            key={option.value}
            type="button"
            role="tab"
            aria-selected={tab === option.value}
            onClick={() => setTab(option.value)}
            className={`rounded-sm px-3 py-1.5 text-sm font-medium whitespace-nowrap ${
              tab === option.value ? 'bg-white text-neutral-900 shadow-sm' : 'text-neutral-600 hover:text-neutral-900'
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>

      <div role="group" aria-label="Show only" className="flex flex-wrap items-center gap-2">
        {LEAKS.map((leak) => {
          const count = totals ? leak.count(totals) : 0
          const on = filter === leak.value
          return (
            <button
              key={leak.value}
              type="button"
              aria-pressed={on}
              onClick={() => setFilter(on ? null : leak.value)}
              className={`rounded-full border px-3 py-1 text-sm ${
                on ? 'border-primary-300 bg-primary-50 font-medium text-primary-800' : 'border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50'
              }`}
            >
              {leak.label} <span className={`tabular-nums ${on ? 'text-primary-700' : 'text-neutral-500'}`}>{formatNumber(count)}</span>
            </button>
          )
        })}
        {filter && FIX_LABELS[filter] && (
          <span className="inline-flex items-center gap-2 rounded-full border border-primary-300 bg-primary-50 px-3 py-1 text-sm font-medium text-primary-800">
            {FIX_LABELS[filter]}
            <button type="button" onClick={() => setFilter(null)} aria-label="Show all sales" className="text-primary-700">
              ✕
            </button>
          </span>
        )}
      </div>

      {error && !report && <p className="text-sm text-danger-700">{error}</p>}
      {loading && !report && <p className="text-sm text-neutral-500">Loading…</p>}

      {report && report.rows.length === 0 && (
        isToday && filter == null && tab === 'sale' ? (
          <EmptyState
            title="No sales yet today"
            description="Sales you record with Sell show up here."
            action={
              canSell ? (
                <Link to="/app/sell" className={buttonClassName('action')}>
                  Record a sale
                </Link>
              ) : undefined
            }
          />
        ) : (
          <p className="rounded-lg border border-dashed border-neutral-300 px-4 py-8 text-center text-sm text-neutral-600">
            Nothing here for these dates{filter ? ' and this filter' : ''}.
          </p>
        )
      )}

      {report && report.rows.length > 0 && tab === 'sale' && (
        <ul aria-label="Sales" className="flex flex-col divide-y divide-neutral-100 rounded-lg border border-neutral-200 bg-white">
          {report.rows.map((row) => (
            <SaleRow
              key={row.key ?? row.occurredAt}
              row={row}
              withDate={!isToday}
              showBranch={byBranch}
              onOpen={() => row.key && setOpenSale(row.key)}
            />
          ))}
        </ul>
      )}

      {report && report.rows.length > 0 && tab !== 'sale' && <BreakdownTable report={report} tab={tab} />}

      {report?.truncated && (
        <p className="text-xs text-neutral-500">Only the first {formatNumber(report.rows.length)} rows are listed. The total covers them all.</p>
      )}

      <SaleDetailSheet saleId={openSale} onClose={() => setOpenSale(null)} onChanged={refresh} />
    </div>
  )
}

function SaleRow({
  row,
  withDate,
  showBranch,
  onOpen,
}: {
  row: SalesReportRow
  withDate: boolean
  /** In "All branches": where each sale was made. At a branch it is always that one. */
  showBranch: boolean
  onOpen: () => void
}) {
  const t = row.totals
  const allCancelled = t.lineCount === 0 && t.cancelledLineCount > 0
  const time = row.occurredAt
    ? new Date(row.occurredAt).toLocaleString(undefined, withDate ? { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' } : { hour: 'numeric', minute: '2-digit' })
    : ''
  const notes = [
    // Selling till Step 3: who cancelled it and why - "sell, keep the cash, cancel" is what this list is for.
    allCancelled && row.cancelReason && CANCEL_REASON_LABELS[row.cancelReason],
    allCancelled && row.cancelledByName && `by ${row.cancelledByName}`,
    allCancelled && row.cancelRequestedByName && row.cancelRequestedByName !== row.cancelledByName && `asked by ${row.cancelRequestedByName}`,
    row.cancelState === 'REQUESTED' && 'asked to cancel',
    t.unpricedLineCount > 0 && t.unpricedLineCount < t.lineCount && `${t.unpricedLineCount} without a price`,
    t.cancelledLineCount > 0 && !allCancelled && `${t.cancelledLineCount} cancelled`,
    t.belowUsualPriceLineCount > 0 && 'below usual price',
  ].filter(Boolean)
  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        className="flex min-h-14 w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-neutral-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-500"
      >
        <span className={`min-w-0 ${allCancelled ? 'text-neutral-500 line-through' : ''}`}>
          <span className="block truncate text-sm font-medium text-neutral-900">{row.detail ?? 'Sale'}</span>
          <span className="block truncate text-sm text-neutral-600 tabular-nums">
            {time}
            {row.label && ` · ${row.label}`}
            {row.branch && showBranch && ` · ${row.branch}`}
            {notes.length > 0 && <span className="text-warning-700"> · {notes.join(' · ')}</span>}
          </span>
        </span>
        <span className="flex shrink-0 flex-col items-end gap-1">
          <span className={`text-base font-semibold tabular-nums ${allCancelled ? 'text-neutral-500 line-through' : 'text-neutral-900'}`}>
            {/* What the customer paid: charges added on top included (V100). */}
            {allCancelled ? 'Cancelled' : t.unpricedLineCount === t.lineCount ? <span className="text-sm font-medium text-warning-700">No price</span> : formatMoney(t.salesAmount + (row.chargesOnTop ?? 0) + (row.chargesInPrices ?? 0))}
          </span>
          {!allCancelled && (
            <span className="flex items-center gap-1">
              <PaymentChip method={row.paymentMethod} />
              {row.paymentAccountName && <span className="text-xs text-neutral-500">{row.paymentAccountName}</span>}
            </span>
          )}
        </span>
      </button>
    </li>
  )
}

function BreakdownTable({ report, tab }: { report: SalesReport; tab: SalesGrouping }) {
  const first =
    tab === 'product' ? 'Product' : tab === 'day' ? 'Day' : tab === 'category' ? 'Category' : tab === 'branch' ? 'Branch' : 'Person'
  const labelOf = (row: SalesReportRow) =>
    tab === 'day' && row.label ? dayLabel(row.label) : (row.label ?? (tab === 'category' ? 'No category' : 'Not recorded'))
  const soldOf = (row: SalesReportRow) =>
    tab === 'product'
      ? `${formatNumber(row.quantity ?? 0)} ${row.unitOfMeasure ? stockUnitWord(row.unitOfMeasure.toLowerCase(), row.quantity ?? 0) : ''}`
      : `${formatNumber(row.totals.saleCount)} ${row.totals.saleCount === 1 ? 'sale' : 'sales'}`
  return (
    <>
      {/* A phone: one row per line, every figure in view - no columns hiding off the right edge. */}
      <ul aria-label={`Sales by ${first.toLowerCase()}`} className="flex flex-col divide-y divide-neutral-100 rounded-lg border border-neutral-200 bg-white md:hidden">
        {report.rows.map((row) => (
          <li key={row.key ?? row.label} className="flex flex-col gap-0.5 px-4 py-3">
            <div className="flex items-baseline justify-between gap-3">
              <span className="min-w-0 truncate text-sm font-medium text-neutral-900">{labelOf(row)}</span>
              <span className="shrink-0 text-base font-semibold tabular-nums text-neutral-900">{formatMoney(row.totals.salesAmount)}</span>
            </div>
            <p className="text-sm text-neutral-600 tabular-nums">{[soldOf(row), profitText(row.totals)].filter(Boolean).join(' · ')}</p>
          </li>
        ))}
        <li className="flex flex-col gap-0.5 bg-neutral-50 px-4 py-3">
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-sm font-semibold text-neutral-900">Total</span>
            <span className="text-base font-semibold tabular-nums text-neutral-900">{formatMoney(report.totals.salesAmount)}</span>
          </div>
          {profitText(report.totals) && <p className="text-sm text-neutral-600 tabular-nums">{profitText(report.totals)}</p>}
        </li>
      </ul>
    <div
      className="hidden overflow-x-auto rounded-lg border border-neutral-200 bg-white md:block"
      tabIndex={0}
      role="region"
      aria-label={`Sales by ${first.toLowerCase()}`}
    >
      <table className="w-full min-w-[36rem] text-sm">
        <thead className="border-b border-neutral-200 bg-neutral-50 text-left text-xs font-medium text-neutral-600">
          <tr>
            <th scope="col" className="px-4 py-2.5">{first}</th>
            <th scope="col" className="px-4 py-2.5 text-right">{tab === 'product' ? 'Sold' : 'Sales'}</th>
            <th scope="col" className="px-4 py-2.5 text-right">Sales ({currencySign()})</th>
            <th scope="col" className="px-4 py-2.5 text-right">Cost</th>
            <th scope="col" className="px-4 py-2.5 text-right">Profit</th>
            <th scope="col" className="px-4 py-2.5 text-right">Margin</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-neutral-100">
          {report.rows.map((row) => (
            <tr key={row.key ?? row.label}>
              <th scope="row" className="px-4 py-2.5 text-left font-medium text-neutral-900">
                {tab === 'day' && row.label
                  ? dayLabel(row.label)
                  : (row.label ?? (tab === 'category' ? 'No category' : 'Not recorded'))}
              </th>
              <td className="px-4 py-2.5 text-right tabular-nums text-neutral-700">
                {tab === 'product'
                  ? `${formatNumber(row.quantity ?? 0)} ${row.unitOfMeasure ? stockUnitWord(row.unitOfMeasure.toLowerCase(), row.quantity ?? 0) : ''}`
                  : formatNumber(row.totals.saleCount)}
              </td>
              <MoneyCells totals={row.totals} />
            </tr>
          ))}
        </tbody>
        <tfoot className="border-t-2 border-neutral-200 font-semibold">
          <tr>
            <th scope="row" className="px-4 py-2.5 text-left text-neutral-900">Total</th>
            <td className="px-4 py-2.5 text-right tabular-nums text-neutral-700">
              {tab === 'product' ? '' : formatNumber(report.totals.saleCount)}
            </td>
            <MoneyCells totals={report.totals} />
          </tr>
        </tfoot>
      </table>
    </div>
    </>
  )
}

/** "₦3,700 profit (11.3%)", or nothing when no line has both a price and a cost. */
/**
 * "+ ₦29,626 charges and taxes", opening to each one and what came in all told (owner, 2026-11-19). The big figure and
 * the profit are the food and drinks only - taxes aren't the business's money - so charges already in the prices come
 * out of them and sit here with the rest.
 */
function ChargesLine({ totals }: { totals: SalesTotals }) {
  const [open, setOpen] = useState(false)
  const charges = totals.charges ?? []
  const all = charges.reduce((sum, charge) => sum + charge.amount, 0)
  return (
    <div className="flex flex-col items-start gap-1" data-sales-charges>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((was) => !was)}
        className="-my-1.5 inline-flex min-h-9 items-center gap-1 rounded-sm text-sm font-medium text-neutral-800 tabular-nums hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
      >
        + {formatMoney(all)} charges and taxes
        <ChevronDown className={`h-4 w-4 text-neutral-500 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
      {open && (
        <ul className="flex flex-col gap-0.5 text-sm text-neutral-600 tabular-nums">
          {charges.map((charge) => (
            <li key={`${charge.name}-${charge.included}`}>
              {charge.name} {formatMoney(charge.amount)}
              {charge.included && <span className="text-neutral-500"> · in your prices</span>}
            </li>
          ))}
          <li className="font-medium text-neutral-800">{formatMoney(totals.salesAmount + all)} came in</li>
        </ul>
      )}
    </div>
  )
}

/**
 * How customers paid (owner, 2027-01-01): a ring beside the day's total on a laptop, a thin bar under it on a phone so
 * the list stays near. Every way is named with its amount and how many sales, so the colours are never all there is.
 */
function HowTheyPaid({ paid, ring }: { paid: PaymentTotals; ring: boolean }) {
  const ways: { method: 'CASH' | 'TRANSFER' | 'CARD'; label: string; amount: number; sales: number; color: string; stroke: string }[] = [
    { method: 'CASH', label: 'Cash', amount: paid.cashAmount, sales: paid.cashSales, color: 'bg-primary-900', stroke: '#08205b' },
    { method: 'TRANSFER', label: 'Transfer', amount: paid.transferAmount, sales: paid.transferSales, color: 'bg-primary-500', stroke: '#3b82f6' },
    { method: 'CARD', label: 'Card', amount: paid.cardAmount, sales: paid.cardSales, color: 'bg-primary-300', stroke: '#8bb7fc' },
  ]
  const all = ways.reduce((sum, way) => sum + Math.max(0, way.amount), 0)
  const count = (sales: number) => `${formatNumber(sales)} ${sales === 1 ? 'sale' : 'sales'}`
  return (
    <section aria-label="How they paid" className={ring ? 'rounded-lg border border-neutral-200 bg-white px-4 py-3' : 'mt-2 flex flex-col gap-2'}>
      {ring ? (
        <>
          <div className="flex items-center gap-4">
            <Ring parts={ways.map((way) => ({ value: Math.max(0, way.amount), stroke: way.stroke }))} all={all} />
            <div className="min-w-0 flex-1">
            <h2 className="mb-1.5 text-sm font-semibold text-neutral-900">How they paid</h2>
            <ul className="flex flex-col gap-1" aria-label="By how they paid">
              {ways.map((way) => (
                <li key={way.method} className="flex items-center gap-2 text-sm">
                  <span className={`h-2.5 w-2.5 shrink-0 rounded-sm ${way.color}`} aria-hidden="true" />
                  <PaymentChip method={way.method} />
                  <span className="text-[13px] whitespace-nowrap text-neutral-600 tabular-nums">{count(way.sales)}</span>
                  <span className="ml-auto font-semibold text-neutral-900 tabular-nums" data-payment-total={way.method}>
                    {formatMoney(way.amount)}
                  </span>
                  <span className="w-9 text-right text-neutral-600 tabular-nums">{all > 0 ? Math.round((Math.max(0, way.amount) / all) * 100) : 0}%</span>
                </li>
              ))}
            </ul>
            </div>
          </div>
        </>
      ) : (
        <>
          <PartsBar parts={ways.map((way) => ({ key: way.method, value: way.amount, color: way.color }))} />
          <ul className="grid grid-cols-3 gap-2" aria-label="By how they paid">
            {ways.map((way) => (
              <li key={way.method} className="min-w-0 text-[13px] text-neutral-600">
                <span className="flex items-center gap-1.5">
                  <span className={`h-2.5 w-2.5 shrink-0 rounded-sm ${way.color}`} aria-hidden="true" />
                  {way.label}
                </span>
                <span className="block text-sm font-semibold text-neutral-900 tabular-nums" data-payment-total={way.method}>
                  {formatMoney(way.amount)}
                </span>
                <span className="block text-xs tabular-nums">{count(way.sales)}</span>
              </li>
            ))}
          </ul>
        </>
      )}
      {/* Step 12: the transfers split by account, to match against each bank's own record. */}
      {(paid.transferAccounts?.length ?? 0) > 0 && (
        <p className="text-xs text-neutral-600 tabular-nums" data-transfer-accounts>
          Transfers:{' '}
          {paid.transferAccounts!.map((account) => `${account.bankName} ${formatMoney(account.amount)}`).join(' · ')}
          {(() => {
            // Transfers from before accounts were listed (or with none named): said, so the parts add up.
            const named = paid.transferAccounts!.reduce((sum, account) => sum + account.amount, 0)
            const rest = Math.round((paid.transferAmount - named) * 100) / 100
            return rest > 0 ? ` · ${formatMoney(rest)} no account named` : ''
          })()}
        </p>
      )}
      {paid.notRecordedSales > 0 && (
        <p className="text-xs text-neutral-500 tabular-nums">
          {formatMoney(paid.notRecordedAmount)} from {formatNumber(paid.notRecordedSales)}{' '}
          {paid.notRecordedSales === 1 ? 'sale' : 'sales'} recorded before payments were kept.
        </p>
      )}
    </section>
  )
}

function Ring({ parts, all }: { parts: { value: number; stroke: string }[]; all: number }) {
  const radius = 50
  const round = 2 * Math.PI * radius
  const gap = parts.filter((part) => part.value > 0).length > 1 ? 2 : 0
  let start = 0
  return (
    <svg viewBox="0 0 126 126" className="h-24 w-24 shrink-0 -rotate-90" aria-hidden="true">
      {all === 0 && <circle cx="63" cy="63" r={radius} fill="none" stroke="#eef0f4" strokeWidth="22" />}
      {parts.map((part) => {
        if (part.value <= 0) return null
        const length = (part.value / all) * round
        const from = start
        start += length
        return (
          <circle
            key={part.stroke}
            cx="63"
            cy="63"
            r={radius}
            fill="none"
            stroke={part.stroke}
            strokeWidth="22"
            strokeDasharray={`${Math.max(1, length - gap)} ${round}`}
            strokeDashoffset={-from}
          />
        )
      })}
    </svg>
  )
}

function profitText(totals: SalesTotals): string | null {
  if ((totals.profitKnownSalesAmount ?? 0) <= 0 || totals.grossProfit == null) return null
  return `${formatMoney(totals.grossProfit)} profit${totals.margin != null ? ` (${percent(totals.margin)})` : ''}`
}

function MoneyCells({ totals }: { totals: SalesTotals }) {
  const known = (totals.profitKnownSalesAmount ?? 0) > 0
  return (
    <>
      <td className="px-4 py-2.5 text-right tabular-nums text-neutral-900">{formatMoney(totals.salesAmount)}</td>
      <td className="px-4 py-2.5 text-right tabular-nums text-neutral-700">{known && totals.costAmount != null ? formatMoney(totals.costAmount) : '—'}</td>
      <td className={`px-4 py-2.5 text-right tabular-nums ${(totals.grossProfit ?? 0) < 0 ? 'text-danger-700' : 'text-neutral-900'}`}>
        {known && totals.grossProfit != null ? formatMoney(totals.grossProfit) : '—'}
      </td>
      <td className="px-4 py-2.5 text-right tabular-nums text-neutral-700">{totals.margin != null ? percent(totals.margin) : '—'}</td>
    </>
  )
}

function percent(margin: number): string {
  return `${Math.round(margin * 1000) / 10}%`
}

/** "2026-10-19" → "Mon 19 Oct" - the day as the report groups it (Lagos). */
function dayLabel(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })
}
