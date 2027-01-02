import { toDateInputValue, type DateRange } from '@/components/analytics/dateRange'
import { useAuth } from '@/auth/useAuth'
import { useApiQuery } from '@/data/useApiQuery'
import { useOptionalWorkingBranch } from '@/features/branches/useWorkingBranch'
import { expensesApi, type ExpenseReport } from '@/features/expenses/expensesApi'

/**
 * Expenses for some days at the branch being looked at - the Expenses page's and the dashboard's, one answer. The
 * server leaves profit out, and everyone else's expenses, for someone who may not see them.
 */
export function useExpenseReport(range: DateRange, enabled = true) {
  const { user } = useAuth()
  const branch = useOptionalWorkingBranch()
  const branchId = branch?.isMultiBranch && !branch.isAll ? branch.working?.id : undefined
  const report = useApiQuery<ExpenseReport>({
    queryKey: ['expenses', user?.type === 'tenant' ? user.id : null, toDateInputValue(range.from), toDateInputValue(range.to), branchId ?? 'all'],
    queryFn: () => expensesApi.report(range, branchId),
    fallbackError: "Couldn't load your expenses.",
    // Until the branches are known, asking would be asking for all of them.
    enabled: enabled && !branch?.loading,
    keepPrevious: true,
  })
  return { ...report, branchId }
}
