import { useGroupSettings } from '@/features/products/groups/useProductGroups'
import { useShareSettings } from '@/features/share/useShareSettings'
import { keepPreviousData, useQueries } from '@tanstack/react-query'
import { ChevronRight, FileText, LayoutGrid, MessageCircle, Package, Plus, Search, Settings, Truck, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { PERMISSIONS } from '@/auth/permissions'
import { useOptionalWorkingBranch } from '@/features/branches/useWorkingBranch'
import { useUnitOfMeasureOptions } from '@/features/products/hooks/useUnitOfMeasureOptions'
import { formatQuantity } from '@/features/products/unitCopy'
import { stockUnitLabel, unitOptionsForProduct } from '@/features/products/unitSet'
import { RECORD_FINDERS, SHOWN_PER_GROUP, looksLikeOrderNumber, type RecordFinder, type SearchHit } from '@/features/search/finders'
import { matchScore } from '@/features/search/match'
import { EXTRA_PAGES, MENU_PAGE_WORDS } from '@/features/search/searchIndex'
import { useTalkToUs } from '@/features/talkToUs/TalkToUsContext'
import { REPLY_PROMISE, RESPONDER } from '@/features/talkToUs/talkToUs'
import { useSellingSettings } from '@/features/selling/useSellingSettings'
import { SETTING_LINE_IDS, SETTING_LINES, type SettingLineId, type SettingLineInfo } from '@/features/settings/settingsLines'
import { StatePill } from '@/features/settings/parts'
import { StatusPill } from '@/features/expected/components/StatusPill'
import { useOnlineStatus } from '@/hooks/useOnlineStatus'
import { useNavAccess, visibleNavGroups } from '@/layouts/navAccess'

/** Pages and Settings lines are found on the phone, so more of them fit: there's no list page to go on to. */
const SHOWN_LOCAL = 5
const TYPING_PAUSE_MS = 250

/**
 * Search (SEARCH_PLAN.md; mock-up Fso4s6Qb5wobTnVsYnoXhL). An ordinary page, reached from the first item in the
 * menu or ⌘K / Ctrl K on a laptop, never a box in the top bar: about twenty pages have their own box, and two boxes that
 * search different amounts make people stop and work out which to use (NN/g).
 *
 * - Products, suppliers and purchase orders come from the API, the first 3 of each, from the list endpoints their own
 *   pages use (finders.tsx), so permissions and the branch apply exactly as there. "All 8 products" opens that page
 *   already searched.
 * - Pages and Settings lines are found here, from the menu, searchIndex.ts and settingsLines.ts, with the same rules
 *   the menu and Settings use.
 * - What was typed is in the address (?q=), so Back comes back to these results, and a page's own box can send
 *   people here ("Look everywhere for …").
 */
export function SearchPage() {
  const [params, setParams] = useSearchParams()
  const query = (params.get('q') ?? '').trim()
  const [typed, setTyped] = useState(params.get('q') ?? '')
  const inputRef = useRef<HTMLInputElement>(null)

  // What's typed reaches the address after a short pause; replace, so Back isn't one step per letter.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (typed.trim() === query) return
      setParams(typed.trim() ? { q: typed.trim() } : {}, { replace: true })
    }, TYPING_PAUSE_MS)
    return () => window.clearTimeout(timer)
  }, [typed, query, setParams])

  const access = useNavAccess()
  const online = useOnlineStatus()
  const branch = useOptionalWorkingBranch()
  // The branch being viewed, worked out as BranchProvider does, and sent with each request (finders.ts).
  const branchId = branch?.isMultiBranch && !branch.isAll ? branch.working?.id : undefined
  const atBranch = branchId !== undefined
  const { options: units } = useUnitOfMeasureOptions()
  const { data: selling } = useSellingSettings()

  // Share products' pages show only while it's on (§9.8).
  const { on: sharingOn } = useShareSettings()
  const { on: groupsOn } = useGroupSettings()
  const talk = useTalkToUs()
  const finders = RECORD_FINDERS.filter((finder) => finder.canUse(access))
  const results = useQueries({
    queries: finders.map((finder) => ({
      queryKey: ['search', finder.key, query, branchId ?? 'all'],
      queryFn: () =>
        finder.find(query, {
          atBranch,
          branchId,
          stockOf: (product) => formatQuantity(product.quantityOnHand, stockUnitLabel(unitOptionsForProduct(product, units))),
        }),
      enabled: query.length > 0 && online,
      staleTime: 30_000,
      // Each letter is a new search: the last results stay until the next arrive, so the page doesn't blink empty.
      placeholderData: keepPreviousData,
    })),
  })

  const pages = useMemo(() => {
    if (!query) return []
    const menu = visibleNavGroups(access)
      .flatMap((group) => group.items)
      .filter((item) => item.path.startsWith('/app') && item.path !== '/app/search')
      .map((item) => ({ path: item.path, label: item.label, ...(MENU_PAGE_WORDS[item.path] ?? { description: 'Page', words: [] }) }))
    const extra = EXTRA_PAGES.filter(
      (page) =>
        (!page.anyOf || page.anyOf.some((code) => access.permissions.includes(code))) &&
        (!page.recordsSalesOnly || access.recordsSales) &&
        (!page.multiBranchOnly || access.isMultiBranch) &&
        (!page.notForVendors || !access.isVendor) &&
        (!('sharingOnly' in page) || !page.sharingOnly || sharingOn) &&
        (!('groupsOnly' in page) || !page.groupsOnly || groupsOn),
    )
    return [...menu, ...extra]
      .map((page) => ({ page, score: matchScore(query, page.label, page.words) }))
      .filter(({ score }) => score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, SHOWN_LOCAL)
      .map(({ page }) => page)
  }, [query, access, sharingOn, groupsOn])

  const settings = useMemo(() => {
    if (!query) return []
    return SETTING_LINE_IDS.filter((id) => {
      const line: SettingLineInfo = SETTING_LINES[id]
      return (
        (!line.sellingOnly || selling?.available === true) &&
        (!line.multiBranchOnly || access.isMultiBranch) &&
        (!line.notForVendors || !access.isVendor)
      )
    })
      .map((id) => ({ id, score: matchScore(query, SETTING_LINES[id].name, SETTING_LINES[id].words) }))
      .filter(({ score }) => score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, SHOWN_LOCAL)
      .map(({ id }) => id)
  }, [query, selling?.available, access.isMultiBranch, access.isVendor])

  // On or Off, as Settings says it, for the switches that are company-wide.
  const stateOf = (id: SettingLineId): boolean | undefined => {
    if (!selling?.available) return undefined
    if (id === 'record-sales') return selling.sellsStock
    if (!selling.sellsStock) return undefined
    if (id === 'only-priced') return selling.tillOnlyPriced !== false
    if (id === 'sell-things-you-make') return selling.sellsMadeHere === true
    if (id === 'tabs') return selling.keepsBills === true
    if (id === 'count-cash') return selling.countsCash === true
    if (id === 'branch-prices') return selling.branchPrices === true
    return undefined
  }

  const recordGroups = finders.map((finder, index) => ({ finder, result: results[index] }))
  // Someone typing an order number is looking for that order: orders first.
  if (looksLikeOrderNumber(query)) recordGroups.sort((a) => (a.finder.key === 'orders' ? -1 : 1))
  const waiting = recordGroups.some(({ result }) => result.isPending && result.fetchStatus !== 'idle')
  const found = recordGroups.reduce((sum, { result }) => sum + (result.data?.hits.length ?? 0), 0) + pages.length + settings.length
  const canAdd = access.permissions.includes(PERMISSIONS.MANAGE_PRODUCTS) && !access.isVendor

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
      <h1 className="text-xl font-semibold text-neutral-900 lg:text-2xl">Search</h1>
      <div className="flex h-12 items-center gap-2 rounded-lg border-2 border-primary-600 bg-white pr-1 pl-3 focus-within:ring-2 focus-within:ring-primary-100">
        <Search className="h-5 w-5 shrink-0 text-neutral-500" aria-hidden="true" />
        <input
          ref={inputRef}
          type="search"
          // The page is for typing: the box is ready as it opens, from the menu or from ⌘K.
          autoFocus
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
          placeholder="Products, suppliers, orders, settings"
          aria-label="Search everything"
          className="min-w-0 flex-1 bg-transparent text-base text-neutral-900 placeholder:text-neutral-500 focus:outline-none [&::-webkit-search-cancel-button]:hidden"
        />
        {typed && (
          <button
            type="button"
            onClick={() => {
              setTyped('')
              setParams({}, { replace: true })
              inputRef.current?.focus()
            }}
            aria-label="Clear"
            className="flex h-10 w-10 items-center justify-center rounded-md text-neutral-500 hover:bg-neutral-100"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        )}
      </div>

      {!query && <WhatYouCanFind />}

      {query && !online && (
        <p className="rounded-md bg-neutral-100 px-3 py-2 text-sm text-neutral-700">
          You’re offline: products, suppliers and orders need a connection. Pages and settings are below.
        </p>
      )}

      {query &&
        recordGroups.map(({ finder, result }) =>
          result.data && result.data.hits.length > 0 ? (
            <ResultGroup key={finder.key} title={finder.title}>
              {result.data.hits.map((hit) => (
                <HitRow key={hit.id} hit={hit} icon={iconFor(finder)} query={query} />
              ))}
              {result.data.total > SHOWN_PER_GROUP && (
                <li>
                  <Link
                    to={finder.allPath(query)}
                    className="flex min-h-11 items-center justify-between gap-3 px-4 py-2.5 text-sm font-semibold text-primary-700 hover:bg-neutral-50"
                  >
                    {finder.allLabel(result.data.total, query)}
                    <ChevronRight className="h-4 w-4 text-neutral-400" aria-hidden="true" />
                  </Link>
                </li>
              )}
            </ResultGroup>
          ) : null,
        )}

      {pages.length > 0 && (
        <ResultGroup title="Pages">
          {pages.map((page) => (
            <HitRow
              key={page.path + page.label}
              hit={{ id: page.path + page.label, title: page.label, detail: page.description, to: page.path + ('opens' in page && page.opens ? page.opens : '') }}
              icon={<LayoutGrid className="h-5 w-5" aria-hidden="true" />}
              query={query}
            />
          ))}
        </ResultGroup>
      )}

      {settings.length > 0 && (
        <ResultGroup title="Settings">
          {settings.map((id) => {
            const line = SETTING_LINES[id]
            const on = stateOf(id)
            return (
              <HitRow
                key={id}
                hit={{
                  id,
                  title: line.name,
                  detail: `${line.group} · ${line.help}`,
                  to: `/app/settings#${id}`,
                }}
                pill={on === undefined ? undefined : <StatePill on={on} />}
                icon={<Settings className="h-5 w-5" aria-hidden="true" />}
                query={query}
              />
            )
          })}
        </ResultGroup>
      )}

      {query && waiting && found === 0 && <p className="text-sm text-neutral-500" role="status">Looking…</p>}

      {query && !waiting && found === 0 && (
        <div className="flex flex-col items-start gap-3 py-4" role="status">
          <p className="text-lg font-semibold text-neutral-900">Nothing called “{query}”</p>
          <p className="text-neutral-700">
            Check the spelling, or type less of it{query.length > 4 ? `, like “${query.slice(0, 4)}”` : ''}.
          </p>
          {canAdd && (
            <Link
              to={`/app/products/new?name=${encodeURIComponent(query)}`}
              className="inline-flex min-h-11 items-center gap-2 rounded-md border border-neutral-300 bg-white px-4 text-sm font-semibold text-neutral-900 hover:bg-neutral-50"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add a product called “{query}”
            </Link>
          )}
          {talk && (
            <div className="mt-2 flex w-full flex-col items-start gap-2.5 border-t border-neutral-200 pt-4">
              <p className="text-neutral-700">
                Can’t find it? It may not be in Procurepaddy yet. Tell us what you need; {RESPONDER} replies {REPLY_PROMISE}.
              </p>
              <a
                href={talk.whatsAppHref(`I searched for “${query}” and found nothing.`)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-11 items-center gap-2 rounded-md bg-accent-700 px-4 text-sm font-semibold text-white hover:bg-accent-800"
              >
                <MessageCircle className="h-4 w-4" aria-hidden="true" />
                WhatsApp us
              </a>
              <p className="text-xs text-neutral-600">Opens WhatsApp with “{query}” already typed.</p>
            </div>
          )}
        </div>
      )}

      {query && atBranch && found > 0 && (
        <p className="text-sm text-neutral-500">At {branch?.working?.name}, the branch you’re on.</p>
      )}
    </div>
  )
}

function iconFor(finder: RecordFinder) {
  const Icon = finder.icon === 'box' ? Package : finder.icon === 'truck' ? Truck : FileText
  return <Icon className="h-5 w-5" aria-hidden="true" />
}

function ResultGroup({ title, children }: { title: string; children: ReactNode }) {
  const id = `search-${title.toLowerCase().replace(/\s+/g, '-')}`
  return (
    <section aria-labelledby={id} className="flex flex-col gap-1.5">
      <h2 id={id} className="text-xs font-semibold tracking-wide text-neutral-500 uppercase">
        {title}
      </h2>
      <ul className="divide-y divide-neutral-100 overflow-hidden rounded-lg border border-neutral-200 bg-white">{children}</ul>
    </section>
  )
}

function HitRow({ hit, icon, query, pill }: { hit: SearchHit; icon: ReactNode; query: string; pill?: ReactNode }) {
  return (
    <li>
      <Link to={hit.to} className="flex min-h-11 items-center gap-3 px-4 py-2.5 hover:bg-neutral-50" data-search-hit={hit.title}>
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-neutral-100 text-neutral-600">{icon}</span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold text-neutral-900">
            <Marked text={hit.title} query={query} />
          </span>
          {hit.detail && <span className="mt-0.5 line-clamp-2 block text-sm text-neutral-600">{hit.detail}</span>}
        </span>
        {pill ?? (hit.orderStatus && <StatusPill status={hit.orderStatus} />)}
      </Link>
    </li>
  )
}

/** The typed words, marked where they appear in a name. */
function Marked({ text, query }: { text: string; query: string }) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  if (!words.length) return <>{text}</>
  const pattern = new RegExp(`(${words.map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'gi')
  return (
    <>
      {text.split(pattern).map((part, index) =>
        words.includes(part.toLowerCase()) ? (
          <mark key={index} className="rounded-sm bg-warning-100 text-inherit">
            {part}
          </mark>
        ) : (
          <span key={index}>{part}</span>
        ),
      )}
    </>
  )
}

function WhatYouCanFind() {
  const kinds: [string, string][] = [
    ['A product', 'Its name or SKU, like rice or RICE-0001'],
    ['A supplier', 'Like Mama Gold Foods'],
    ['A purchase order', 'Its number, like PO-0042, or the supplier’s name'],
    ['A page', 'Like Transfers, Price sheet or Automatic SKUs'],
    ['A setting', 'Like tabs, VAT or areas'],
  ]
  return (
    <div className="flex flex-col gap-2">
      <p className="text-neutral-700">Type a name, a code or a number. You can find:</p>
      <ul className="divide-y divide-neutral-100 rounded-lg border border-neutral-200 bg-white">
        {kinds.map(([kind, example]) => (
          <li key={kind} className="px-4 py-2.5">
            <span className="block text-sm font-semibold text-neutral-900">{kind}</span>
            <span className="block text-sm text-neutral-600">{example}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
