import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { PERMISSIONS } from '@/auth/permissions'
import { useAuth } from '@/auth/useAuth'
import { Button } from '@/components/Button'
import { useToast } from '@/components/useToast'
import { BRANCHES_KEY } from '@/features/branches/BranchProvider'
import { useWorkingBranch } from '@/features/branches/useWorkingBranch'
import { syncCatalog } from '@/features/catalog/catalogStore'
import { formatDate } from '@/features/company/formatters'
import { LegacyPriceReviewSheet } from '@/features/selling/components/LegacyPriceReviewSheet'
import { PriceSheetLink } from '@/features/selling/components/PriceSheetLink'
import { sellingApi } from '@/features/selling/sellingApi'
import type { SellingSettings } from '@/features/selling/types'
import { useSellingSettings } from '@/features/selling/useSellingSettings'
import { ReachTag, SettingLine, SettingSwitch, StatePill } from '@/features/settings/parts'
import { useOnlineStatus } from '@/hooks/useOnlineStatus'
import { isAppError } from '@/types/api'

/**
 * Settings → Selling (SETTINGS_WAYFINDING_PLAN.md §4.1; was "How you use your stock" on the Company page). The lines,
 * in the order Settings shows them, with each description a picture from the work itself (§4.4).
 *
 * - A switch acts at once (no "are you sure"); turning something off hides screens and deletes nothing.
 * - Company-wide: changed by whoever holds MANAGE_COMPANY_PROFILE, as the API. Everyone else sees On or Off; the page
 *   says once who sets these.
 * - A line that needs Record sales stays in its place, greyed, while it's off (perceived stability, §4.5).
 * - Changing waits for a connection (Pattern C part 5).
 *
 * `slots` are the lines Settings builds from each branch (Tables, Tickets, Charges, Payment accounts, Categories),
 * placed between the switches here so the order is the one people learn.
 */
export const SELLING_WORDS = {
  sales: 'Your till on any phone: ring up what you sell, stock goes down by itself, and you see each day’s takings.',
  make: 'Your recipes: selling a plate of jollof takes its rice, oil and tomatoes out of stock.',
  tabs: 'Like a bar tab: kept open for someone not at a table, a customer at the bar, a room or a party, and paid when they’re done.',
  cash: 'Count the cash drawer when the day starts and when it ends, so any difference shows. Cash only: transfers and POS go straight to your accounts.',
  prices: 'Like each branch having its own menu board.',
}

export function SellingLines({
  slots,
}: {
  slots: { tables?: ReactNode; tickets?: ReactNode; charges?: ReactNode; accounts?: ReactNode; categories?: ReactNode }
}) {
  const { user } = useAuth()
  const { showToast } = useToast()
  const online = useOnlineStatus()
  const { data: settings, setData, refetch } = useSellingSettings()
  const { isMultiBranch } = useWorkingBranch()
  // Settings always reads the switches afresh, rather than trusting the minute-old copy every other screen shares:
  // this is where people check what is true.
  useEffect(() => {
    refetch()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const [saving, setSaving] = useState(false)
  const [reviewOpen, setReviewOpen] = useState(false)

  const permissions = user?.type === 'tenant' ? user.permissions : []
  const canChange = permissions.includes(PERMISSIONS.MANAGE_COMPANY_PROFILE)
  const canPrice = permissions.includes(PERMISSIONS.MANAGE_PRODUCTS)

  if (!settings || !settings.available) return null
  const on = settings.sellsStock
  const reviewWaiting = on && canPrice && settings.legacyPriceCount > 0
  const every = isMultiBranch ? <ReachTag>Every branch</ReachTag> : null

  async function change(next: boolean) {
    setSaving(true)
    try {
      setData(await sellingApi.update({ sellsStock: next, source: 'OWNER' }))
      if (next) {
        showToast('Record sales is on. Products can now have a selling price.', 'success')
      } else {
        showToast('Record sales is off. Your prices and sales are kept.', 'info', {
          action: { label: 'Undo', onAction: () => void change(true) },
        })
      }
    } catch (err) {
      showToast(isAppError(err) ? err.message : "Couldn't change that. Try again.", 'error')
    } finally {
      setSaving(false)
    }
  }

  const changedLine = (at?: string, by?: string, state?: boolean) =>
    at && by ? <p className="mt-1 text-xs text-neutral-500">{`${state ? 'Turned on' : 'Turned off'} by ${by}, ${formatDate(at)}`}</p> : null
  const control = (id: string, value: boolean, flip: (next: boolean) => void, busy = false) =>
    canChange ? <SettingSwitch id={id} on={value} disabled={busy || !online} onChange={flip} /> : <StatePill on={value} />
  const needsSales = on ? null : <p className="mt-1 text-xs text-neutral-500">Comes with Record sales.</p>

  return (
    <>
      <SettingLine id="record-sales" name="Record sales" help={SELLING_WORDS.sales} aside={control('record-sales', on, (next) => void change(next), saving)}>
        {every && <div className="mt-1.5">{every}</div>}
        {changedLine(settings.changedAt, settings.changedByName, on)}
        {/* The one next step once it is on: old prices waiting to be checked, or adding prices. */}
        {on && canPrice && (
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
            {reviewWaiting && !settings.legacyPricesDismissed ? (
              <>
                <span className="text-sm text-neutral-700">
                  {settings.legacyPriceCount.toLocaleString()} product{settings.legacyPriceCount === 1 ? ' has' : 's have'} an old price
                  from before.
                </span>
                <button type="button" onClick={() => setReviewOpen(true)} className="text-sm font-medium text-primary-600 hover:underline">
                  Check old prices
                </button>
              </>
            ) : (
              <>
                <Link to="/app/products?price=none" className="text-sm font-medium text-primary-600 hover:underline">
                  Add selling prices
                </Link>
                <PriceSheetLink>Or fill them in a sheet</PriceSheetLink>
                {reviewWaiting && (
                  <button type="button" onClick={() => setReviewOpen(true)} className="text-sm font-medium text-primary-600 hover:underline">
                    Check old prices
                  </button>
                )}
              </>
            )}
          </div>
        )}
      </SettingLine>

      <ToggleLine
        id="sell-things-you-make"
        name="Sell things you make"
        help={SELLING_WORDS.make}
        value={settings.sellsMadeHere === true}
        save={sellingApi.updateMadeHere}
        onText="You can now add things you make."
        offText="Things you make are hidden. Nothing is deleted."
        reach={every}
        changed={changedLine(settings.madeHereChangedAt, settings.madeHereChangedByName, settings.sellsMadeHere)}
        {...{ on, canChange, online, setData, needsSales }}
      />

      {slots.tables}

      <ToggleLine
        id="tabs"
        name="Tabs (pay later)"
        help={SELLING_WORDS.tabs}
        value={settings.keepsBills === true}
        save={sellingApi.updateKeepsBills}
        onText="Tabs are on. Start one from Record a sale."
        offText="Tabs are off. Tabs already open stay open until they’re paid."
        reach={
          <>
            {every}
            <span className="text-xs text-neutral-500">{every ? ' ' : ''}Branches with tables always have them.</span>
          </>
        }
        changed={changedLine(settings.keepsBillsChangedAt, settings.keepsBillsChangedByName, settings.keepsBills)}
        {...{ on, canChange, online, setData, needsSales }}
      />

      {slots.tickets}
      {slots.charges}
      {slots.accounts}
      {slots.categories}

      <ToggleLine
        id="count-cash"
        name="Count cash at open and close"
        help={SELLING_WORDS.cash}
        value={settings.countsCash === true}
        save={sellingApi.updateCountsCash}
        onText="Cashiers will start and close their drawers."
        offText="Drawers are no longer counted."
        reach={every}
        changed={changedLine(settings.countsCashChangedAt, settings.countsCashChangedByName, settings.countsCash)}
        {...{ on, canChange, online, setData, needsSales }}
      >
        {on && settings.countsCash && (
          <ReopenHours hours={settings.cashReopenHours ?? 4} canChange={canChange} online={online} onChanged={setData} />
        )}
      </ToggleLine>

      {/* Two or more branches only: with one, there's nothing to differ. */}
      {isMultiBranch && <BranchPricesLine on={on} value={settings.branchPrices === true} canChange={canChange} online={online} onChanged={setData} />}

      {reviewOpen && (
        <LegacyPriceReviewSheet total={settings.legacyPriceCount} onClose={() => setReviewOpen(false)} onUpdated={(updated) => setData(updated)} />
      )}
    </>
  )
}

/** A company-wide switch that comes with Record sales: greyed, with no switch, while selling is off. */
function ToggleLine({
  id,
  name,
  help,
  value,
  save,
  onText,
  offText,
  reach,
  changed,
  on,
  canChange,
  online,
  setData,
  needsSales,
  children,
}: {
  id: string
  name: string
  help: string
  value: boolean
  save: (on: boolean) => Promise<SellingSettings>
  onText: string
  offText: string
  reach: ReactNode
  changed: ReactNode
  on: boolean
  canChange: boolean
  online: boolean
  setData: (settings: SellingSettings) => void
  needsSales: ReactNode
  children?: ReactNode
}) {
  const { showToast } = useToast()
  const [saving, setSaving] = useState(false)
  async function change(next: boolean) {
    setSaving(true)
    try {
      setData(await save(next))
      showToast(next ? onText : offText, 'success')
    } catch (err) {
      showToast(isAppError(err) ? err.message : "Couldn't change that. Try again.", 'error')
    } finally {
      setSaving(false)
    }
  }
  const aside = !on ? undefined : canChange ? (
    <SettingSwitch id={id} on={value} disabled={saving || !online} onChange={(next) => void change(next)} />
  ) : (
    <StatePill on={value} />
  )
  return (
    <SettingLine id={id} name={name} help={help} aside={aside} muted={!on}>
      {needsSales}
      {on && reach && <div className="mt-1.5">{reach}</div>}
      {on && changed}
      {children}
    </SettingLine>
  )
}

const REOPEN_CHOICES = [1, 2, 3, 4, 6, 8, 12, 24]

/**
 * How long after a close a drawer can be opened again (V98; owner, 2026-11-18). Within it, the till offers "Open it
 * again" and a sale reopens the drawer from what was counted; after it, the cashier starts a new day with a fresh count.
 */
function ReopenHours({
  hours,
  canChange,
  online,
  onChanged,
}: {
  hours: number
  canChange: boolean
  online: boolean
  onChanged: (settings: SellingSettings) => void
}) {
  const { showToast } = useToast()
  const [saving, setSaving] = useState(false)
  const choices = REOPEN_CHOICES.includes(hours) ? REOPEN_CHOICES : [...REOPEN_CHOICES, hours].sort((a, b) => a - b)
  async function change(next: number) {
    setSaving(true)
    try {
      onChanged(await sellingApi.updateCashReopenHours(next))
      showToast(`A closed drawer can be opened again for ${next} ${next === 1 ? 'hour' : 'hours'}.`, 'success')
    } catch (err) {
      showToast(isAppError(err) ? err.message : "Couldn't change that. Try again.", 'error')
    } finally {
      setSaving(false)
    }
  }
  const words = (value: number) => `${value} ${value === 1 ? 'hour' : 'hours'}`
  return (
    <div className="mt-3 flex items-start justify-between gap-4 border-t border-neutral-100 pt-3">
      <div className="min-w-0">
        <label htmlFor="cash-reopen-hours" className="text-sm font-medium text-neutral-900">
          Open a closed drawer again within
        </label>
        <p id="cash-reopen-hours-help" className="mt-0.5 max-w-prose text-sm text-neutral-500">
          After this, it&apos;s a new day: the cashier counts the drawer to start.
        </p>
      </div>
      {canChange ? (
        <select
          id="cash-reopen-hours"
          aria-describedby="cash-reopen-hours-help"
          value={hours}
          disabled={saving || !online}
          onChange={(event) => void change(Number(event.target.value))}
          className="h-9 shrink-0 rounded-md border border-neutral-300 bg-white px-2 text-sm text-neutral-900 disabled:opacity-50"
        >
          {choices.map((value) => (
            <option key={value} value={value}>
              {words(value)}
            </option>
          ))}
        </select>
      ) : (
        <span className="shrink-0 text-sm font-medium text-neutral-700">{words(hours)}</span>
      )}
    </div>
  )
}

/**
 * "Different prices at each branch" (V107; owner 2026-11-21). On: every branch starts with today's prices, then each
 * chooses on its page. Off asks first, in place, which branch's prices every branch then uses - each branch's own are
 * kept for when it's on again.
 */
function BranchPricesLine({
  on: sells,
  value: on,
  canChange,
  online,
  onChanged,
}: {
  on: boolean
  value: boolean
  canChange: boolean
  online: boolean
  onChanged: (settings: SellingSettings) => void
}) {
  const { showToast } = useToast()
  const queryClient = useQueryClient()
  const { branches } = useWorkingBranch()
  const open = branches.filter((branch) => branch.active)
  const [saving, setSaving] = useState(false)
  const [askingOff, setAskingOff] = useState(false)
  const [useBranchId, setUseBranchId] = useState(() => open.find((branch) => branch.main)?.id ?? open[0]?.id ?? '')

  async function change(next: boolean, useId?: string) {
    setSaving(true)
    try {
      onChanged(await sellingApi.updateBranchPrices(next, useId))
      // Each branch's prices changed with it: the branch list says which they use, and the phone's copy catches up.
      await queryClient.invalidateQueries({ queryKey: BRANCHES_KEY })
      void syncCatalog().catch(() => {})
      setAskingOff(false)
      const used = open.find((branch) => branch.id === useId)?.name
      showToast(
        next
          ? "Every branch starts with today's prices. Give a branch its own on its page under Branches."
          : `Every branch now uses ${used ?? 'the main branch'}'s prices. The others are kept for when you turn this on.`,
        'success',
      )
    } catch (err) {
      showToast(isAppError(err) ? err.message : "Couldn't change that. Try again.", 'error')
    } finally {
      setSaving(false)
    }
  }

  const aside = !sells ? undefined : canChange ? (
    <SettingSwitch
      id="branch-prices"
      on={on}
      disabled={saving || !online || askingOff}
      onChange={() => (on ? setAskingOff(true) : void change(true))}
    />
  ) : (
    <StatePill on={on} />
  )
  return (
    <SettingLine
      id="branch-prices"
      name="Different prices at each branch"
      help={`${SELLING_WORDS.prices} ${on ? 'On: each branch chooses its prices on its page under Branches.' : 'Off: one price list for every branch.'}`}
      aside={aside}
      muted={!sells}
    >
      {!sells && <p className="mt-1 text-xs text-neutral-500">Comes with Record sales.</p>}
      {askingOff && (
        <div className="mt-3 flex flex-col gap-3 rounded-lg border border-neutral-200 bg-neutral-50 p-3">
          <label htmlFor="branch-prices-use" className="text-sm font-medium text-neutral-900">
            Every branch will use which branch&apos;s prices?
          </label>
          <select
            id="branch-prices-use"
            value={useBranchId}
            onChange={(event) => setUseBranchId(event.target.value)}
            className="w-full max-w-xs rounded-md border border-neutral-300 bg-white px-3 py-2 text-sm"
          >
            {open.map((branch) => (
              <option key={branch.id} value={branch.id}>
                {branch.name}
              </option>
            ))}
          </select>
          <p className="text-xs text-neutral-500">The other branches&apos; prices are kept for when you turn this on again.</p>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => void change(false, useBranchId)} disabled={saving || !online || !useBranchId}>
              Turn off
            </Button>
            <Button variant="secondary" onClick={() => setAskingOff(false)} disabled={saving}>
              Keep it on
            </Button>
          </div>
        </div>
      )}
    </SettingLine>
  )
}
