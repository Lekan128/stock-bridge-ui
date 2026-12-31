import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Download, Plus } from 'lucide-react'
import { PERMISSIONS } from '@/auth/permissions'
import { useAuth } from '@/auth/useAuth'
import { DateRangeControl } from '@/components/analytics/DateRangeControl'
import { defaultDateRange, fromDateInputValue, toDateInputValue, type DateRange } from '@/components/analytics/dateRange'
import { formatDateRange } from '@/components/analytics/formatters'
import { Button } from '@/components/Button'
import { useToast } from '@/components/useToast'
import { useApiQuery } from '@/data/useApiQuery'
import { useOptionalWorkingBranch } from '@/features/branches/useWorkingBranch'
import { ExpenseSheet } from '@/features/expenses/ExpenseSheet'
import { expensesApi, type Expense, type ExpenseProfit, type ExpenseReport } from '@/features/expenses/expensesApi'
import { formatNumber } from '@/features/products/unitCopy'
import { formatMoney } from '@/features/selling/money'
import { isAppError } from '@/types/api'
import { downloadBlob } from '@/utils/downloadBlob'

/**
 * Expenses (V126; owner, 2026-12-31): what the business spends, with the profit after it worked out on top, line by
 * line, so the figure can be checked. Someone who adds expenses without seeing profit sees only their own.
 */
export function ExpensesPage() {
  const { user } = useAuth()
  const { showToast } = useToast()
  const permissions = user?.type === 'tenant' ? user.permissions : []
  const canRecord = permissions.includes(PERMISSIONS.RECORD_EXPENSES)
  const seesProfit = permissions.includes(PERMISSIONS.VIEW_ANALYTICS)
  const branch = useOptionalWorkingBranch()
  const branchId = branch?.isMultiBranch && !branch.isAll ? branch.working?.id : undefined
  const [range, setRange] = useState<DateRange>(defaultDateRange)
  const [open, setOpen] = useState<Expense | 'new' | null>(null)
  const [busy, setBusy] = useState<string | null>(null)

  const report = useApiQuery<ExpenseReport>({
    queryKey: [
      'expenses',
      user?.type === 'tenant' ? user.id : null,
      toDateInputValue(range.from),
      toDateInputValue(range.to),
      branchId ?? 'all',
    ],
    queryFn: () => expensesApi.report(range, branchId),
    fallbackError: "Couldn't load your expenses.",
    // Until the branches are known, asking would be asking for all of them.
    enabled: !branch?.loading,
    keepPrevious: true,
  })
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

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold text-neutral-900 lg:text-2xl">Expenses</h1>
          <p className="mt-1 text-sm text-neutral-500">{formatDateRange(range.from, range.to)}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <DateRangeControl value={range} onChange={setRange} />
          <Button
            variant="secondary"
            loading={busy === 'export'}
            onClick={() => void act('export', async () => downloadBlob(await expensesApi.export(range, branchId), 'expenses.xlsx'), 'Expenses downloaded.')}
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            Export
          </Button>
          {canRecord && (
            <Button variant="action" onClick={() => setOpen('new')}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add an expense
            </Button>
          )}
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
          {canRecord &&
            data.due.map((expense) => (
              <section
                key={expense.id}
                aria-label={`${expense.label}, monthly`}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-neutral-200 bg-white px-4 py-3"
                data-expense-due
              >
                <p className="text-sm text-neutral-800">
                  <span className="font-semibold">{expense.note ?? expense.label}</span>, {formatMoney(expense.amount)} every month. Paid this month?
                </p>
                <div className="flex gap-2">
                  <Button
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

          {data.profit ? (
            <ProfitCard profit={data.profit} />
          ) : (
            <section aria-label="Total spent">
              <p className="text-3xl font-semibold text-neutral-900 tabular-nums" data-expenses-total>
                {formatMoney(data.total)}
              </p>
              <p className="text-sm text-neutral-600">{seesProfit ? 'Spent' : 'Added by you'}</p>
            </section>
          )}

          {data.wholeCompanyLeftOut != null && (
            <p className="text-sm text-neutral-600" data-whole-company>
              Leaves out {formatMoney(data.wholeCompanyLeftOut)} paid for the whole company. See All branches for the full figure.
            </p>
          )}

          {data.byKind.length > 1 && (
            <section aria-labelledby="where-it-went" className="rounded-lg border border-neutral-200 bg-white p-4">
              <h2 id="where-it-went" className="text-sm font-semibold text-neutral-900">
                Where it went
              </h2>
              <dl className="mt-3 flex flex-col gap-3">
                {data.byKind.map((row) => (
                  <BarRow key={row.kind} label={row.label} value={row.amount} share={data.total > 0 ? row.amount / data.total : 0} />
                ))}
              </dl>
            </section>
          )}

          {data.items.length === 0 ? (
            <div className="rounded-lg border border-dashed border-neutral-300 bg-white px-4 py-8 text-center text-sm text-neutral-600">
              <p>No expenses in these days.</p>
              {canRecord && <p className="mt-1">Add what you pay to run the business, like rent, salaries or transport.</p>}
            </div>
          ) : (
            <section aria-label="Every expense">
              <ul className="divide-y divide-neutral-100 rounded-lg border border-neutral-200 bg-white">
                {data.items.map((expense) => (
                  <ExpenseRow
                    key={expense.id}
                    expense={expense}
                    showBranch={branch?.isMultiBranch ?? false}
                    onOpen={canRecord && (!expense.fromTill || seesProfit) ? () => setOpen(expense) : undefined}
                  />
                ))}
              </ul>
              {data.truncated && (
                <p className="mt-2 text-xs text-neutral-500">
                  The latest {formatNumber(data.items.length)} are listed. The totals cover every one; choose fewer days to see the rest.
                </p>
              )}
            </section>
          )}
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

/** The profit, and the sum that makes it. */
function ProfitCard({ profit }: { profit: ExpenseProfit }) {
  const left = profit.unpricedSales + profit.noCostSales
  const of = (value: number) => (profit.sales > 0 ? value / profit.sales : 0)
  return (
    <section aria-label="Profit" className="rounded-lg border border-neutral-200 bg-white p-4">
      <p className="text-sm font-medium text-neutral-600">Profit</p>
      <p className="text-3xl font-semibold text-neutral-900 tabular-nums" data-profit>
        {formatMoney(profit.profit)}
      </p>
      {profit.margin != null && profit.margin > 0 && (
        <p className="text-sm text-neutral-600">{Math.round(profit.margin * 100)}% of your sales</p>
      )}
      <dl className="mt-4 flex flex-col gap-3">
        <BarRow label="Sales" value={profit.sales} share={profit.sales > 0 ? 1 : 0} strong />
        <BarRow label="What those goods cost you" value={-profit.cost} share={of(profit.cost)} />
        <BarRow label="Stock used or written off" value={-profit.stockUsed} share={of(profit.stockUsed)} />
        <BarRow label="Expenses" value={-profit.expenses} share={of(profit.expenses)} />
      </dl>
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
    </section>
  )
}

function BarRow({ label, value, share, strong }: { label: string; value: number; share: number; strong?: boolean }) {
  return (
    <div>
      <div className="flex justify-between gap-3 text-sm">
        <dt className={strong ? 'font-semibold text-neutral-900' : 'text-neutral-700'}>{label}</dt>
        <dd className={`shrink-0 tabular-nums ${strong ? 'font-semibold text-neutral-900' : 'text-neutral-900'}`}>{formatMoney(value === 0 ? 0 : value)}</dd>
      </div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-neutral-100" aria-hidden="true">
        <div className={`h-full rounded-full ${strong ? 'bg-primary-600' : 'bg-neutral-400'}`} style={{ width: `${Math.min(100, Math.max(0, share * 100))}%` }} />
      </div>
    </div>
  )
}

function ExpenseRow({ expense, showBranch, onOpen }: { expense: Expense; showBranch: boolean; onOpen?: () => void }) {
  const day = fromDateInputValue(expense.paidOn).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
  const about = [
    day,
    expense.note && expense.label,
    showBranch && (expense.branchName ?? 'Whole company'),
    expense.covers === 'MONTHLY' && 'Every month',
    expense.covers === 'YEAR' && `${formatMoney(expense.amount)} for a year`,
    expense.addedBy,
  ].filter(Boolean)
  const body = (
    <>
      <span className="min-w-0">
        <span className="block text-sm font-medium break-words text-neutral-900">
          {expense.note ?? expense.label}
          {expense.fromTill && <span className="ml-2 rounded bg-neutral-100 px-1.5 py-0.5 text-xs font-medium text-neutral-700">From the till</span>}
        </span>
        <span className="mt-0.5 block text-xs text-neutral-500">{about.join(' · ')}</span>
      </span>
      <span className="shrink-0 text-sm font-semibold text-neutral-900 tabular-nums">{formatMoney(expense.counted)}</span>
    </>
  )
  const row = 'flex w-full items-start justify-between gap-4 px-4 py-3 text-left'
  return (
    <li data-expense={expense.kind}>
      {onOpen ? (
        <button type="button" onClick={onOpen} className={`${row} hover:bg-neutral-50 focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:outline-none focus-visible:ring-inset`}>
          {body}
        </button>
      ) : (
        <div className={row}>{body}</div>
      )}
    </li>
  )
}
