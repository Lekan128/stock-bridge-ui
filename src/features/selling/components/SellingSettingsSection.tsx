import { useQueryClient } from '@tanstack/react-query'
import { BRANCHES_KEY } from '@/features/branches/BranchProvider'
import { Button } from '@/components/Button'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { PERMISSIONS } from '@/auth/permissions'
import { useAuth } from '@/auth/useAuth'
import { useToast } from '@/components/useToast'
import { formatDate } from '@/features/company/formatters'
import { LegacyPriceReviewSheet } from '@/features/selling/components/LegacyPriceReviewSheet'
import { PriceSheetLink } from '@/features/selling/components/PriceSheetLink'
import { sellingApi } from '@/features/selling/sellingApi'
import { useWorkingBranch } from '@/features/branches/useWorkingBranch'
import { syncCatalog } from '@/features/catalog/catalogStore'
import { useSellingSettings } from '@/features/selling/useSellingSettings'
import { useOnlineStatus } from '@/hooks/useOnlineStatus'
import { isAppError } from '@/types/api'

/**
 * "How you use your stock" on the Company page - the selling switch (`SELLING_PRICE_PLAN.md` §5.4).
 *
 * - The switch acts at once (no "are you sure"): on, a toast and one next step; off, a toast with
 *   Undo, because turning it off hides screens and deletes nothing.
 * - Owners only (MANAGE_COMPANY_PROFILE, as the API). Everyone else sees the state and who to ask.
 * - It edits a shared record, so it waits for a connection and says so (Pattern C part 5).
 * - Not rendered at all for a marketplace vendor, which cannot choose it.
 */
export function SellingSettingsSection() {
  const { user } = useAuth()
  const { showToast } = useToast()
  const online = useOnlineStatus()
  const { data: settings, setData, refetch } = useSellingSettings()
  const { isMultiBranch } = useWorkingBranch()
  // The settings screen always reads the switch afresh, rather than trusting the minute-old copy
  // every other screen shares: this is where the owner checks what is true.
  useEffect(() => {
    refetch()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [reviewOpen, setReviewOpen] = useState(false)

  const permissions = user?.type === 'tenant' ? user.permissions : []
  const canChange = permissions.includes(PERMISSIONS.MANAGE_COMPANY_PROFILE)
  const canPrice = permissions.includes(PERMISSIONS.MANAGE_PRODUCTS)

  if (!settings || !settings.available) return null
  const on = settings.sellsStock
  const reviewWaiting = on && canPrice && settings.legacyPriceCount > 0

  async function change(next: boolean) {
    setSaving(true)
    setError(null)
    try {
      const updated = await sellingApi.update({ sellsStock: next, source: 'OWNER' })
      setData(updated)
      if (next) {
        showToast('Selling is on. Products can now have a selling price.', 'success')
      } else {
        showToast('Selling is hidden. Your prices and sales are kept.', 'info', {
          action: { label: 'Undo', onAction: () => void change(true) },
        })
      }
    } catch (err) {
      setError(isAppError(err) ? err.message : "Couldn't change that. Try again.")
    } finally {
      setSaving(false)
    }
  }

  const changedLine =
    settings.changedAt && settings.changedByName
      ? `${on ? 'Turned on' : 'Turned off'} by ${settings.changedByName}, ${formatDate(settings.changedAt)}`
      : null

  return (
    <section aria-labelledby="selling-heading" className="flex flex-col gap-4 rounded-lg border border-neutral-200 bg-white p-5">
      <h2 id="selling-heading" className="text-base font-semibold text-neutral-900">
        How you use your stock
      </h2>

      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p id="sell-from-stock-label" className="text-sm font-medium text-neutral-900">
            Sell from your stock
          </p>
          <p id="sell-from-stock-help" className="mt-0.5 max-w-prose text-sm text-neutral-500">
            Give products a selling price, record sales, and see your sales and profit. Products you only use yourself
            don't need a price.
          </p>
          {changedLine && <p className="mt-1 text-xs text-neutral-500">{changedLine}</p>}
        </div>
        {canChange ? (
          <button
            type="button"
            role="switch"
            aria-checked={on}
            aria-labelledby="sell-from-stock-label"
            aria-describedby="sell-from-stock-help"
            disabled={saving || !online}
            onClick={() => void change(!on)}
            className={`relative mt-0.5 inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2 focus-visible:outline-none ${
              on ? 'bg-accent-600' : 'bg-neutral-300'
            } ${saving || !online ? 'cursor-not-allowed opacity-50' : ''}`}
          >
            <span
              aria-hidden="true"
              className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${on ? 'translate-x-6' : 'translate-x-1'}`}
            />
          </button>
        ) : (
          <span className="shrink-0 text-sm font-medium text-neutral-700">{on ? 'On' : 'Off'}</span>
        )}
      </div>

      {/* "Sell things you make" (selling till Step 4): beside selling, only while it is on. */}
      {on && (
        <MadeHereSwitch
          on={settings.sellsMadeHere === true}
          changedLine={
            settings.madeHereChangedAt && settings.madeHereChangedByName
              ? `${settings.sellsMadeHere ? 'Turned on' : 'Turned off'} by ${settings.madeHereChangedByName}, ${formatDate(settings.madeHereChangedAt)}`
              : null
          }
          canChange={canChange}
          online={online}
          onChanged={(updated) => setData(updated)}
        />
      )}

      {/* Prices per branch (BRANCH_PRICES_PLAN.md, V107): two or more branches only. */}
      {on && isMultiBranch && (
        <BranchPricesSwitch
          on={settings.branchPrices === true}
          canChange={canChange}
          online={online}
          onChanged={(updated) => {
            setData(updated)
            // Every product's price can change at some branch: the phone's copy catches up now.
            void syncCatalog().catch(() => {})
          }}
        />
      )}

      {/* "Tabs (pay later)" (V118, set-up step 3c): a branch with no tables gets Tabs beside Counter. */}
      {on && (
        <MadeHereSwitch
          id="keeps-bills"
          label="Tabs (pay later)"
          help="Keep a tab open for someone not at a table: a customer at the bar, a room or a group. Add to it each time they order, and take payment when they’re done. Branches with tables always have tabs."
          save={sellingApi.updateKeepsBills}
          onText="Tabs are on. Start one from Record a sale."
          offText="Tabs are off. Tabs already open stay open until they’re paid."
          on={settings.keepsBills === true}
          changedLine={
            settings.keepsBillsChangedAt && settings.keepsBillsChangedByName
              ? `${settings.keepsBills ? 'Turned on' : 'Turned off'} by ${settings.keepsBillsChangedByName}, ${formatDate(settings.keepsBillsChangedAt)}`
              : null
          }
          canChange={canChange}
          online={online}
          onChanged={(updated) => setData(updated)}
        />
      )}

      {/* "Count cash at open and close" (selling till Step 13): off by default; with it off nothing of it shows. */}
      {on && (
        <MadeHereSwitch
          id="counts-cash"
          label="Count cash at open and close"
          help="Cashiers start each drawer with the cash in it and close it by counting. Cash only: transfers and POS go straight to your accounts."
          save={sellingApi.updateCountsCash}
          onText="Cashiers will start and close their drawers."
          offText="Drawers are no longer counted."
          on={settings.countsCash === true}
          changedLine={
            settings.countsCashChangedAt && settings.countsCashChangedByName
              ? `${settings.countsCash ? 'Turned on' : 'Turned off'} by ${settings.countsCashChangedByName}, ${formatDate(settings.countsCashChangedAt)}`
              : null
          }
          canChange={canChange}
          online={online}
          onChanged={(updated) => setData(updated)}
        />
      )}
      {on && settings.countsCash && (
        <ReopenHours hours={settings.cashReopenHours ?? 4} canChange={canChange} online={online} onChanged={(updated) => setData(updated)} />
      )}

      {!canChange && <p className="text-xs text-neutral-500">Ask your owner to change this.</p>}
      {canChange && !online && <p className="text-xs text-neutral-500">Changing this needs a connection.</p>}
      {error && (
        <p role="alert" className="text-sm text-danger-600">
          {error}
        </p>
      )}

      {/* The one next step once it is on: the old prices waiting to be checked, or adding prices. */}
      {reviewWaiting && !settings.legacyPricesDismissed && (
        <div className="flex flex-col gap-2 border-t border-neutral-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-neutral-700">
            {settings.legacyPriceCount.toLocaleString()} product{settings.legacyPriceCount === 1 ? '' : 's'} have an old
            price from before. Check them and use the right ones as selling prices.
          </p>
          <button
            type="button"
            onClick={() => setReviewOpen(true)}
            className="shrink-0 self-start rounded-sm text-sm font-medium text-primary-600 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
          >
            Check old prices
          </button>
        </div>
      )}
      {on && canPrice && (!reviewWaiting || settings.legacyPricesDismissed) && (
        <div className="border-t border-neutral-100 pt-4">
          <Link
            to="/app/products?price=none"
            className="rounded-sm text-sm font-medium text-primary-600 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
          >
            Add selling prices
          </Link>
          <span className="ml-4">
            <PriceSheetLink>Or fill them in a sheet</PriceSheetLink>
          </span>
          {reviewWaiting && (
            <button
              type="button"
              onClick={() => setReviewOpen(true)}
              className="ml-4 rounded-sm text-sm font-medium text-primary-600 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
            >
              Check old prices
            </button>
          )}
        </div>
      )}

      {reviewOpen && (
        <LegacyPriceReviewSheet
          total={settings.legacyPriceCount}
          onClose={() => setReviewOpen(false)}
          onUpdated={(updated) => setData(updated)}
        />
      )}
    </section>
  )
}

/**
 * "Sell things you make" (V90): meals, drinks you mix, services - sold, but not kept in stock. Off until turned
 * on; turning it off hides them, deleting nothing.
 */
function MadeHereSwitch({
  on,
  changedLine,
  canChange,
  online,
  onChanged,
  id = 'sell-made-here',
  label = 'Sell things you make',
  help = "Meals, drinks you mix, services. Things you sell but don't keep in stock.",
  save = sellingApi.updateMadeHere,
  onText = 'You can now add things you make.',
  offText = 'Things you make are hidden. Nothing is deleted.',
}: {
  on: boolean
  changedLine: string | null
  canChange: boolean
  online: boolean
  onChanged: (settings: import('@/features/selling/types').SellingSettings) => void
  id?: string
  label?: string
  help?: string
  save?: (on: boolean) => Promise<import('@/features/selling/types').SellingSettings>
  onText?: string
  offText?: string
}) {
  const { showToast } = useToast()
  const [saving, setSaving] = useState(false)
  async function change(next: boolean) {
    setSaving(true)
    try {
      onChanged(await save(next))
      showToast(next ? onText : offText, 'success')
    } catch (err) {
      showToast(isAppError(err) ? err.message : "Couldn't change that. Try again.", 'error')
    } finally {
      setSaving(false)
    }
  }
  return (
    <div className="flex items-start justify-between gap-4 border-t border-neutral-100 pt-4">
      <div className="min-w-0">
        <p id={`${id}-label`} className="text-sm font-medium text-neutral-900">
          {label}
        </p>
        <p id={`${id}-help`} className="mt-0.5 max-w-prose text-sm text-neutral-500">
          {help}
        </p>
        {changedLine && <p className="mt-1 text-xs text-neutral-500">{changedLine}</p>}
      </div>
      {canChange ? (
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-labelledby={`${id}-label`}
          aria-describedby={`${id}-help`}
          disabled={saving || !online}
          onClick={() => void change(!on)}
          className={`relative mt-0.5 inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2 focus-visible:outline-none ${
            on ? 'bg-accent-600' : 'bg-neutral-300'
          } ${saving || !online ? 'cursor-not-allowed opacity-50' : ''}`}
        >
          <span
            aria-hidden="true"
            className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${on ? 'translate-x-6' : 'translate-x-1'}`}
          />
        </button>
      ) : (
        <span className="shrink-0 text-sm font-medium text-neutral-700">{on ? 'On' : 'Off'}</span>
      )}
    </div>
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
  onChanged: (settings: import('@/features/selling/types').SellingSettings) => void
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
    <div className="flex items-start justify-between gap-4 pl-4">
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
 * "Each branch can have its own prices" (V107; owner 2026-11-21). On: every branch starts with today's prices, then
 * each chooses on its page. Off asks first, in place, which branch's prices every branch then uses - each branch's
 * own are kept for when it's on again.
 */
function BranchPricesSwitch({
  on,
  canChange,
  online,
  onChanged,
}: {
  on: boolean
  canChange: boolean
  online: boolean
  onChanged: (settings: import('@/features/selling/types').SellingSettings) => void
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
      // Each branch's prices changed with it: the branch list says which they use.
      await queryClient.invalidateQueries({ queryKey: BRANCHES_KEY })
      setAskingOff(false)
      const used = open.find((branch) => branch.id === useId)?.name
      showToast(
        next
          ? "Every branch starts with today's prices. Give a branch its own on its page under Branches."
          : `Every branch now uses ${used ?? "the main branch"}'s prices. The others are kept for when you turn this on.`,
        'success',
      )
    } catch (err) {
      showToast(isAppError(err) ? err.message : "Couldn't change that. Try again.", 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex flex-col gap-3 border-t border-neutral-100 pt-4">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p id="branch-prices-label" className="text-sm font-medium text-neutral-900">
            Each branch can have its own prices
          </p>
          <p id="branch-prices-help" className="mt-0.5 max-w-prose text-sm text-neutral-500">
            {on ? 'On: choose the prices each branch uses on its page under Branches.' : 'Off: one price at every branch.'}
          </p>
        </div>
        {canChange ? (
          <button
            type="button"
            role="switch"
            aria-checked={on}
            aria-labelledby="branch-prices-label"
            aria-describedby="branch-prices-help"
            disabled={saving || !online || askingOff}
            onClick={() => (on ? setAskingOff(true) : void change(true))}
            className={`relative mt-0.5 inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2 focus-visible:outline-none ${
              on ? 'bg-accent-600' : 'bg-neutral-300'
            } ${saving || !online ? 'cursor-not-allowed opacity-50' : ''}`}
          >
            <span
              aria-hidden="true"
              className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${on ? 'translate-x-6' : 'translate-x-1'}`}
            />
          </button>
        ) : (
          <span className="shrink-0 text-sm font-medium text-neutral-700">{on ? 'On' : 'Off'}</span>
        )}
      </div>
      {askingOff && (
        <div className="flex flex-col gap-3 rounded-lg border border-neutral-200 bg-neutral-50 p-3">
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
    </div>
  )
}
