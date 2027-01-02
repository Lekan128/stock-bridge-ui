import { useQueryClient } from '@tanstack/react-query'
import { billsApi } from '@/features/selling/bills/billsApi'
import { isAppError } from '@/types/api'

/** A paid bill that was just all served, and so left the list: which parts that tap served, to take back. */
export interface Served {
  label: string
  ticketIds: string[]
  at: number
}

/** Takes a Served back (owner, 2027-01-02): the paid bill is on the list again. Answers with what went wrong, or null. */
export function useUndoServed(): (served: Served) => Promise<string | null> {
  const queryClient = useQueryClient()
  return async ({ ticketIds }) => {
    try {
      for (const ticketId of ticketIds) {
        const bill = await billsApi.notServed(ticketId)
        queryClient.setQueryData(['bill', bill.summary.id], bill)
      }
      return null
    } catch (error) {
      return isAppError(error) ? error.message : "Couldn't undo that. Try again."
    } finally {
      await queryClient.invalidateQueries({ queryKey: ['bills'] })
    }
  }
}
