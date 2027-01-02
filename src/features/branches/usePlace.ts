import { useOptionalWorkingBranch } from '@/features/branches/useWorkingBranch'
import { useWorkArea } from '@/features/branches/workArea'

/** The branch and area being looked at, for a figure's cache key; not ready until the branches are known. */
export function usePlace(): { key: (string | null)[]; ready: boolean } {
  const branch = useOptionalWorkingBranch()
  const work = useWorkArea(branch && !branch.isAll ? branch.working : null)
  return { key: [branch?.isAll ? 'all' : (branch?.working?.id ?? null), work.area?.id ?? null], ready: !branch?.loading }
}
