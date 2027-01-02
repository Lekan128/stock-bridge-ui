import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { Plus, Search, X } from 'lucide-react'
import type { Branch } from '@/features/branches/types'
import { usePushReceived } from '@/features/push/usePushReceived'
import { openFor, type BillSummary } from '@/features/selling/bills/billsApi'
import { BillMark, ToCome, billLook, billMoney, firstName, useOpenBills } from '@/features/selling/bills/TablesView'
import { useSellingNav } from '@/features/selling/sellingNav'
import { useKeyboardInset } from '@/hooks/useKeyboardInset'
import { useOnlineStatus } from '@/hooks/useOnlineStatus'

/** From this many open tabs a search box comes: fewer all fit on a phone screen (owner, 2026-12-07). */
export const SEARCH_FROM = 8

/** "Mr  Tunde", "mr tunde" and "MrTunde" are one name (as the API's BillService.nameKey reads it). */
function nameKey(name: string): string {
  return name.replace(/\s+/g, '').toLowerCase()
}

/**
 * Tabs (V118, set-up step 3c; mock-up row 5; called Bills in the code and the API): a bill kept open for someone who
 * isn't at a table - the bar, a takeaway, a room, a party. "Tab" is the bar's word for it (owner, 2026-12-07), so a
 * table's bill and a person's tab are never mixed up. Beside Tables, never under it. The oldest first, so one left
 * open since yesterday is at the top. On a phone New tab
 * is pinned to the bottom, in reach of the thumb, as the counter's and a table's main buttons are; tapped, it becomes
 * the name box and rides on the keyboard. A search box comes once there are more tabs than fit on the screen.
 */
export function BillsView({ branch, header }: { branch: Branch; header: ReactNode }) {
  const online = useOnlineStatus()
  const bills = useOpenBills(branch.id)
  // "Mr Tunde · Kitchen: ready" on this phone: the list shows it at once.
  usePushReceived('ticket-ready-', bills.refetch)
  const [, setNow] = useState(Date.now())
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000)
    return () => window.clearInterval(timer)
  }, [])
  const [naming, setNaming] = useState(false)
  const [find, setFind] = useState('')
  const named = (bills.data ?? []).filter((bill) => !bill.tableId)
  const searchable = named.length >= SEARCH_FROM
  const looking = searchable ? find.trim() : ''
  const shown = looking ? named.filter((bill) => nameKey(bill.label).includes(nameKey(looking))) : named
  const none = bills.data !== undefined && named.length === 0

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-4 pb-32 md:pb-0 lg:h-full lg:overflow-y-auto lg:p-6" data-bills>
      {header}
      {!online && <p className="text-sm text-neutral-600">Tabs need a connection, so every phone sees the same tabs. Counter works offline.</p>}
      {bills.error && (
        <p role="alert" className="text-sm text-danger-700">
          {bills.error}
        </p>
      )}
      {searchable && !naming && (
        <div className="relative max-w-xl">
          <Search className="pointer-events-none absolute top-3 left-3 h-5 w-5 text-neutral-500" aria-hidden="true" />
          <label htmlFor="find-bill" className="sr-only">
            Find a tab
          </label>
          <input
            id="find-bill"
            type="search"
            value={find}
            onChange={(event) => setFind(event.target.value)}
            placeholder="Find a tab"
            className="h-11 w-full rounded-md border border-neutral-300 bg-white pr-3 pl-10 text-base"
          />
        </div>
      )}
      {none && (
        <div className="flex flex-col gap-1">
          <h2 className="text-lg font-semibold text-neutral-900">No open tabs</h2>
          <p className="text-sm text-neutral-600">
            A tab stays open for a customer, a room or a group. Add to it each time they order, and take payment when they’re done.
          </p>
        </div>
      )}
      <NewBillBar named={named} online={online} naming={naming} onNaming={setNaming} />
      <div className={naming ? 'pointer-events-none opacity-45' : ''} aria-hidden={naming || undefined}>
        {shown.length > 0 && <BillRows bills={shown} label="Open tabs" typed={looking} />}
        {looking && shown.length === 0 && <p className="text-sm text-neutral-600">No open tab matches “{looking}”.</p>}
      </div>
    </div>
  )
}

/**
 * New tab: pinned to the bottom of a phone, above the list on anything wider. Tapped, it becomes "Who is the tab
 * for?" and follows the keyboard up. Tabs already open with a name like it show just above, to tap instead; a name
 * that already has one (capitals and spaces ignored) offers only that tab - two open tabs for one name get mixed up.
 */
function NewBillBar({
  named,
  online,
  naming,
  onNaming,
}: {
  named: BillSummary[]
  online: boolean
  naming: boolean
  onNaming: (naming: boolean) => void
}) {
  const navigate = useNavigate()
  const nav = useSellingNav()
  const keyboard = useKeyboardInset(naming)
  const [name, setName] = useState('')
  const typed = name.trim().replace(/\s+/g, ' ')
  const key = nameKey(typed)
  const taken = key ? named.find((bill) => bill.status === 'OPEN' && nameKey(bill.label) === key) : undefined
  const like = taken ? [taken] : key ? named.filter((bill) => bill.status === 'OPEN' && nameKey(bill.label).includes(key)).slice(0, 3) : []

  function cancel() {
    setName('')
    onNaming(false)
  }
  function submit(event: FormEvent) {
    event.preventDefault()
    if (taken) navigate(nav.bill(`id=${taken.id}`))
    else if (typed) navigate(nav.bill(`name=${encodeURIComponent(typed)}`))
  }

  return (
    <div
      className={`fixed inset-x-0 bottom-0 z-20 flex flex-col gap-2 border-t border-neutral-200 bg-white px-4 pt-2 md:static md:z-auto md:max-w-xl md:border-0 md:bg-transparent md:p-0 ${
        naming ? 'pb-2.5 shadow-[0_-4px_12px_rgba(0,0,0,0.06)] md:shadow-none' : 'pb-[calc(0.5rem+env(safe-area-inset-bottom))]'
      }`}
      // Following the keyboard: Safari and Chrome leave the page its height and cover the bottom of it.
      style={naming && keyboard > 0 ? { bottom: keyboard } : undefined}
      data-new-bill
    >
      {naming ? (
        <form className="flex flex-col gap-2" onSubmit={submit}>
          {taken ? (
            <p className="text-sm text-neutral-900">
              <span className="font-semibold">{taken.label}</span> already has an open tab. Tap it to add to it.
            </p>
          ) : (
            like.length > 0 && <p className="text-xs text-neutral-500">Already open</p>
          )}
          {like.length > 0 && <BillRows bills={like} label="Open tabs like it" typed={typed} />}
          <label htmlFor="bill-name" className="text-sm font-semibold text-neutral-900">
            Who is the tab for?
          </label>
          <div className="flex gap-2">
            <input
              id="bill-name"
              autoFocus
              value={name}
              maxLength={60}
              autoComplete="off"
              enterKeyHint="go"
              onChange={(event) => setName(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Escape') cancel()
              }}
              placeholder="Mr Tunde, Room 12"
              className="h-11 min-w-0 flex-1 rounded-md border border-neutral-300 bg-white px-3 text-base focus:border-primary-600"
            />
            <button
              type="button"
              onClick={cancel}
              aria-label="Cancel"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md border border-neutral-300 bg-white text-neutral-600 hover:bg-neutral-50"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
          {typed && !taken && (
            <button
              type="submit"
              disabled={!online}
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-md bg-action px-4 text-[15px] font-semibold text-white disabled:opacity-50"
            >
              <Plus className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span className="truncate">Start a tab for “{typed}”</span>
            </button>
          )}
        </form>
      ) : (
        <>
          <ToCome open={named} className="text-center md:order-last md:text-left" />
          <button
            type="button"
            onClick={() => onNaming(true)}
            disabled={!online}
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-md bg-action px-5 text-[15px] font-semibold text-white disabled:opacity-50 md:w-auto md:self-start"
          >
            <Plus className="h-5 w-5" aria-hidden="true" />
            New tab
          </button>
        </>
      )}
    </div>
  )
}

/** "Mr Tunde" with what was typed marked: "<mark>Mr Tun</mark>de". */
function Marked({ text, typed }: { text: string; typed?: string }) {
  const at = typed ? text.toLowerCase().indexOf(typed.toLowerCase()) : -1
  if (!typed || at < 0) return <>{text}</>
  return (
    <>
      {text.slice(0, at)}
      <mark className="rounded-sm bg-warning-100 text-inherit">{text.slice(at, at + typed.length)}</mark>
      {text.slice(at + typed.length)}
    </>
  )
}

/**
 * Open tabs as rows: who, how long and who opened it, and what's left to pay - in a table's colours, so each says
 * how it's going without opening it: amber while open, green once all is served, a blue mark when something is ready
 * to go and get, a dashed edge once part is paid. Tap one to add to it, send it, print it or take payment.
 */
export function BillRows({ bills, label, typed }: { bills: BillSummary[]; label: string; typed?: string }) {
  const navigate = useNavigate()
  const nav = useSellingNav()
  return (
    <ul className="flex flex-col gap-1.5" aria-label={label}>
      {bills.map((bill) => {
        const look = billLook(bill)
        return (
          <li key={bill.id}>
            <button
              type="button"
              onClick={() => navigate(nav.bill(`id=${bill.id}`))}
              data-bill={bill.label}
              data-bill-state={look.state}
              className={`flex min-h-14 w-full items-center gap-3 rounded-lg border px-3 py-2 text-left tabular-nums ${look.box} ${look.part ? 'border-dashed' : ''}`}
            >
              <span className="flex min-w-0 flex-col gap-0.5">
                <span className="truncate text-[15px] font-semibold text-neutral-900">
                  <Marked text={bill.label} typed={typed} />
                </span>
                <span className={`truncate text-xs ${look.meta}`}>
                  {openFor(bill.openedAt)}
                  {bill.openedByName ? ` · ${firstName(bill.openedByName)}` : ''}
                </span>
              </span>
              <span className="ml-auto flex shrink-0 flex-col items-end gap-1">
                <span className={`text-[15px] font-semibold whitespace-nowrap ${look.money}`}>
                  {look.paid && look.ready.length === 0 ? 'Paid · not served yet' : billMoney(bill)}
                </span>
                {!(look.paid && look.ready.length === 0) && <BillMark bill={bill} />}
              </span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}
