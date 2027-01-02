import { Fragment, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Download, Plus } from 'lucide-react'
import { PERMISSIONS } from '@/auth/permissions'
import { useAuth } from '@/auth/useAuth'
import { DateRangeControl } from '@/components/analytics/DateRangeControl'
import { defaultDateRange, fromDateInputValue, rangeFromSearch, toDateInputValue, type DateRange } from '@/components/analytics/dateRange'
import { formatDateRange } from '@/components/analytics/formatters'
import { Button } from '@/components/Button'
import { useToast } from '@/components/useToast'
import { WithBreakdown } from '@/components/summary/Breakdown'
import { RankedBars } from '@/components/summary/bars'
import { SummaryCard } from '@/components/summary/SummaryCard'
import { useExpenseReport } from '@/features/expenses/useExpenseReport'
import { useMediaQuery } from '@/hooks/useMediaQuery'
import { formatMoneyCompact } from '@/utils/money'
import { useOptionalWorkingBranch } from '@/features/branches/useWorkingBranch'
import { ExpenseSheet } from '@/features/expenses/ExpenseSheet'
import { expensesApi, type Expense, type ExpenseProfit, type ExpenseReport } from '@/features/expenses/expensesApi'
import { formatNumber } from '@/features/products/unitCopy'
import { formatMoney } from '@/features/selling/money'
import { isAppError } from '@/types/api'
import { downloadBlob } from '@/utils/downloadBlob'

/**
 * Expenses (V126; owner, 2026-12-31): what the business spends, the list beside what explains it: the profit after
 * them line by line, where they went, and each month's. Someone who adds expenses without seeing profit sees only their own.
 */
export function ExpensesPage() {
  const { user } = useAuth()
  const { showToast } = useToast()
  const permissions = user?.type === 'tenant' ? user.permissions : []
  const canRecord = permissions.includes(PERMISSIONS.RECORD_EXPENSES)
  const seesProfit = permissions.includes(PERMISSIONS.VIEW_ANALYTICS)
  const branch = useOptionalWorkingBranch()
  const isPhone = useMediaQuery('(max-width: 767px)')
  const [searchParams] = useSearchParams()
  const [range, setRange] = useState<DateRange>(() => rangeFromSearch(searchParams) ?? defaultDateRange())
  const [open, setOpen] = useState<Expense | 'new' | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const report = useExpenseReport(range)
  const branchId = report.branchId
  const data = report.data

  async function act(key: string, work: () => Promise<unknown>, done: string) {
    setBusy(key)
    try {
      await work()
      showToast(done, 'success')
      report.refetch()
    } catch (err) {
      showToast(isAppError(err) ? err.message : "Couldn't do that. Try again.", 'error')
    } finally {
      setBusy(null)
    }
  }

  const add = canRecord && (
    <Button variant="action" className="min-h-11" onClick={() => setOpen('new')}>
      <Plus className="h-4 w-4" aria-hidden="true" />
      Add an expense
    </Button>
  )

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold text-neutral-900 lg:text-2xl">Expenses</h1>
          <p className="mt-0.5 text-sm text-neutral-500">{formatDateRange(range.from, range.to)}</p>
        </div>
        <div className="flex shrink-0 items-stretch gap-2">
          <DateRangeControl value={range} onChange={setRange} align="end" />
          <Button
            variant="secondary"
            aria-label="Export"
            loading={busy === 'export'}
            onClick={() => void act('export', async () => downloadBlob(await expensesApi.export(range, branchId), 'expenses.xlsx'), 'Expenses downloaded.')}
            className="max-md:px-3"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span className="hidden md:inline">Export</span>
          </Button>
          {!isPhone && add}
        </div>
      </div>

      {report.error && !data && (
        <p role="alert" className="text-sm text-danger-700">
          {report.error}{' '}
          <button type="button" onClick={report.refetch} className="font-medium underline">
            Try again
          </button>
        </p>
      )}
      {report.loading && <p className="text-sm text-neutral-500">Loading…</p>}

      {data && (
        <>
          <section aria-label="Total spent">
            <p className="text-sm font-medium text-neutral-600">{seesProfit ? 'Spent' : 'Added by you'}</p>
            <p className="text-3xl font-semibold text-neutral-900 tabular-nums lg:text-4xl" data-expenses-total>
              {formatMoney(data.total)}
            </p>
            <p className="mt-1 text-sm text-neutral-600 tabular-nums first-letter:uppercase">
              {[
                againstLastMonth(data, range),
                data.profit && (
                  <span key="profit">
                    profit <span data-profit>{formatMoney(data.profit.profit)}</span>
                  </span>
                ),
              ]
                .filter(Boolean)
                .map((part, index) => (
                  <Fragment key={index}>
                    {index > 0 && ' · '}
                    {part}
                  </Fragment>
                ))}
            </p>
            {data.wholeCompanyLeftOut != null && (
              <p className="mt-1 text-sm text-neutral-600" data-whole-company>
                Leaves out {formatMoney(data.wholeCompanyLeftOut)} paid for the whole company. See All branches for the full figure.
              </p>
            )}
          </section>

          <WithBreakdown breakdown={hasBreakdown(data) ? <ExpensesBreakdown data={data} /> : null}>
            {isPhone && add}
            {canRecord &&
              data.due.map((expense) => (
                <section
                  key={expense.id}
                  aria-label={`${expense.label}, monthly`}
                  className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-lg border border-neutral-200 bg-white px-4 py-2.5"
                  data-expense-due
                >
                  <p className="text-sm text-neutral-800">
                    <span className="font-semibold">{expense.note ?? expense.label}</span>, {formatMoney(expense.amount)} every month. Paid this month?
                  </p>
                  <div className="flex gap-2">
                    <Button
                      variant="secondary"
                      disabled={busy != null}
                      onClick={() => void act(expense.id, () => expensesApi.addAgain(expense.id), `${expense.label} added for this month.`)}
                    >
                      Add it
                    </Button>
                    <Button
                      variant="quiet"
                      disabled={busy != null}
                      onClick={() => void act(expense.id, () => expensesApi.stopRepeating(expense.id), "It won't be asked for again.")}
                    >
                      No longer monthly
                    </Button>
                  </div>
                </section>
              ))}

            {data.items.length === 0 ? (
              <div className="rounded-lg border border-dashed border-neutral-300 bg-white px-4 py-8 text-center text-sm text-neutral-600">
                <p>No expenses in these days.</p>
                {canRecord && <p className="mt-1">Add what you pay to run the business, like rent, salaries or transport.</p>}
              </div>
            ) : (
              <section aria-label="Every expense">
                <ExpenseList
                  items={data.items}
                  asRows={isPhone}
                  showBranch={branch?.isMultiBranch ?? false}
                  onOpen={(expense) => (canRecord && (!expense.fromTill || seesProfit) ? () => setOpen(expense) : undefined)}
                />
                {data.truncated && (
                  <p className="mt-2 text-xs text-neutral-500">
                    The latest {formatNumber(data.items.length)} are listed. The totals cover every one; choose fewer days to see the rest.
                  </p>
                )}
              </section>
            )}
          </WithBreakdown>
        </>
      )}

      {open && (
        <ExpenseSheet
          expense={open === 'new' ? null : open}
          onClose={() => setOpen(null)}
          onSaved={() => {
            setOpen(null)
            report.refetch()
          }}
        />
      )}
    </div>
  )
}

const monthName = (month: string, style: 'long' | 'short') => fromDateInputValue(`${month}-01`).toLocaleDateString(undefined, { month: style })

/**
 * "₦75,000 more than November", when the days are one calendar month. This month isn't over, so its total so far is set
 * beside last month's, never called less than it.
 */
function againstLastMonth(data: ExpenseReport, range: DateRange): string | null {
  const before = data.months?.at(-2)
  const first = new Date(range.from.getFullYear(), range.from.getMonth(), 1)
  const last = new Date(range.from.getFullYear(), range.from.getMonth() + 1, 0)
  if (!before || before.amount === 0 || toDateInputValue(range.from) !== toDateInputValue(first)) return null
  const today = toDateInputValue(new Date())
  if (toDateInputValue(range.to) === toDateInputValue(last) && toDateInputValue(last) <= today) {
    const more = Math.round((data.total - before.amount) * 100) / 100
    if (more === 0) return `the same as ${monthName(before.month, 'long')}`
    return `${formatMoney(Math.abs(more))} ${more > 0 ? 'more' : 'less'} than ${monthName(before.month, 'long')}`
  }
  return toDateInputValue(range.to) === today ? `${formatMoney(before.amount)} in ${monthName(before.month, 'long')}` : null
}

const spentBefore = (data: ExpenseReport) => (data.months ?? []).some((month) => month.amount > 0)
const hasBreakdown = (data: ExpenseReport) => data.profit != null || data.byKind.length > 1 || spentBefore(data)

/** What explains the total. Profit is only in the answer for someone who may see it. */
function ExpensesBreakdown({ data }: { data: ExpenseReport }) {
  return (
    <>
      {data.profit && <ProfitSum profit={data.profit} />}
      {data.byKind.length > 1 && (
        <SummaryCard title="Where it went">
          <RankedBars rows={data.byKind.map((row) => ({ key: row.kind, label: row.label, value: row.amount, text: formatMoney(row.amount) }))} />
        </SummaryCard>
      )}
      {spentBefore(data) && <EachMonth months={data.months!} />}
    </>
  )
}

function EachMonth({ months }: { months: { month: string; amount: number }[] }) {
  const most = Math.max(...months.map((month) => month.amount))
  return (
    <SummaryCard title="Spent each month">
      <ul className="flex items-end justify-between gap-2" data-each-month>
        {months.map((month, index) => {
          const isLast = index === months.length - 1
          return (
            <li key={month.month} tabIndex={0} className="group flex min-w-0 flex-1 flex-col items-center gap-1 rounded-sm focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:outline-none">
              <span className={`text-xs whitespace-nowrap text-neutral-700 tabular-nums ${index >= months.length - 2 ? '' : 'opacity-0 group-hover:opacity-100 group-focus:opacity-100'}`}>
                {formatMoneyCompact(month.amount)}
              </span>
              <span className="flex h-24 w-full items-end justify-center" aria-hidden="true">
                <span className={`w-6 rounded-t ${isLast ? 'bg-primary-600' : 'bg-neutral-300'}`} style={{ height: `${most > 0 ? (Math.max(0, month.amount) / most) * 100 : 0}%` }} />
              </span>
              <span className="text-xs text-neutral-600">{monthName(month.month, 'short')}</span>
            </li>
          )
        })}
      </ul>
    </SummaryCard>
  )
}

/** The profit, and the sum that makes it, line by line so it can be checked. */
function ProfitSum({ profit }: { profit: ExpenseProfit }) {
  const left = profit.unpricedSales + profit.noCostSales
  const of = (value: number) => (profit.sales > 0 ? value / profit.sales : 0)
  return (
    <SummaryCard title="How your profit is worked out">
      <ul className="flex flex-col gap-3">
        <BarRow label="Sales" value={profit.sales} share={profit.sales > 0 ? 1 : 0} strong />
        <BarRow label="What those goods cost you" value={-profit.cost} share={of(profit.cost)} />
        <BarRow label="Stock used or written off" value={-profit.stockUsed} share={of(profit.stockUsed)} />
        <BarRow label="Expenses" value={-profit.expenses} share={of(profit.expenses)} />
        <li className="flex justify-between gap-3 border-t border-neutral-200 pt-3 text-sm font-semibold text-neutral-900">
          <span>Profit{profit.margin != null && profit.margin > 0 && `, ${Math.round(profit.margin * 100)}% of your sales`}</span>
          <span className="shrink-0 tabular-nums">{formatMoney(profit.profit)}</span>
        </li>
      </ul>
      {left > 0 && (
        <p className="mt-4 text-sm text-neutral-600">
          Leaves out {formatNumber(left)} {left === 1 ? 'sale' : 'sales'} with no price or no cost.{' '}
          <Link to="/app/sales" className="font-medium text-primary-700 underline underline-offset-2">
            Fix them on Sales
          </Link>
        </p>
      )}
      {profit.stockUsedNoCost > 0 && (
        <p className="mt-2 text-sm text-neutral-600">
          Stock used {formatNumber(profit.stockUsedNoCost)} {profit.stockUsedNoCost === 1 ? 'time' : 'times'} has no cost, so it isn&apos;t taken off.
        </p>
      )}
      {profit.roughCost && (
        <p className="mt-2 text-sm text-neutral-600">
          Some things you make have a typed cost and no recipe. If what went into them was also recorded as used, it counts twice.
        </p>
      )}
    </SummaryCard>
  )
}

function BarRow({ label, value, share, strong }: { label: string; value: number; share: number; strong?: boolean }) {
  return (
    <li>
      <div className="flex justify-between gap-3 text-sm">
        <span className={strong ? 'font-semibold text-neutral-900' : 'text-neutral-700'}>{label}</span>
        <span className={`shrink-0 tabular-nums ${strong ? 'font-semibold text-neutral-900' : 'text-neutral-900'}`}>{formatMoney(value === 0 ? 0 : value)}</span>
      </div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-neutral-100" aria-hidden="true">
        <div className={`h-full rounded-full ${strong ? 'bg-primary-600' : 'bg-neutral-400'}`} style={{ width: `${Math.min(100, Math.max(0, share * 100))}%` }} />
      </div>
    </li>
  )
}

/** What is said of an expense beside its name and amount: what it was for, and how it counts. */
function aboutIt(expense: Expense): string {
  return [
    expense.note && expense.label,
    expense.covers === 'MONTHLY' && 'Every month',
    expense.covers === 'YEAR' && `${formatMoney(expense.amount)} for a year`,
  ]
    .filter(Boolean)
    .join(' · ')
}

const FromTill = () => <span className="ml-2 rounded bg-neutral-100 px-1.5 py-0.5 text-xs font-medium text-neutral-700">From the till</span>

/** Every expense: rows on a phone, a table from a tablet up - one or the other, never both on the page. */
function ExpenseList({
  items,
  asRows,
  showBranch,
  onOpen,
}: {
  items: Expense[]
  asRows: boolean
  showBranch: boolean
  onOpen: (expense: Expense) => (() => void) | undefined
}) {
  const dayOf = (expense: Expense) => fromDateInputValue(expense.paidOn).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
  const branchOf = (expense: Expense) => (showBranch ? (expense.branchName ?? 'Whole company') : null)
  if (asRows) {
    return (
      <ul className="divide-y divide-neutral-100 rounded-lg border border-neutral-200 bg-white">
        {items.map((expense) => {
          const open = onOpen(expense)
          const row = 'flex w-full items-start justify-between gap-4 px-4 py-3 text-left'
          const body = (
            <>
              <span className="min-w-0">
                <span className="block text-sm font-medium break-words text-neutral-900">
                  {expense.note ?? expense.label}
                  {expense.fromTill && <FromTill />}
                </span>
                <span className="mt-0.5 block text-xs text-neutral-500">
                  {[dayOf(expense), aboutIt(expense), branchOf(expense), expense.addedBy].filter(Boolean).join(' · ')}
                </span>
              </span>
              <span className="shrink-0 text-sm font-semibold text-neutral-900 tabular-nums">{formatMoney(expense.counted)}</span>
            </>
          )
          return (
            <li key={expense.id} data-expense={expense.kind}>
              {open ? (
                <button type="button" onClick={open} className={`${row} hover:bg-neutral-50 focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:outline-none focus-visible:ring-inset`}>
                  {body}
                </button>
              ) : (
                <div className={row}>{body}</div>
              )}
            </li>
          )
        })}
      </ul>
    )
  }
  return (
    <div className="overflow-x-auto rounded-lg border border-neutral-200 bg-white">
      <table className="w-full text-sm">
        <thead className="border-b border-neutral-200 text-left text-[13px] text-neutral-600">
          <tr>
            <th scope="col" className="px-4 py-2.5 font-medium">Expense</th>
            <th scope="col" className="px-3 py-2.5 font-medium">Date</th>
            <th scope="col" className="px-3 py-2.5 font-medium">For</th>
            <th scope="col" className="px-3 py-2.5 font-medium">Added by</th>
            <th scope="col" className="px-4 py-2.5 text-right font-medium">Amount</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-neutral-100">
          {items.map((expense) => {
            const open = onOpen(expense)
            return (
              <tr key={expense.id} data-expense={expense.kind} onClick={open} className={`align-top ${open ? 'cursor-pointer hover:bg-neutral-50' : ''}`}>
                <th scope="row" className="px-4 py-2.5 text-left font-medium break-words text-neutral-900">
                  {open ? (
                    <button
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation()
                        open()
                      }}
                      className="rounded-sm text-left focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:outline-none"
                    >
                      {expense.note ?? expense.label}
                    </button>
                  ) : (
                    (expense.note ?? expense.label)
                  )}
                  {expense.fromTill && <FromTill />}
                </th>
                <td className="px-3 py-2.5 whitespace-nowrap text-neutral-700">{dayOf(expense)}</td>
                <td className="px-3 py-2.5 text-neutral-700">
                  {aboutIt(expense) || expense.label}
                  {showBranch && <span className="block text-xs text-neutral-500">{branchOf(expense)}</span>}
                </td>
                <td className="px-3 py-2.5 text-neutral-700">{expense.addedBy ?? '—'}</td>
                <td className="px-4 py-2.5 text-right font-semibold whitespace-nowrap text-neutral-900 tabular-nums">{formatMoney(expense.counted)}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
