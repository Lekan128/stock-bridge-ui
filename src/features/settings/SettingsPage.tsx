import { useQueryClient } from '@tanstack/react-query'
import { ChevronRight } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { PERMISSIONS, type Permission } from '@/auth/permissions'
import { useAuth } from '@/auth/useAuth'
import { useToast } from '@/components/useToast'
import { useApiQuery } from '@/data/useApiQuery'
import { BRANCHES_KEY } from '@/features/branches/BranchProvider'
import type { Branch } from '@/features/branches/types'
import { useWorkingBranch } from '@/features/branches/useWorkingBranch'
import { useCompany } from '@/features/company/hooks/useCompany'
import { companyCategoriesApi } from '@/features/products/categories/api'
import { productsApi } from '@/features/products/api/productsApi'
import { renderSku } from '@/features/products/skuPattern'
import type { ProductSkuSettings } from '@/features/products/types'
import { chargeLabel } from '@/features/selling/charges'
import { SellingLines } from '@/features/selling/components/SellingSettingsSection'
import { ticketsApi } from '@/features/selling/tickets/ticketsApi'
import { useSellingSettings } from '@/features/selling/useSellingSettings'
import {
  IncludedPill,
  ReachTag,
  SettingLine,
  SettingSwitch,
  SettingsGroup,
  StateLink,
  StatePill,
} from '@/features/settings/parts'
import { usersApi } from '@/features/users/api/usersApi'
import { rolesApi } from '@/features/users/api/rolesApi'
import { useOnlineStatus } from '@/hooks/useOnlineStatus'
import { isAppError } from '@/types/api'
import { currencyName, currencySign } from '@/utils/money'

/** The pattern automatic SKUs start with, as the API's ProductSkuSettingsService.STARTING_PATTERN. */
const STARTING_SKU_PATTERN = '{NAME:4}-{SEQ:4}'

/**
 * Settings: the map (SETTINGS_WAYFINDING_PLAN.md §4.1; owner, 2026-12-08). One front door for every setting, called
 * what people look for. Company, Branches and Your profile are the rows people open; below them, everything the app
 * does, grouped Stock, Selling, Buying, People. Each line says what it does in one sentence (a picture from the work
 * itself), what's true now, and gives one way in. Always-there things say Included, so the list shows the whole value
 * and can grow.
 *
 * - The same setting can appear in two places (Tickets here and on a branch's Selling tab), but it is one setting on
 *   the server, and each place says how far it reaches (§4.2).
 * - Someone who can't change company settings sees the same list, with On or Off for each switch, and one sentence
 *   saying who sets them. Anyone allowed to change one thing gets its way in (Automatic SKUs for a storekeeper who
 *   manages products).
 * - A company with one branch sees no branch word (MULTI_BRANCH_UX_PLAN.md rule 1).
 */
export function SettingsPage() {
  const { user, client, isVendor } = useAuth()
  const { company } = useCompany()
  const { branches, isMultiBranch } = useWorkingBranch()
  const { data: selling } = useSellingSettings()
  const permissions = user?.type === 'tenant' ? user.permissions : []
  const has = (permission: Permission) => permissions.includes(permission)
  const canChange = has(PERMISSIONS.MANAGE_COMPANY_PROFILE)
  const canBranches = has(PERMISSIONS.MANAGE_BRANCHES)
  const canProducts = has(PERMISSIONS.MANAGE_PRODUCTS)
  const open = branches.filter((branch) => branch.active)
  const sells = selling?.available === true && selling.sellsStock
  const branchPage = (branch: Branch, tab: string) => (canBranches ? `/app/company/branches/${branch.id}?tab=${tab}` : undefined)

  // One line per branch, each its state and the way to that branch's page; a company with one branch sees no name.
  const perBranch = (tab: string, state: (branch: Branch) => string) => (
    <div className="mt-1.5">
      {open.map((branch) => (
        <StateLink key={branch.id} label={isMultiBranch ? branch.name : undefined} state={state(branch)} to={branchPage(branch, tab)} />
      ))}
    </div>
  )

  // A link to one line ("/app/settings#record-sales") lands on it, once the lines it waits for are there.
  const { hash } = useLocation()
  useEffect(() => {
    if (!hash) return
    // Again once the lines above it (Automatic SKUs, Categories) have loaded and grown.
    const land = () => document.getElementById(hash.slice(1))?.scrollIntoView({ block: 'start' })
    land()
    const timers = [window.setTimeout(land, 300), window.setTimeout(land, 900)]
    return () => timers.forEach((timer) => window.clearTimeout(timer))
  }, [hash, selling])

  const code = client?.currency ?? 'NGN'
  const sellingSlots = {
                tables: (
                  <BranchLine id="tables" name="Tables" sells={sells} help="Like a waiter’s pad for each table: its bill stays open while people order, and you see which tables are waiting to pay.">
                    {perBranch('selling', (branch) => {
                      const count = (branch.tables ?? []).filter((table) => table.active).length
                      return count ? `${count} ${count === 1 ? 'table' : 'tables'}` : 'no tables'
                    })}
                  </BranchLine>
                ),
                tickets: <TicketsLine sells={sells} branches={open} multi={isMultiBranch} canChange={canBranches} branchPage={branchPage} />,
                charges: (
                  <BranchLine id="charges" name="Charges and taxes" sells={sells} help="The VAT or service charge at the bottom of every receipt.">
                    {perBranch('selling', (branch) => {
                      const charges = (branch.charges ?? []).filter((charge) => charge.active !== false)
                      return charges.length ? charges.map(chargeLabel).join(', ') : 'none on'
                    })}
                  </BranchLine>
                ),
                accounts: (
                  <BranchLine
                    id="payment-accounts"
                    name="Payment accounts"
                    sells={sells}
                    help="Where the money goes: the bank accounts and POS machines each branch takes payment into."
                  >
                    {perBranch('accounts', (branch) => {
                      const count = (branch.paymentAccounts ?? []).filter((account) => account.active).length
                      return count ? `${count} ${count === 1 ? 'account' : 'accounts'}` : 'none yet'
                    })}
                  </BranchLine>
                ),
                categories: <CategoriesLine canManage={canProducts} />,
              }
  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6">
      <h1 className="text-xl font-semibold text-neutral-900 lg:text-2xl">Settings</h1>

      <ul className="divide-y divide-neutral-100 rounded-lg border border-neutral-200 bg-white">
        <MapRow
          to="/app/company"
          name="Company"
          detail={[company?.name, 'logo, name, Business ID', `prices in ${currencyName(code)} (${currencySign(code)})`].filter(Boolean).join(' · ')}
        />
        {canBranches && (
          <MapRow
            to="/app/company/branches"
            name={isMultiBranch ? `Branches · ${open.length}` : 'Branches'}
            detail={isMultiBranch ? open.map((branch) => branch.name).join(', ') : 'One branch. Add another to count stock at each place.'}
          />
        )}
        <MapRow to="/app/profile" name="Your profile" detail="Just you: details, password, emails, notifications on this phone, quick-mode buttons" />
      </ul>

      <div className="flex flex-col gap-1">
        <h2 className="text-lg font-semibold text-neutral-900">What you use</h2>
        <p className="text-sm text-neutral-500">Everything Procurepaddy does for you. Switch on what you need; the rest is always included.</p>
      </div>
      {!canChange && (
        <p className="rounded-lg border border-neutral-200 border-l-4 border-l-primary-600 bg-white px-4 py-3 text-sm text-neutral-700" data-settings-ask>
          Set by your company’s administrator. Here’s what’s on, so you know what you can use. To change something, ask them.
        </p>
      )}

      {/* A phone reads Stock, Selling, Buying, People; a laptop puts Selling (the longest) in the right column. */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2 lg:grid-rows-[auto_auto_1fr]">
        <div className="lg:col-start-1">
          <SettingsGroup title="Stock">
            <SettingLine
              id="areas"
              name="Areas"
              help="The rooms your stock lives in at each branch, like the store room, kitchen and bar. Move stock between them and see what each holds."
            >
              {perBranch('areas', (branch) => {
                const areas = (branch.areas ?? []).filter((area) => area.active)
                return areas.length > 1 ? areas.map((area) => area.name).join(', ') : 'one place, no areas yet'
              })}
            </SettingLine>
            <SettingLine id="units" name="Units" help="Count the way the market does: rice by the bag, the kg or the derica." aside={<IncludedPill />} />
            <SettingLine
              id="stock-counts"
              name="Stock counts"
              help="Your stock-take: count what’s on the shelf. The app’s figure is corrected to match, and the difference goes into the history."
              aside={<IncludedPill />}
            />
            <SettingLine
              id="stock-alerts"
              name="Stock alerts"
              help="A note to reorder before the shelf is empty, at the level you set on each product."
              aside={<IncludedPill />}
            />
            <AutomaticSkusLine canChange={canProducts} />
          </SettingsGroup>
        </div>

        {selling?.available && (
          <div className="lg:col-start-2 lg:row-span-3 lg:row-start-1">
            <SettingsGroup title="Selling">
              <SellingLines slots={sellingSlots} />
            </SettingsGroup>
          </div>
        )}

        <div className="lg:col-start-1">
          {!isVendor && (
            <SettingsGroup title="Buying">
              <SettingLine id="suppliers" name="Suppliers" help="Your suppliers’ book: who you buy from, with their prices and packs." aside={<IncludedPill />} />
              <SettingLine
                id="purchase-orders"
                name="Purchase orders"
                help="The order you send a supplier, checked against what arrives at the door."
                aside={<IncludedPill />}
              />
              <SettingLine
                id="purchase-history"
                name="Purchase history"
                help="Your receipts book: everything you’ve bought and received, with what you paid."
                aside={<IncludedPill />}
              />
            </SettingsGroup>
          )}
        </div>

        <div className="lg:col-start-1">
          <SettingsGroup title="People">
            <PeopleLine canUsers={has(PERMISSIONS.MANAGE_USERS)} canRoles={has(PERMISSIONS.MANAGE_ROLES)} />
            <SettingLine
              id="quick-mode"
              name="Quick mode"
              help="Like a lift’s buttons: big ones for the few things each person does all day."
              aside={<IncludedPill />}
            />
            <SettingLine
              id="notifications"
              name="Notifications"
              help="A tap on the shoulder from your phone: a new ticket, an order ready, stock someone asked you for. Each person chooses on their own phone."
              aside={<IncludedPill />}
            >
              <div className="mt-1.5">
                <StateLink label="Your phone" state="in Your profile" to="/app/profile" />
              </div>
            </SettingLine>
          </SettingsGroup>
        </div>

      </div>
    </div>
  )
}

/** A row people open: Company, Branches, Your profile. */
function MapRow({ to, name, detail }: { to: string; name: string; detail: string }) {
  return (
    <li>
      <Link to={to} className="flex items-center justify-between gap-3 px-4 py-3.5 hover:bg-neutral-50 focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:outline-none">
        <span className="min-w-0">
          <span className="block font-semibold text-neutral-900">{name}</span>
          <span className="block text-sm text-neutral-500">{detail}</span>
        </span>
        <ChevronRight className="h-5 w-5 shrink-0 text-neutral-400" aria-hidden="true" />
      </Link>
    </li>
  )
}

/** A selling line decided by what each branch has added: no switch (§4.5, "don't ask what can be detected"). */
function BranchLine({ id, name, help, sells, children }: { id: string; name: string; help: string; sells: boolean; children: ReactNode }) {
  return (
    <SettingLine id={id} name={name} help={help} muted={!sells}>
      {sells ? children : <p className="mt-1 text-xs text-neutral-500">Comes with Record sales.</p>}
    </SettingLine>
  )
}

/**
 * Kitchen and bar tickets: set for each branch, on its Selling tab. With one branch, the switch is here too (the same
 * one setting); with two, each branch's state links to its tab, and the tag says each one reaches only that branch.
 */
function TicketsLine({
  sells,
  branches,
  multi,
  canChange,
  branchPage,
}: {
  sells: boolean
  branches: Branch[]
  multi: boolean
  canChange: boolean
  branchPage: (branch: Branch, tab: string) => string | undefined
}) {
  const queryClient = useQueryClient()
  const { showToast } = useToast()
  const online = useOnlineStatus()
  const [busy, setBusy] = useState(false)
  const only = !multi ? branches[0] : undefined
  const on = only?.ticketsOn === true

  async function flip(next: boolean) {
    if (!only) return
    setBusy(true)
    try {
      await ticketsApi.setOn(only.id, next)
      await queryClient.invalidateQueries({ queryKey: BRANCHES_KEY })
      showToast(next ? 'Kitchen and bar tickets on.' : 'Kitchen and bar tickets off.', 'success')
    } catch (error) {
      showToast(isAppError(error) ? error.message : "Couldn't change that. Try again.", 'error')
    } finally {
      setBusy(false)
    }
  }

  const aside = !sells || !only ? undefined : canChange ? <SettingSwitch id="tickets" on={on} disabled={busy || !online} onChange={(next) => void flip(next)} /> : <StatePill on={on} />
  return (
    <SettingLine
      id="tickets"
      name="Kitchen and bar tickets"
      help="Like the order slips a kitchen works from: each order goes to the kitchen or bar that makes it."
      aside={aside}
      muted={!sells}
    >
      {!sells && <p className="mt-1 text-xs text-neutral-500">Comes with Record sales.</p>}
      {sells && multi && (
        <div className="mt-1.5">
          <p className="mb-1">
            <ReachTag every={false}>Each branch its own</ReachTag>
          </p>
          {branches.map((branch) => (
            <StateLink key={branch.id} label={branch.name} state={branch.ticketsOn ? 'on' : 'off'} to={branchPage(branch, 'selling')} />
          ))}
        </div>
      )}
    </SettingLine>
  )
}

/** Automatic SKUs (owner, 2026-12-08): a switch for whoever manages products, and the way to how they're made. */
function AutomaticSkusLine({ canChange }: { canChange: boolean }) {
  const { showToast } = useToast()
  const online = useOnlineStatus()
  const [busy, setBusy] = useState(false)
  const query = useApiQuery<ProductSkuSettings>({
    queryKey: ['sku-settings'],
    queryFn: productsApi.getSkuSettings,
    fallbackError: "Couldn't load the SKU settings.",
    enabled: canChange,
  })
  const settings = query.data
  const on = settings?.enabled === true
  const pattern = settings?.pattern || STARTING_SKU_PATTERN

  async function flip(next: boolean) {
    if (!settings) return
    setBusy(true)
    try {
      await productsApi.updateSkuSettings({ ...settings, enabled: next, pattern })
      await query.refetch()
      showToast(next ? `Automatic SKUs on: new products get one like ${renderSku(pattern, 1, 'Rice')}.` : 'Automatic SKUs off: type each new SKU.', 'success')
    } catch (error) {
      showToast(isAppError(error) ? error.message : "Couldn't change that. Try again.", 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <SettingLine
      id="automatic-skus"
      name="Automatic SKUs"
      help="The code on each product’s label, made for you when nobody types one. Codes you already have are kept. Change how they’re made at any time; people allowed to can also change one product’s SKU by hand."
      aside={canChange && settings ? <SettingSwitch id="automatic-skus" on={on} disabled={busy || !online} onChange={(next) => void flip(next)} /> : undefined}
    >
      {canChange && settings && (
        <div className="mt-1.5">
          <StateLink
            state={on ? `Like ${renderSku(pattern, 1, 'Rice')}, for a product called Rice` : 'Off: each new SKU is typed in'}
            to="/app/products/sku-settings"
          />
        </div>
      )}
    </SettingLine>
  )
}

/** Categories, with the ones that are sides (they go with a meal). Opens the categories on Inventory. */
function CategoriesLine({ canManage }: { canManage: boolean }) {
  const { data: selling } = useSellingSettings()
  const query = useApiQuery({
    queryKey: ['company-categories', 'settings'],
    queryFn: companyCategoriesApi.list,
    fallbackError: "Couldn't load the categories.",
  })
  const all = query.data
  const sides = all?.filter((category) => category.goesWithMeal || selling?.sideCategoryIds?.includes(category.id)).length ?? 0
  const state = !all
    ? ' '
    : all.length === 0
      ? 'none yet'
      : `${all.length} ${all.length === 1 ? 'category' : 'categories'}${sides ? `, ${sides} of them ${sides === 1 ? 'a side' : 'sides'}` : ''}`
  return (
    <SettingLine
      id="categories"
      name="Categories"
      help="The sections of your menu and shelves. A category of sides, like plantain or coleslaw, goes with a meal."
    >
      <div className="mt-1.5">
        <StateLink state={state} to={canManage ? '/app/products?categories=open' : undefined} />
      </div>
    </SettingLine>
  )
}

/** Users and roles: one page each, also in the menu (two ways in). */
function PeopleLine({ canUsers, canRoles }: { canUsers: boolean; canRoles: boolean }) {
  const users = useApiQuery({
    queryKey: ['users', 'count'],
    queryFn: () => usersApi.list({ page: 0, size: 1 }),
    fallbackError: "Couldn't load the users.",
    enabled: canUsers,
  })
  const roles = useApiQuery({
    queryKey: ['roles', 'settings'],
    queryFn: rolesApi.list,
    fallbackError: "Couldn't load the roles.",
    enabled: canRoles,
  })
  const people = users.data?.totalElements
  const roleCount = roles.data?.length
  return (
    <SettingLine
      id="users-and-roles"
      name="Users and roles"
      help="Who works where, and the keys each role carries: which parts of the app it can open."
      aside={<IncludedPill />}
    >
      {(canUsers || canRoles) && (
        <div className="mt-1.5">
          {canUsers && (
            <StateLink label="Users" state={people == null ? ' ' : `${people} ${people === 1 ? 'person' : 'people'}`} to="/app/users" />
          )}
          {canRoles && (
            <StateLink label="Roles & Privileges" state={roleCount == null ? ' ' : `${roleCount} ${roleCount === 1 ? 'role' : 'roles'}`} to="/app/roles" />
          )}
        </div>
      )}
    </SettingLine>
  )
}
