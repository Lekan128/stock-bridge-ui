import { api } from '@/api/client'
import { toApiDateTime, toDateInputValue, type DateRange } from '@/components/analytics/dateRange'

export type ExpenseKind = 'RENT' | 'SALARIES' | 'POWER' | 'TRANSPORT' | 'REPAIRS' | 'INTERNET' | 'ADVERTISING' | 'OTHER'
export type ExpenseCovers = 'ONCE' | 'MONTHLY' | 'YEAR'

export const EXPENSE_KINDS: { value: ExpenseKind; label: string }[] = [
  { value: 'RENT', label: 'Rent' },
  { value: 'SALARIES', label: 'Salaries' },
  { value: 'POWER', label: 'Fuel and power' },
  { value: 'TRANSPORT', label: 'Transport' },
  { value: 'REPAIRS', label: 'Repairs' },
  { value: 'INTERNET', label: 'Internet and phone' },
  { value: 'ADVERTISING', label: 'Advertising' },
  { value: 'OTHER', label: 'Other' },
]

/** One expense. Absent fields are omitted by the API, never null. */
export interface Expense {
  id: string
  /** Taken out of a drawer as "A cost": only what it was for can be changed here. */
  fromTill: boolean
  kind: ExpenseKind
  label: string
  note?: string
  /** What was paid, and how much of it counts in the days asked for (a year's rent: a twelfth a month). */
  amount: number
  counted: number
  /** "2026-12-31" */
  paidOn: string
  covers: ExpenseCovers
  /** Absent for the whole company's. */
  branchId?: string
  branchName?: string
  addedBy?: string
}

export interface ExpenseProfit {
  sales: number
  cost: number
  stockUsed: number
  expenses: number
  profit: number
  margin?: number
  unpricedSales: number
  noCostSales: number
  stockUsedNoCost: number
  roughCost: boolean
}

export interface ExpenseReport {
  /** Absent for someone who doesn't see profit, and at a company that records no sales. */
  profit?: ExpenseProfit
  total: number
  byKind: { kind: ExpenseKind; label: string; amount: number }[]
  items: Expense[]
  /** Monthly expenses not added this month yet. */
  due: Expense[]
  /** At one branch: the whole company's own expenses, not counted here. */
  wholeCompanyLeftOut?: number
  /** The last six months' totals, oldest first, ending with the month asked for ("2026-12"). */
  months?: { month: string; amount: number }[]
  truncated: boolean
}

export interface ExpenseEntry {
  /** Made on the device, so a save sent twice is one expense. */
  id?: string
  amount: number
  kind: ExpenseKind
  paidOn: string
  covers: ExpenseCovers
  branchId?: string
  wholeCompany: boolean
  note?: string
}

/**
 * The moments sales are read over, and the same days by this device's calendar for expenses. The branch comes from the
 * page, not `viewingBranchId()`: that is set after a page's first request, which would then be the whole company's.
 */
const query = (range: DateRange, branchId: string | undefined) => ({
  from: toApiDateTime(range.from),
  to: toApiDateTime(range.to),
  firstDay: toDateInputValue(range.from),
  lastDay: toDateInputValue(range.to),
  branchId,
})

export const expensesApi = {
  report: (range: DateRange, branchId?: string) => api.get<ExpenseReport>('/api/expenses', { params: query(range, branchId) }).then((r) => r.data),
  export: (range: DateRange, branchId?: string) =>
    api.get('/api/expenses/export', { params: query(range, branchId), responseType: 'blob' }).then((r) => r.data as Blob),
  add: (entry: ExpenseEntry) => api.post('/api/expenses', entry),
  change: (id: string, entry: ExpenseEntry) => api.put(`/api/expenses/${id}`, entry),
  remove: (id: string) => api.delete(`/api/expenses/${id}`),
  /** This month's of a monthly expense. */
  addAgain: (id: string) => api.post(`/api/expenses/${id}/again`),
  stopRepeating: (id: string) => api.post(`/api/expenses/${id}/stop`),
  sayWhatFor: (id: string, kind: ExpenseKind) => api.put(`/api/expenses/till/${id}`, { kind }),
}
