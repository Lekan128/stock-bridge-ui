import { useEffect, useState, type ReactNode } from 'react'
import { usePushReceived } from '@/features/push/usePushReceived'
import { useSellingNav } from '@/features/selling/sellingNav'
import { useNavigate } from 'react-router-dom'
import { useApiQuery } from '@/data/useApiQuery'
import type { Branch } from '@/features/branches/types'
import { formatMoney } from '@/features/selling/money'
import { useOnlineStatus } from '@/hooks/useOnlineStatus'
import { billsApi, openFor, type BillSummary } from '@/features/selling/bills/billsApi'

/**
 * Tables, Bills or Counter, per phone: a waiter lives on Tables, a barman on Bills, a counter on Counter (owner,
 * 2026-11-19; Bills beside Tables, not under it, 2026-12-07). Tables is the floor; Bills is for someone who isn't at a
 * table (the bar, a takeaway, a room, a party); Counter is pay-now.
 */
export type TillMode = 'tables' | 'bills' | 'counter'
const MODE_KEY = 'till-mode'

/** Record a sale opens next on this (quick mode's Exit lands where it was). */
export function rememberTillMode(mode: TillMode): void {
  try {
    localStorage.setItem(MODE_KEY, mode)
  } catch {
    // A private window: it opens on the first one next time.
  }
}

/** A branch with tables has Tables. */
export function hasTablesAt(branch: Branch | null): boolean {
  return (branch?.tables?.length ?? 0) > 0
}

/**
 * What Record a sale offers at this branch: Tables, Bills and Counter where it has tables (a branch with tables always
 * keeps bills); Bills and Counter where the company keeps bills (V118); nothing to choose otherwise - just the counter.
 */
export function tillModesAt(branch: Branch | null, keepsBills: boolean): TillMode[] {
  if (!branch) return []
  if (hasTablesAt(branch)) return ['tables', 'bills', 'counter']
  return keepsBills ? ['bills', 'counter'] : []
}

/** The mode in use (null: counter only), choosing one, and the ones offered. `asked`: one the link asked for. */
export function useTillMode(
  branch: Branch | null,
  keepsBills = false,
  asked?: string | null,
): [TillMode | null, (mode: TillMode) => void, TillMode[]] {
  const modes = tillModesAt(branch, keepsBills)
  const [mode, setMode] = useState<string | null>(() => {
    if (asked === 'tables' || asked === 'bills' || asked === 'counter') {
      rememberTillMode(asked)
      return asked
    }
    try {
      return localStorage.getItem(MODE_KEY)
    } catch {
      return null
    }
  })
  function choose(next: TillMode) {
    setMode(next)
    rememberTillMode(next)
  }
  const current = modes.length === 0 ? null : modes.includes(mode as TillMode) ? (mode as TillMode) : modes[0]
  return [current, choose, modes]
}

/** "Ada" from "Ada Obi"; "ivy-full" from an email used as a name - short enough for a card. */
export function firstName(name: string): string {
  return name.trim().split(/\s+/)[0].split('@')[0]
}

/**
 * How an open bill looks, the same on a table's card and a bill's row, so it can be read without opening it (V103;
 * owner, 2026-12-07): amber while it's open, green once everything sent is served; a blue mark when something is ready
 * to go and get, "All served" when nothing is left to bring; a dashed edge once part is paid.
 */
export function billLook(bill: BillSummary) {
  const ready = bill.ready ?? []
  const served = !!bill.allServed && ready.length === 0
  const paid = bill.status === 'PAID'
  return {
    paid,
    state: ready.length > 0 ? 'ready' : served ? 'served' : 'open',
    ready,
    served,
    part: !paid && (bill.paid ?? 0) > 0,
    box: served ? 'border-accent-300 bg-accent-50' : 'border-warning-300 bg-warning-50',
    money: served ? 'text-accent-800' : 'text-warning-900',
    meta: served ? 'text-accent-800' : 'text-warning-800',
  } as const
}

/** Paid, or what a bill comes to: what's left once part is paid (Step 11), else what it comes to so far. */
export function billMoney(bill: BillSummary): string {
  if (bill.status === 'PAID') return 'Paid'
  return (bill.paid ?? 0) > 0 ? `${formatMoney(bill.left ?? 0)} left` : formatMoney(bill.toPay ?? bill.total)
}

/** "Kitchen ready" in blue, "Not served yet" once it's paid, or "All served" in green: one mark, however many areas. */
export function BillMark({ bill, className = '' }: { bill: BillSummary; className?: string }) {
  const { ready, served, paid } = billLook(bill)
  if (ready.length > 0) {
    return (
      <span className={`whitespace-nowrap rounded-full border border-primary-600 bg-primary-50 px-2 text-[11px] font-bold text-primary-700 ${className}`}>
        {ready.length === 1 ? `${ready[0]} ready` : `${ready.length} ready`}
      </span>
    )
  }
  if (paid) {
    return (
      <span className={`whitespace-nowrap rounded-full border border-warning-300 bg-white px-2 text-[11px] font-bold text-warning-900 ${className}`}>
        Not served yet
      </span>
    )
  }
  if (served) {
    return (
      <span className={`whitespace-nowrap rounded-full border border-accent-300 bg-white px-2 text-[11px] font-bold text-accent-800 ${className}`}>
        All served
      </span>
    )
  }
  return null
}

// 'bills' is called Tabs on screen (owner, 2026-12-07): a table has a bill, a person has a tab.
const MODE_WORD: Record<TillMode, string> = { tables: 'Tables', bills: 'Tabs', counter: 'Counter' }

/** "Tables · 2 | Bills · 4 | Counter" - each with what's open on it. */
export function TillModeSwitch({
  mode,
  modes,
  onChange,
  open,
}: {
  mode: TillMode
  modes: TillMode[]
  onChange: (mode: TillMode) => void
  open?: { tables: number; bills: number }
}) {
  const words = modes.map((value) => MODE_WORD[value].toLowerCase())
  const label = words.length > 2 ? `${words.slice(0, -1).join(', ')} or ${words[words.length - 1]}` : words.join(' or ')
  return (
    <div
      role="tablist"
      aria-label={label.charAt(0).toUpperCase() + label.slice(1)}
      className="inline-grid auto-cols-auto grid-flow-col gap-1 rounded-lg border border-neutral-200 bg-white p-0.5 text-sm font-semibold"
    >
      {modes.map((value) => {
        const count = value === 'counter' ? 0 : (open?.[value] ?? 0)
        return (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={mode === value}
            data-tour={value === 'counter' && mode !== 'counter' ? 'sale-counter' : undefined}
            onClick={() => onChange(value)}
            className={`min-h-9 rounded-md px-3 whitespace-nowrap ${mode === value ? 'bg-action text-white' : 'text-neutral-700 hover:bg-neutral-50'}`}
          >
            {count > 0 ? `${MODE_WORD[value]} · ${count}` : MODE_WORD[value]}
          </button>
        )
      })}
    </div>
  )
}

/** The open bills at a branch, and those paid with something still to serve; shared by the switch's count and the grid. */
export function useOpenBills(branchId: string | undefined) {
  const online = useOnlineStatus()
  return useApiQuery<BillSummary[]>({
    queryKey: ['bills', branchId ?? null],
    queryFn: () => billsApi.open(branchId!),
    fallbackError: "Couldn't load the open bills.",
    enabled: !!branchId && online,
    refetchInterval: 10_000,
  })
}

/**
 * Tables (V99, selling till Step 7): amber with a bill open - its total, how long and who opened it - white when free.
 * Tap one for its bill. Only the tables: bills for a name have their own Bills, beside it (owner, 2026-12-07).
 */
export function TablesView({ branch, header }: { branch: Branch; header: ReactNode }) {
  const navigate = useNavigate()
  const online = useOnlineStatus()
  const bills = useOpenBills(branch.id)
  const nav = useSellingNav()
  // "Table 5 · Kitchen: ready" on this phone: the grid shows it at once.
  usePushReceived('ticket-ready-', bills.refetch)
  const [, setNow] = useState(Date.now())
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000)
    return () => window.clearInterval(timer)
  }, [])
  const atTables = (bills.data ?? []).filter((bill) => bill.tableId)
  // New guests can have a bill while the last one's food is still coming: the open one is the table's.
  const byTable = new Map([...atTables].sort((a, b) => Number(b.status === 'PAID') - Number(a.status === 'PAID')).map((bill) => [bill.tableId!, bill]))

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-4 lg:h-full lg:overflow-y-auto lg:p-6" data-tables>
      {header}
      {!online && <p className="text-sm text-neutral-600">Tables need a connection, so every phone sees the same bills. Counter works offline.</p>}
      {bills.error && <p role="alert" className="text-sm text-danger-700">{bills.error}</p>}
      {/* Every card the same size (owner, 2026-11-19): rows as tall as the fullest card, each line on its own row. */}
      <ul className="grid auto-rows-fr grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))]" aria-label="Tables">
        {(branch.tables ?? []).map((table) => {
          const bill = byTable.get(table.id)
          const look = bill ? billLook(bill) : null
          return (
            <li key={table.id} className="min-w-0">
              <button
                type="button"
                onClick={() => navigate(nav.bill(`table=${table.id}`))}
                data-tour={`table-${table.name}`}
                className={`flex h-full min-h-16 w-full min-w-0 flex-col gap-0.5 rounded-lg border px-2.5 py-2 text-left tabular-nums ${
                  look ? `${look.box} ${look.part ? 'border-dashed' : ''}` : 'border-neutral-200 bg-white hover:border-primary-600'
                }`}
                data-table-state={look?.state ?? 'free'}
              >
                <span className="truncate text-sm font-semibold text-neutral-900" title={table.name}>
                  {table.name}
                </span>
                {bill && look && (
                  <>
                    <span className={`whitespace-nowrap text-sm font-semibold ${look.money}`}>{billMoney(bill)}</span>
                    <span className={`truncate text-xs ${look.meta}`}>
                      {openFor(bill.openedAt)}
                      {bill.openedByName ? ` · ${firstName(bill.openedByName)}` : ''}
                    </span>
                    <BillMark bill={bill} className="mt-auto self-start" />
                  </>
                )}
              </button>
            </li>
          )
        })}
      </ul>
      <ToCome open={atTables} what={(n) => (n === 1 ? 'table' : 'tables')} />
    </div>
  )
}

/** "2 tables open · ₦30,500 to come", "4 open · ₦38,500 to come": what the open bills still owe. */
export function ToCome({ open: all, what, className = '' }: { open: BillSummary[]; what?: (n: number) => string; className?: string }) {
  const open = all.filter((bill) => bill.status === 'OPEN')
  if (open.length === 0) return null
  return (
    <p className={`text-xs text-neutral-500 ${className}`}>
      {open.length} {what ? `${what(open.length)} ` : ''}open · {formatMoney(open.reduce((sum, bill) => sum + (bill.left ?? bill.toPay ?? bill.total), 0))} to come
    </p>
  )
}
