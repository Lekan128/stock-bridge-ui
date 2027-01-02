import { useNavigate } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { Button } from '@/components/Button'
import { useApiQuery } from '@/data/useApiQuery'
import { billsApi, unserved, type Bill } from '@/features/selling/bills/billsApi'
import { useOpenBills } from '@/features/selling/bills/TablesView'
import type { SaleDetail } from '@/features/selling/sales/types'
import { useSellingNav } from '@/features/selling/sellingNav'

/** What paying a bill hands its receipt: it was paid just now. */
export interface JustPaid {
  justPaid: true
}

/**
 * What's next after a sale (owner, 2027-01-02): what is still to be served from its tab or table, a tap away and kept
 * up to date as the kitchen marks it ready; then Next sale, back to the Tables or Tabs it came from. Read from the sale
 * itself, so it's there after a refresh or on another device; a receipt from another day has nothing next.
 */
export function AfterPaying({ sale, justPaid }: { sale: SaleDetail; justPaid: boolean }) {
  const nav = useSellingNav()
  const navigate = useNavigate()
  const isBill = !!sale.billFor
  // A bill and the sale it became share one id.
  const bill = useApiQuery<Bill>({
    queryKey: ['bill', sale.saleId],
    queryFn: () => billsApi.get(sale.saleId),
    fallbackError: "Couldn't check what is still to serve.",
    enabled: isBill,
    refetchInterval: 20_000,
  })
  // The list knows which paid ones are still waiting: one never marked served is let go after a day.
  const listed = useOpenBills(bill.data?.summary.branchId).data?.some((one) => one.id === sale.saleId) ?? false
  const cancelled = sale.cancelState === 'CANCELLED' || sale.lines.every((line) => line.cancelled)
  const waiting = !cancelled && (justPaid || listed) ? unserved(bill.data) : []
  const today = new Date(sale.occurredAt).toDateString() === new Date().toDateString()
  if (!today && !justPaid && !listed) return null
  const atTable = !!bill.data?.summary.tableId
  const areas = (sends: typeof waiting) => [...new Set(sends.map((send) => send.areaName))].join(', ')
  const ready = waiting.filter((send) => send.readyAt)
  return (
    <div className="flex flex-col gap-3" data-after-paying>
      {waiting.length > 0 && (
        <button
          type="button"
          onClick={() => navigate(nav.bill(`id=${sale.saleId}`))}
          className={`flex min-h-14 w-full items-center justify-between gap-3 rounded-lg border px-4 py-2.5 text-left focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:outline-none ${
            ready.length > 0 ? 'border-primary-300 bg-primary-50 text-primary-900' : 'border-warning-300 bg-warning-50 text-warning-900'
          }`}
        >
          <span>
            <span className="block text-base font-semibold">{bill.data?.summary.label} is not served yet</span>
            <span className="block text-sm">
              {ready.length > 0 ? `${areas(ready)}: ready to take` : `${areas(waiting)}: not ready yet`}
            </span>
          </span>
          <span className="flex shrink-0 items-center gap-1 text-sm font-semibold">
            Open {atTable ? 'bill' : 'tab'}
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </span>
        </button>
      )}
      <Button variant="secondary" onClick={() => navigate(!bill.data ? nav.home : atTable ? nav.tables : nav.bills)} className="min-h-12 text-base">
        Next sale
      </Button>
    </div>
  )
}
