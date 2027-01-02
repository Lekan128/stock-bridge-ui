import { withDates, type DateRange } from '@/components/analytics/dateRange'
import { formatDateRange } from '@/components/analytics/formatters'
import { PartsBar, PartsList, type Part } from '@/components/summary/bars'
import { SummaryCard } from '@/components/summary/SummaryCard'
import type { ExpenseProfit, ExpenseReport } from '@/features/expenses/expensesApi'
import { formatMoney } from '@/features/selling/money'
import { currencySign } from '@/utils/money'

/** Profit this month, or on the dates picked, and where the rest went, the same sum as the Expenses page's. Only for VIEW_ANALYTICS. */
export function ProfitCard({ report, error, range }: { report: ExpenseReport | undefined; error: string | null; range: DateRange }) {
  const profit = report?.profit
  const thisMonth = range.preset === 'thisMonth'
  return (
    <SummaryCard title={thisMonth ? 'Profit this month' : 'Profit'} link={{ to: withDates('/app/expenses', range), label: 'See expenses' }}>
      {error && !report && <p className="text-sm text-danger-700">{error}</p>}
      {!report && !error && <div className="h-40 animate-pulse rounded-md bg-neutral-100" />}
      {profit && (
        <>
          <p className="text-3xl font-semibold text-neutral-900 tabular-nums" data-dashboard-profit>
            {formatMoney(profit.profit)}
          </p>
          <p className="mt-1 text-sm text-neutral-600">{thisMonth ? '' : `${formatDateRange(range.from, range.to)} · `}After goods, stock used and expenses</p>
          <Split profit={profit} />
          <WholeCompanyNote report={report} />
        </>
      )}
    </SummaryCard>
  )
}

export function WholeCompanyNote({ report }: { report: ExpenseReport | undefined }) {
  if (report?.wholeCompanyLeftOut == null) return null
  return <p className="mt-3 text-[13px] text-neutral-600">Leaves out {formatMoney(report.wholeCompanyLeftOut)} paid for the whole company.</p>
}

function Split({ profit }: { profit: ExpenseProfit }) {
  const amounts = [profit.cost, profit.expenses, profit.stockUsed, profit.profit]
  if (profit.sales === 0 && amounts.every((amount) => amount === 0)) return null
  // A share of each 100 only means something when every part is a part: nothing below zero, and something sold.
  const shares = profit.sales > 0 && amounts.every((amount) => amount >= 0)
  const hundred = shares ? outOfHundred(amounts) : null
  const names: Pick<Part, 'key' | 'label' | 'color' | 'strong'>[] = [
    { key: 'goods', label: 'Paid for the goods', color: 'bg-primary-900' },
    { key: 'expenses', label: 'Went on expenses', color: 'bg-primary-500' },
    { key: 'used', label: 'Stock used or written off', color: 'bg-neutral-400' },
    { key: 'profit', label: 'Is your profit', color: 'bg-accent-600', strong: true },
  ]
  const parts = names.map((name, i) => ({ ...name, value: amounts[i], text: hundred ? `${currencySign()}${hundred[i]}` : formatMoney(amounts[i]) }))
  if (!hundred) {
    return (
      <div className="mt-4">
        <PartsList parts={[{ key: 'sales', label: 'Sales', color: 'bg-neutral-200', value: profit.sales, text: formatMoney(profit.sales) }, ...parts.slice(0, 3)]} />
      </div>
    )
  }
  return (
    <div className="mt-4 flex flex-col gap-2">
      <PartsBar parts={parts} />
      <p className="text-[13px] text-neutral-600">Out of every {currencySign()}100 you sold</p>
      <PartsList parts={parts} />
    </div>
  )
}

/** Whole numbers that still add up to 100: what rounding leaves over goes to the parts that lost the most. */
function outOfHundred(amounts: number[]): number[] {
  const total = amounts.reduce((sum, amount) => sum + amount, 0)
  const exact = amounts.map((amount) => (amount / total) * 100)
  const whole = exact.map(Math.floor)
  const order = exact.map((value, i) => ({ i, left: value - whole[i] })).sort((a, b) => b.left - a.left)
  const left = 100 - whole.reduce((sum, value) => sum + value, 0)
  for (const { i } of order.slice(0, left)) whole[i] += 1
  return whole
}
