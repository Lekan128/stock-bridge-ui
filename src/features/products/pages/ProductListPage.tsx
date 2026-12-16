import { AddBranchProductsSheet } from '@/features/branches/BranchProductPicker'
import { WaitingSalesLine } from '@/features/selling/sale/WaitingSalesLine'
import { useRecordsHere } from '@/features/branches/useRecordsHere'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowLeftRight, Layers, MessageSquarePlus, PackagePlus, Share2, Truck, X } from 'lucide-react'
import { useOptionalWorkingBranch } from '@/features/branches/useWorkingBranch'
import { hasAreas } from '@/features/branches/areas'
import { myAreas, useWorkArea } from '@/features/branches/workArea'
import { ReceivedSheet } from '@/features/moves/ReceivedSheet'
import { useMoveSheet } from '@/features/moves/useMoveSheet'
import { useMoveIntent } from '@/features/moves/moveIntent'
import { BranchLevelDialog } from '@/features/branches/BranchLevelDialog'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { PERMISSIONS } from '@/auth/permissions'
import { useAuth } from '@/auth/useAuth'
import { SharedLinksSheet } from '@/features/share/SharedLinksSheet'
import { TurnOnShareSheet } from '@/features/share/TurnOnShareSheet'
import { PutInGroupSheet } from '@/features/products/groups/PutInGroupSheet'
import { useGroupSettings } from '@/features/products/groups/useProductGroups'
import { ShareTickedSheet } from '@/features/share/ShareTickedSheet'
import { useShareSettings } from '@/features/share/useShareSettings'
import { Button } from '@/components/Button'
import { ErrorState } from '@/components/ErrorState'
import { Pagination } from '@/components/Pagination'
import { SavedDataNote } from '@/components/SavedDataNote'
import { CatalogProductList } from '@/features/catalog/CatalogProductList'
import { syncCatalog } from '@/features/catalog/catalogStore'
import { useCatalogList, useCatalogState, type CatalogList } from '@/features/catalog/useCatalog'
import { useToast } from '@/components/useToast'
import { EmptyProductsState } from '@/features/products/components/EmptyProductsState'
import { IncomingStockNotice } from '@/features/products/components/IncomingStockNotice'
import { NewProductSearchModal } from '@/features/products/components/NewProductSearchModal'
import { ProductCard } from '@/features/products/components/ProductCard'
import { ProductListSkeleton } from '@/features/products/components/ProductListSkeleton'
import {
  ProductTable,
  type ProductQuickActions,
  type ProductSort,
  type ProductSortField,
  type ProductTableSelection,
} from '@/features/products/components/ProductTable'
import { AttentionLine, type AttentionItem } from '@/features/products/components/AttentionLine'
import { InventoryActionBar } from '@/features/products/components/InventoryActionBar'
import { InventoryActions, InventoryBar, type InventoryBarProps, type StockLevelFilter } from '@/features/products/components/InventoryBar'
import { useStockActions } from '@/features/products/hooks/useStockActions'
import type { CardSelection } from '@/features/catalog/CatalogProductList'
import { useDataIssuesNotice } from '@/features/products/quality/useDataIssuesNotice'
import { productsApi } from '@/features/products/api/productsApi'
import { DataIssuesBanner } from '@/features/products/quality/DataIssuesBanner'
import { ManageCategoriesModal } from '@/features/products/categories/ManageCategoriesModal'
import type { CompanyCategory } from '@/features/products/categories/types'
import { useCompanyCategories } from '@/features/products/categories/useCompanyCategories'
import { useProductIncoming } from '@/features/products/hooks/useProductIncoming'
import { useProducts } from '@/features/products/hooks/useProducts'
import type { Product, ProductStatusFilter, StockStatusFilter } from '@/features/products/types'
import { useDebouncedValue } from '@/hooks/useDebouncedValue'
import { useOnlineStatus } from '@/hooks/useOnlineStatus'
import type { PriceFilter } from '@/features/catalog/types'
import { PriceSheetLink } from '@/features/selling/components/PriceSheetLink'
import { SellingStaffNotice } from '@/features/selling/components/SellingStaffNotice'
import { WaitingMovesLine } from '@/features/moves/WaitingMovesLine'
import { useSellingPolicy } from '@/features/selling/useSellingPolicy'
import { StockWorthLine } from '@/features/selling/components/StockWorthLine'
import { downloadBlob } from '@/utils/downloadBlob'
import { NeedsALookList, lookSummary, useNeedsALook } from '@/features/products/NeedsALook'
import { LookEverywhere } from '@/features/search/LookEverywhere'

function isStockStatusFilter(value: string | null): value is StockStatusFilter {
  return value === 'OK' || value === 'LOW' || value === 'OUT'
}

const PAGE_SIZE = 20
/** Seen the phone's "press and hold" tip (§9.9): shown once per phone. */
const HOLD_TIP_KEY = 'pp.inventory.holdTipSeen'

/**
 * A phone's "Select all" while selecting (§9.9): the laptop's top box, as a line above the cards. Nothing ticked: ticks
 * the whole list as searched and filtered. Anything ticked: clears every tick, wherever it is.
 */
function SelectAllLine({ count, total, onToggle }: { count: number; total: number; onToggle: (all: boolean) => void }) {
  const ref = useRef<HTMLInputElement>(null)
  const all = count > 0 && count >= total
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = count > 0 && !all
  }, [count, all])
  const words = count === 0 ? `Select all ${total.toLocaleString()}` : all ? `All ${count.toLocaleString()} ticked · Clear all` : `Clear all ${count.toLocaleString()} ticked`
  return (
    <label
      className={`flex items-center gap-3 rounded-lg border px-3 py-2.5 text-sm font-medium md:hidden ${
        count > 0 ? 'border-primary-200 bg-primary-50 text-primary-800' : 'border-neutral-200 bg-white text-neutral-900'
      }`}
    >
      <input
        ref={ref}
        type="checkbox"
        checked={all}
        onChange={() => onToggle(count === 0)}
        className="h-4 w-4 rounded-sm border-neutral-300 accent-primary-600"
      />
      <span className="flex-1">{words}</span>
      {count === 0 && <span className="text-xs font-normal text-neutral-500">follows your search</span>}
    </label>
  )
}
/**
 * The top box ticks at most this many: enough for a whole category or search, and few enough that the next screen
 * (Stock in takes the products in its address) and a shared link stay workable.
 */
const MOST_TICKED_AT_ONCE = 200
/** How long typing pauses before a search runs: against the server, and on the phone's copy. */
const SERVER_SEARCH_PAUSE_MS = 350
const DEVICE_SEARCH_PAUSE_MS = 100

const NO_PRODUCTS: Product[] = []

const SORT_FIELDS: ProductSortField[] = ['name', 'sku', 'unitPrice', 'quantityOnHand', 'active']
const DEFAULT_SORT: ProductSort = { field: 'name', direction: 'asc' }

/**
 * The list's search, filters, sort and page, read from the URL.
 *
 * They used to be component state, so opening a product and coming back — the single most common
 * round trip on this screen — dropped the search, every filter and the page you were on. In the
 * URL they survive Back, a reload, and being pasted to a colleague. Defaults are left OUT of the
 * URL, so the plain list is still just `/app/products`.
 *
 * `status` defaults to ACTIVE, not all. The dashboard's "Well stocked / Low / Out of stock" counts
 * are active-only (`ProductRepository.count*ByClientId`), and the list they link into used to
 * include deactivated products — so a card reading "Out of stock: 3" could open onto five rows.
 * Deactivated products are one tap away under the status filter.
 */
interface ListState {
  search: string
  statusFilter: ProductStatusFilter
  categoryFilter: string
  stockLevelFilter: StockLevelFilter
  /** `?price=has|none` - the selling-price census (`SELLING_PRICE_PLAN.md` §6.5). */
  priceFilter: PriceFilter
  sort: ProductSort
  page: number
}

function readListState(params: URLSearchParams): ListState {
  const status = params.get('status')
  const stockStatus = params.get('stockStatus')
  const [sortField, sortDirection] = (params.get('sort') ?? '').split(',')
  const page = Number(params.get('page'))
  return {
    search: params.get('q') ?? '',
    statusFilter: status === 'all' || status === 'inactive' ? status : 'active',
    categoryFilter: params.get('category') ?? '',
    stockLevelFilter: isStockStatusFilter(stockStatus) ? stockStatus : 'all',
    priceFilter: params.get('price') === 'has' ? 'has' : params.get('price') === 'none' ? 'none' : 'all',
    sort: SORT_FIELDS.includes(sortField as ProductSortField)
      ? { field: sortField as ProductSortField, direction: sortDirection === 'desc' ? 'desc' : 'asc' }
      : DEFAULT_SORT,
    // 1-based in the URL, because people read it; 0-based everywhere else.
    page: Number.isInteger(page) && page > 1 ? page - 1 : 0,
  }
}

export function ProductListPage() {
  const { user, client } = useAuth()
  const { showToast } = useToast()
  const navigate = useNavigate()
  const permissions = user?.type === 'tenant' ? user.permissions : []
  const canManageProducts = permissions.includes(PERMISSIONS.MANAGE_PRODUCTS)
  const canChangePrices = permissions.includes(PERMISSIONS.CHANGE_SELLING_PRICES)
  /**
   * Who may reach the bulk import pipeline. Mirrors its controller exactly — MANAGE_PRODUCTS or
   * MANAGE_INVENTORY (bulk-import contract §3) — so a storekeeper, who holds only the second,
   * still sees the affordance that leads to bulk stock-in.
   */
  const canImport = canManageProducts || permissions.includes(PERMISSIONS.MANAGE_INVENTORY)
  // At a branch the person only views, nothing here records (UX §4.1, "View only").
  const recordsHere = useRecordsHere()
  // Bringing stock in from a sheet records it - not at a branch the person only views.
  const canStockInSheet = canImport && recordsHere
  const canStockIn = recordsHere && permissions.includes(PERMISSIONS.STOCK_IN)
  const canStockOut = recordsHere && permissions.includes(PERMISSIONS.STOCK_OUT)
  // Count stock (the "⋯" page) corrects figures, as the product page's Count does: whoever manages the stock here.
  const canCount = recordsHere && permissions.includes(PERMISSIONS.MANAGE_INVENTORY)
  // Select rows → Send (MULTI_BRANCH_UX_PLAN.md §5.4): from the branch this phone is at.
  const branch = useOptionalWorkingBranch()
  const canSendSelected =
    (branch?.isMultiBranch ?? false) &&
    permissions.includes(PERMISSIONS.SEND_STOCK) &&
    branch?.working != null &&
    branch.recordable.some((entry) => entry.id === branch.working?.id)
  // A low-stock level for the selection at this branch (Phase 4): at a branch, MANAGE_PRODUCTS.
  const levelBranch = branch?.isMultiBranch && !branch.isAll && canManageProducts ? branch.working : null
  const [settingLevel, setSettingLevel] = useState(false)
  // All branches, on a laptop: every branch's figure in a By branch column (UX §5.1).
  const offersByBranch = (branch?.isMultiBranch ?? false) && (branch?.isAll ?? false)
  const [byBranchChosen, setByBranch] = useState(false)
  const byBranch = offersByBranch && byBranchChosen
  // Move stock between this branch's areas (STOCK_AREAS_PART_2.md): done every day where there are areas,
  // so it sits on the list itself, and the selection can be moved too.
  const canMove =
    canStockOut &&
    branch?.working != null &&
    !branch.isAll &&
    hasAreas(branch.working) &&
    branch.recordable.some((entry) => entry.id === branch.working?.id)
  const share = useShareSettings()
  const canShare = share.on && permissions.includes(PERMISSIONS.SHARE_PRODUCTS)
  // Off, it stays in ⋯ marked Off for whoever can switch it on (§9.11); everyone else sees nothing.
  const canTurnOnShare = share.loaded && !share.on && permissions.includes(PERMISSIONS.MANAGE_COMPANY_PROFILE)
  const [turningOnShare, setTurningOnShare] = useState(false)
  // Ticked products are shared from the branch being worked at (§9.6), never from "All branches".
  const canSharePicked = canShare && branch?.working != null && !branch.isAll
  const groupSettings = useGroupSettings(permissions.includes(PERMISSIONS.MANAGE_PRODUCTS))
  const canGroupTicked = groupSettings.on && permissions.includes(PERMISSIONS.MANAGE_PRODUCTS)
  const canSelect = canImport || canSendSelected || canMove || levelBranch != null || canSharePicked
  const moveSheet = useMoveSheet()
  // Give back or report what arrived (Part 6): for anyone who works in an area of this branch.
  const givesHere =
    (canStockIn || canStockOut) && branch?.working != null && !branch.isAll && hasAreas(branch.working) && myAreas(branch.working).length > 0
  const [givenOpen, setGivenOpen] = useState(false)
  // One button, worded for who's holding the phone (Part 5): Ask for stock for a cook, Move stock otherwise.
  const moveIntent = useMoveIntent()
  const [searchParams, setSearchParams] = useSearchParams()
  const { search: committedSearch, statusFilter, categoryFilter, stockLevelFilter, priceFilter: requestedPriceFilter, sort, page } =
    readListState(searchParams)
  // Only where a selling price exists at all - for anyone else the filter is ignored, not obeyed.
  const { showsSellingPrice, recordsSales, sellsMadeHere } = useSellingPolicy()
  // "Kept in stock" or "Made here" (V90, selling till Step 4): two tabs once a company sells what it makes.
  const [madeHereTab, setMadeHereTab] = useState(false)
  const showingMadeHere = sellsMadeHere && madeHereTab
  const priceFilter: PriceFilter = showsSellingPrice ? requestedPriceFilter : 'all'
  // What is in the box right now; the URL only takes it once typing pauses.
  const [search, setSearch] = useState(committedSearch)
  // Settings → Categories opens them here (`?categories=open`, SETTINGS_WAYFINDING_PLAN.md).
  const [manageCategoriesOpen, setManageCategoriesOpen] = useState(() => searchParams.get('categories') === 'open')
  // Ticks stay through search, filters, pages and opening a product, until Clear or the tab closes
  // (GADGET_SELLERS_PLAN.md §9.7). Kept per person, so a tab signed in as someone else never sees them.
  const ticksKey = `inventory-ticks:${user?.id ?? ''}`
  const [selectedIds, setSelectedIds] = useState<string[]>(() => readTicks(ticksKey).ids)
  /** The ticked products' names, for "Show only these" when some aren't on screen. */
  const [tickedNames, setTickedNames] = useState<Record<string, string>>(() => readTicks(ticksKey).names)
  const [showingTicked, setShowingTicked] = useState(false)
  const [addProductOpen, setAddProductOpen] = useState(false)
  // Share products (GADGET_SELLERS_PLAN.md §9): ⋯ › Shared links, with the switch on and SHARE_PRODUCTS. Search
  // opens it with ?open=shared-links.
  const [sharedLinksOpen, setSharedLinksOpen] = useState(false)
  const [sharingTicked, setSharingTicked] = useState(false)
  /** Ticked › Put in a group (§9.10). Groups off means none of it shows (owner, 2026-12-16). */
  const [groupingTicked, setGroupingTicked] = useState(false)
  const [openLinkId, setOpenLinkId] = useState<string | null>(null)
  useEffect(() => {
    if (searchParams.get('open') !== 'shared-links' || !share.loaded) return
    if (canShare) {
      setOpenLinkId(searchParams.get('link'))
      setSharedLinksOpen(true)
    }
    const next = new URLSearchParams(searchParams)
    next.delete('open')
    next.delete('link')
    setSearchParams(next, { replace: true })
  }, [searchParams, setSearchParams, share.loaded, canShare])
  /** Phone selection (long press) is a mode; the desktop table's checkboxes are always there. */
  const [selecting, setSelecting] = useState(() => readTicks(ticksKey).ids.length > 0)
  /** Started from ⋯ › Select products (§9.9): chosen, so it waits for taps with nothing ticked, until Clear. */
  const [chosenSelecting, setChosenSelecting] = useState(false)
  useEffect(() => {
    writeTicks(ticksKey, selectedIds, tickedNames)
    // Unticking the last one ends selecting started by press and hold, the same as Clear.
    if (selectedIds.length === 0) {
      if (!chosenSelecting) setSelecting(false)
      setShowingTicked(false)
    }
  }, [ticksKey, selectedIds, tickedNames, chosenSelecting])
  /** The phone's one-time tip about press and hold (§9.9), until ✕ or the first time they select. */
  const [holdTipSeen, setHoldTipSeen] = useState(() => localStorage.getItem(HOLD_TIP_KEY) === '1')
  function seeHoldTip() {
    localStorage.setItem(HOLD_TIP_KEY, '1')
    setHoldTipSeen(true)
  }
  function startSelecting() {
    setSelecting(true)
    setChosenSelecting(true)
    seeHoldTip()
  }
  const searchRef = useRef<HTMLInputElement>(null)

  /**
   * Where the list comes from. Once a complete copy of the catalogue is on the device (A3), every
   * search, filter, sort and scroll is answered there — instantly, offline included, at any
   * catalogue size. Until then (the first download, or a device too full to hold one) it is the
   * server's paged list, exactly as before.
   */
  const catalog = useCatalogState()
  const onDevice = catalog.phase === 'ready'

  // The pause before a search runs is there to spare the server a request per keystroke. Answered
  // on the phone (~30 ms at 100,000 products on a throttled CPU, Phase H) there is nothing to
  // spare, so it only has to be long enough to let a scanner's burst of keys land as one search.
  const debouncedSearch = useDebouncedValue(search, onDevice ? DEVICE_SEARCH_PAUSE_MS : SERVER_SEARCH_PAUSE_MS)

  /**
   * Every change to the list's state goes through here. `replace`, so filtering and paging don't
   * pile up history entries — Back should leave the list, not undo the last chip. Anything that
   * changes WHICH rows match also goes back to page 1, since the old page may no longer exist.
   */
  function updateListState(patch: Record<string, string | null>, { resetPage = true } = {}) {
    setSearchParams(
      (previous) => {
        const next = new URLSearchParams(previous)
        for (const [key, value] of Object.entries(patch)) {
          if (value == null || value === '') next.delete(key)
          else next.set(key, value)
        }
        if (resetPage) next.delete('page')
        return next
      },
      { replace: true },
    )
  }

  useEffect(() => {
    if (debouncedSearch !== committedSearch) updateListState({ q: debouncedSearch })
    // Only a settled keystroke should write; the URL changing for any other reason must not.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedSearch])

  // The route requires VIEW_PRODUCTS, which is all the category list needs.
  const categoryList = useCompanyCategories(true)

  const online = useOnlineStatus()
  // In an area view (Part 3.6) the list is the area's products; the rest are one tap away.
  const [showOthers, setShowOthers] = useState(false)
  const areaView = useWorkArea(branch && !branch.isAll ? branch.working : null)
  const whereShown = areaView.area ? `the ${areaView.area.name}` : areaView.viewAreaIds ? 'your areas' : null
  const catalogList = useCatalogList(
    {
      search: committedSearch,
      status: statusFilter,
      categoryId: categoryFilter,
      stockStatus: stockLevelFilter,
      price: priceFilter,
      sort,
      showOthers: whereShown ? showOthers : undefined,
      madeHere: showingMadeHere ? 'only' : undefined,
    },
    onDevice,
  )
  const madeHereCount = useCatalogList(
    { search: '', status: 'active', categoryId: '', stockStatus: 'all', sort: { field: 'name', direction: 'asc' }, madeHere: 'only' },
    onDevice && sellsMadeHere,
  ).total
  const [renderedProducts, setRenderedProducts] = useState<Product[]>([])

  const serverQuery = {
    search: committedSearch || undefined,
    active: statusFilter === 'all' ? undefined : statusFilter === 'active',
    categoryId: categoryFilter || undefined,
    stockStatus: stockLevelFilter === 'all' ? undefined : stockLevelFilter,
    hasSellingPrice: priceFilter === 'all' ? undefined : priceFilter === 'has',
    sort: `${sort.field},${sort.direction}`,
  }
  const server = useProducts({ ...serverQuery, page, size: PAGE_SIZE }, { enabled: !onDevice })
  const { data, loading, error, refetch } = server
  /** Every product the list holds, on every page or all down the long list. */
  const listTotal = onDevice ? catalogList.total : (data?.totalElements ?? 0)
  const showingSaved = onDevice ? (!online || catalog.behind) && catalog.syncedAt != null : server.showingSaved
  const updatedAt = onDevice ? catalog.syncedAt : server.updatedAt
  // A promise, so "Trying…" lasts as long as the attempt does.
  const retryRefresh = onDevice ? () => syncCatalog() : refetch

  // Quick stock in / out from a row or card (C1, U2): the same sheets and Undo as the product page.
  // The device catalogue and caches update through the outbox; the server's paged list is refetched.
  const stockActions = useStockActions({ onChanged: () => (onDevice ? undefined : refetch()) })
  const quickActions: ProductQuickActions | undefined =
    canStockIn || canStockOut ? { canStockIn, canStockOut, onAction: (kind, product) => stockActions.open(kind, product) } : undefined

  // Stock bought from ProcurePal and not yet received. Surfaced beside — never inside — the
  // quantity on hand, so "12 usable, 20 incoming" can never be misread as 32 usable.
  // On the device every row already carries its incoming figure, so nothing needs deriving from
  // orders; an empty list says exactly that and asks the server for nothing.
  const { incomingFor, totals: serverIncomingTotals } = useProductIncoming(onDevice ? NO_PRODUCTS : data?.content)
  const incomingTotals = onDevice
    ? { ...catalogList.incoming, awaitingReceiptUnits: 0, approximate: false }
    : serverIncomingTotals

  // The notices that used to stack above the list, folded into one line (C1, U1).
  const dataIssues = useDataIssuesNotice()
  // The small line (BRANCH_PRICES_PLAN.md 9.2): what to fix or check at the branch, or every branch in All branches.
  const multiBranch = branch?.isMultiBranch === true
  const look = useNeedsALook(branch && !branch.isAll ? branch.working?.id : undefined, undefined, multiBranch && online)
  const attention: AttentionItem[] = []
  if (look.data && look.data.items.length > 0) {
    attention.push({
      key: 'needs-a-look',
      summary: lookSummary(look.data, branch && !branch.isAll ? branch.working?.name : undefined),
      content: <NeedsALookList answer={look.data} showBranch={!!branch?.isAll} />,
    })
  }
  if (dataIssues.issues.length > 0) {
    const count = dataIssues.issues.length
    attention.push({
      key: 'data-issues',
      summary: `${count} ${count === 1 ? 'product needs' : 'products need'} a quick fix`,
      content: <DataIssuesBanner issues={dataIssues.issues} onDismiss={dataIssues.dismiss} />,
    })
  }
  if (incomingTotals.units > 0) {
    attention.push({
      key: 'incoming',
      summary:
        incomingTotals.awaitingReceiptUnits > 0
          ? `${incomingTotals.awaitingReceiptUnits} units delivered, waiting for you to confirm`
          : `${incomingTotals.approximate ? 'at least ' : ''}${incomingTotals.units} units on the way`,
      content: (
        <IncomingStockNotice
          units={incomingTotals.units}
          productCount={incomingTotals.productCount}
          awaitingReceiptUnits={incomingTotals.awaitingReceiptUnits}
          approximate={incomingTotals.approximate}
        />
      ),
    })
  }

  // The rows on screen, for the keyboard (C1): `/` search, j/k move, i/o stock in or out, Enter open.
  const shownRef = useRef<Product[]>([])
  shownRef.current = onDevice ? renderedProducts : (data?.content ?? [])
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return
      const target = event.target instanceof HTMLElement ? event.target : null
      if (target?.closest('input, textarea, select, [contenteditable="true"], [role="dialog"], [role="menu"]')) return
      if (document.getElementById('root')?.inert) return
      if (event.key === '/') {
        event.preventDefault()
        searchRef.current?.focus()
        return
      }
      if (!['j', 'k', 'i', 'o'].includes(event.key)) return
      const rows = [...document.querySelectorAll<HTMLElement>('[data-product-row]')].filter((row) => row.offsetParent !== null)
      if (rows.length === 0) return
      const current = rows.findIndex((row) => row.contains(document.activeElement))
      if (event.key === 'j' || event.key === 'k') {
        event.preventDefault()
        const next = current === -1 ? 0 : Math.min(rows.length - 1, Math.max(0, current + (event.key === 'j' ? 1 : -1)))
        rows[next].querySelector<HTMLElement>('[data-row-link]')?.focus()
        rows[next].scrollIntoView({ block: 'nearest' })
        return
      }
      if (current === -1) return
      const product = shownRef.current.find((entry) => entry.id === rows[current].dataset.productRow)
      if (!product) return
      if (event.key === 'i' && canStockIn) {
        event.preventDefault()
        stockActions.open('in', product)
      } else if (event.key === 'o' && canStockOut) {
        event.preventDefault()
        stockActions.open('out', product)
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  })

  /** Phone selection: a long press starts it with that card ticked. */
  const cardSelection: CardSelection | undefined = canSelect
    ? {
        active: selecting,
        selectedIds,
        onToggle: (id) => toggleSelected(id, !selectedIds.includes(id)),
        onStart: (id) => {
          setSelecting(true)
          seeHoldTip()
          if (!selectedIds.includes(id)) toggleSelected(id, true)
        },
      }
    : undefined

  function handleSortChange(field: ProductSortField) {
    const direction = sort.field === field && sort.direction === 'asc' ? 'desc' : 'asc'
    const isDefault = field === DEFAULT_SORT.field && direction === DEFAULT_SORT.direction
    updateListState({ sort: isDefault ? null : `${field},${direction}` })
  }

  function handlePageChange(nextPage: number) {
    updateListState({ page: nextPage > 0 ? String(nextPage + 1) : null }, { resetPage: false })
  }

  /**
   * Entry point into bulk stock-in for a chosen set of rows (spec §8.1). The ids ride in the
   * query string so the sheet downloaded on the next screen is pre-filled with exactly these
   * products — contract §3's `productIds`, which wins over `filter`.
   */
  function handleSendSelected() {
    navigate(`/app/transfers/send?products=${selectedIds.join(',')}`)
    clearTicks()
  }

  function handleMoveSelected() {
    moveSheet.open(selectedIds)
  }

  // Going on to do something with them is the end of this selection: ticks kept for later would surprise.
  function handleStockInSelected() {
    navigate(`/app/products/import/new?kind=STOCK_IN&productIds=${selectedIds.join(',')}`)
    clearTicks()
  }

  function toggleSelected(id: string, selected: boolean) {
    setSelectedIds((current) => (selected ? [...current.filter((entry) => entry !== id), id] : current.filter((entry) => entry !== id)))
    if (selected) rememberNames(shownRef.current.filter((product) => product.id === id))
  }

  function rememberNames(products: Product[]) {
    if (products.length === 0) return
    setTickedNames((current) => {
      const next = { ...current }
      for (const product of products) next[product.id] = product.name
      return next
    })
  }

  function clearTicks() {
    setSelectedIds([])
    setTickedNames({})
    setChosenSelecting(false)
    setSelecting(false)
    setShowingTicked(false)
  }

  /** The top box: every product in the list (to a limit), not only the rows drawn; or clear every tick. */
  async function toggleAllInList(selected: boolean) {
    if (!selected) {
      // Unticks everything; selecting started from ⋯ › Select products stays open for new taps (§9.9).
      setSelectedIds([])
      setTickedNames({})
      return
    }
    try {
      const products = onDevice
        ? await catalogList.firstRows(MOST_TICKED_AT_ONCE)
        : (await productsApi.list({ ...serverQuery, page: 0, size: MOST_TICKED_AT_ONCE })).content
      rememberNames(products)
      setSelectedIds(products.map((product) => product.id))
      if (listTotal > MOST_TICKED_AT_ONCE) {
        showToast(`Ticked the first ${MOST_TICKED_AT_ONCE} of ${listTotal.toLocaleString()}. Search or filter to tick others.`, 'info')
      }
    } catch {
      showToast('We couldn’t tick them all. Try again.', 'error')
    }
  }

  function handleStatusFilterChange(value: ProductStatusFilter) {
    updateListState({ status: value === 'active' ? null : value })
  }

  function handleCategoryFilterChange(categoryId: string) {
    updateListState({ category: categoryId })
  }

  function handlePriceFilterChange(value: PriceFilter) {
    updateListState({ price: value === 'all' ? null : value })
  }

  function handleStockLevelFilterChange(value: StockLevelFilter) {
    updateListState({ stockStatus: value === 'all' ? null : value })
  }

  /** Whether any row on screen shows this category — and so says something stale after a change. */
  function isOnScreen(categoryId: string) {
    return (data?.content ?? []).some((product) => product.categoryId === categoryId)
  }

  /**
   * A rename changes what rows on screen say, so the page is reloaded when one of them is in that
   * category. A delete does the same, and a filter on the deleted category falls back to all of
   * them (which reloads anyway).
   */
  function handleCategorySaved(category: CompanyCategory) {
    categoryList.upsert(category)
    // A rename changes the name on every product in it; the feed carries that to the device copy.
    void syncCatalog()
    if (isOnScreen(category.id)) refetch()
  }

  function handleCategoryDeleted(category: CompanyCategory) {
    categoryList.remove(category.id)
    void syncCatalog()
    if (categoryFilter === category.id) handleCategoryFilterChange('')
    else if (isOnScreen(category.id)) refetch()
  }

  function closeManageCategories() {
    setManageCategoriesOpen(false)
    if (searchParams.has('categories')) {
      const next = new URLSearchParams(searchParams)
      next.delete('categories')
      setSearchParams(next, { replace: true })
    }
    // Product counts are the server's to work out; fetch them fresh for next time.
    categoryList.reload()
  }

  async function handleExport() {
    try {
      const blob = await productsApi.export()
      downloadBlob(blob, 'products-export.xlsx')
    } catch {
      showToast('Could not export products. Please try again.', 'error')
    }
  }

  // "Nothing here yet" (the onboarding empty state) vs "nothing matches". With ACTIVE as the
  // default filter, an empty answer to the plain list is ambiguous — a brand-new catalog, or one
  // whose every product is deactivated — so that one case asks the server once more, unfiltered.
  const isDefaultView = !committedSearch && !categoryFilter && stockLevelFilter === 'all'
  const noResults = !loading && !error && data != null && data.totalElements === 0
  const activeViewIsEmpty = noResults && isDefaultView && statusFilter === 'active'
  const [catalogHasInactive, setCatalogHasInactive] = useState<boolean | null>(null)
  useEffect(() => {
    if (!activeViewIsEmpty) return
    let cancelled = false
    productsApi
      .list({ page: 0, size: 1 })
      .then((response) => {
        if (!cancelled) setCatalogHasInactive(response.totalElements > 0)
      })
      .catch(() => {
        if (!cancelled) setCatalogHasInactive(false)
      })
    return () => {
      cancelled = true
    }
  }, [activeViewIsEmpty])
  const isTrulyEmpty =
    noResults && isDefaultView && (statusFilter === 'all' || (activeViewIsEmpty && catalogHasInactive === false))
  const onlyInactiveExist = activeViewIsEmpty && catalogHasInactive === true

  const barProps: InventoryBarProps = {
    onSelectProducts: canSelect && !selecting ? startSelecting : undefined,
    search,
    onSearchChange: setSearch,
    statusFilter,
    onStatusFilterChange: handleStatusFilterChange,
    stockLevelFilter,
    onStockLevelFilterChange: handleStockLevelFilterChange,
    stockLevelCounts:
      onDevice && catalogList.ready
        ? { all: catalogList.counts.all, OK: catalogList.counts.OK, LOW: catalogList.counts.LOW, OUT: catalogList.counts.OUT }
        : undefined,
    categories: categoryList.categories,
    categoryFilter,
    onCategoryFilterChange: handleCategoryFilterChange,
    ...(showsSellingPrice
      ? {
          priceFilter,
          onPriceFilterChange: handlePriceFilterChange,
          priceCounts: onDevice && catalogList.ready ? catalogList.priceCounts : undefined,
        }
      : {}),
    onClearFilters: () => updateListState({ status: null, category: null, price: null }),
    canManageProducts,
    canRecordDelivery: recordsHere && permissions.includes(PERMISSIONS.MANAGE_INVENTORY),
    onQuickMode:
      canStockIn || canStockOut || (recordsHere && permissions.includes(PERMISSIONS.MANAGE_INVENTORY)) ? () => navigate('/app/quick') : undefined,
    onAddProduct: () => setAddProductOpen(true),
    onBulkUpload: () => navigate('/app/products/import'),
    onRecordDelivery: () => navigate('/app/products/receive'),
    onMoveStock: canMove ? () => moveSheet.open() : undefined,
    moveLabel: moveIntent,
    // The other way, in "⋯" (owner, 2026-11-01: "I can't find Ask"): Ask for stock beside Move stock, and back.
    onOtherMove: canMove
      ? moveIntent.intent === 'move'
        ? { label: 'Ask for stock', onSelect: () => moveSheet.open([], 'ask') }
        : { label: 'Move stock', onSelect: () => moveSheet.open([], 'move') }
      : undefined,
    onGiveBack: givesHere ? () => setGivenOpen(true) : undefined,
    // A list to count down, not a button on every row (owner, 2026-11-10).
    onCountStock: canCount ? () => navigate('/app/products/count') : undefined,
    onPriceSheet: showsSellingPrice && canChangePrices ? () => navigate('/app/products/prices') : undefined,
    onSharedLinks: canShare ? () => setSharedLinksOpen(true) : undefined,
    onShareOff: canTurnOnShare ? () => setTurningOnShare(true) : undefined,
    onRecordSale: recordsSales && canStockOut ? () => navigate('/app/sell') : undefined,
    onExport: () => void handleExport(),
    onSkuSettings: () => navigate('/app/products/sku-settings'),
    // Counts as they are now: a product moved into a category since this page loaded is counted (owner, 2026-11-21).
    onManageCategories: () => {
      void categoryList.reload()
      setManageCategoriesOpen(true)
    },
  }

  return (
    // Room at the bottom on a phone for the action bar pinned there.
    <div className="flex flex-col gap-4 pb-20 md:pb-0">
      {/* On a laptop the title and the screen's actions share a row (owner, 2026-11-01). On a phone the top bar
          already says "Inventory", so the heading is for screen readers and the actions are in the bar at the bottom. */}
      <div className="md:flex md:items-center md:justify-between md:gap-3">
        <h1 className="sr-only text-2xl font-semibold text-neutral-900 md:not-sr-only">Inventory</h1>
        <div className="hidden shrink-0 items-center gap-2 md:flex">
          <InventoryActions {...barProps} />
        </div>
      </div>

      <SavedDataNote showing={showingSaved} updatedAt={updatedAt} subject="stock levels" onRetry={retryRefresh} />

      <SellingStaffNotice />

      {sellsMadeHere && (
        <div role="tablist" aria-label="Kind of product" className="flex gap-5 border-b border-neutral-200">
          {([
            [false, 'Kept in stock'],
            [true, `Made here${onDevice ? ` · ${madeHereCount.toLocaleString()}` : ''}`],
          ] as const).map(([value, label]) => (
            <button
              key={String(value)}
              type="button"
              role="tab"
              aria-selected={madeHereTab === value}
              onClick={() => setMadeHereTab(value)}
              className={`-mb-px min-h-11 border-b-2 px-0.5 text-sm font-semibold ${
                madeHereTab === value ? 'border-neutral-900 text-neutral-900' : 'border-transparent text-neutral-500 hover:text-neutral-800'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      {/* Baskets left open on this phone (selling till Step 1 fixes). */}
      {recordsSales && canStockOut && <WaitingSalesLine />}

      {/* Moves waiting for this person to confirm (Part 4): the same line as quick mode's, on a laptop too. */}
      <WaitingMovesLine />

      {/* The first full download, on a catalogue big enough for it to take a moment. Smaller ones
          finish before this could be read. */}
      {catalog.phase === 'loading' && (catalog.total ?? 0) > 2000 && (
        <p role="status" className="text-sm text-neutral-500">
          Getting your stock list ready to work offline ·{' '}
          <span className="tabular-nums">
            {catalog.loaded.toLocaleString()} of {(catalog.total ?? 0).toLocaleString()}
          </span>
        </p>
      )}

      <InventoryBar ref={searchRef} {...barProps} hideStockLevels={showingMadeHere} />

      {/* What stock is worth: nothing to do with made-here items (V90). */}
      {!showingMadeHere && <StockWorthLine />}

      {priceFilter === 'none' && <PriceSheetLink lead="Pricing many at once?">Fill them in a sheet</PriceSheetLink>}

      <AttentionLine items={attention} />

      {offersByBranch && (
        <button
          type="button"
          aria-pressed={byBranch}
          onClick={() => setByBranch((on) => !on)}
          className={`hidden min-h-9 items-center self-start rounded-md border px-3 text-sm font-medium md:inline-flex ${
            byBranch ? 'border-primary-300 bg-primary-50 text-primary-800' : 'border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50'
          }`}
        >
          By branch
        </button>
      )}

      {/* The skeleton is for the FIRST load only. After that the rows on screen stay put while the
          next answer loads — dimmed, with a thin bar — instead of the whole table unmounting into
          a skeleton on every keystroke, chip and page turn. */}
      {showingTicked && selectedIds.length > 0 && (
        <TickedList
          ids={selectedIds}
          names={tickedNames}
          onUntick={(id) => toggleSelected(id, false)}
          onShowAll={() => setShowingTicked(false)}
        />
      )}

      {/* Hidden, not taken away, while only the ticked show: the search, page and scroll are where they were. */}
      <div hidden={showingTicked && selectedIds.length > 0} className="flex flex-col gap-4">
      {canSelect && !selecting && !holdTipSeen && listTotal > 0 && (
        <div role="note" className="flex items-start gap-3 rounded-lg border border-primary-200 bg-primary-50 px-3 py-2.5 text-sm text-primary-900 md:hidden">
          <p className="flex-1">
            <span className="font-semibold">Tip:</span> press and hold a product to select it. Or use ⋯ › Select products.
          </p>
          <button type="button" onClick={seeHoldTip} aria-label="Close the tip" className="-m-1 rounded p-1 text-primary-700 hover:bg-primary-100">
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}
      {canSelect && selecting && listTotal > 0 && (
        <SelectAllLine count={selectedIds.length} total={listTotal} onToggle={(all) => void toggleAllInList(all)} />
      )}
      {onDevice && (
        <OnDeviceList
          list={catalogList}
          sort={sort}
          onSortChange={handleSortChange}
          isDefaultView={isDefaultView}
          statusFilter={statusFilter}
          categoryFilter={categoryFilter}
          committedSearch={committedSearch}
          canManageProducts={canManageProducts}
          onBulkUpload={() => navigate('/app/products/import')}
          onShowAll={() => handleStatusFilterChange('all')}
          whereShown={whereShown}
          showOthers={showOthers}
          onShowOthers={setShowOthers}
          selection={canSelect ? { selectedIds, listTotal, onToggle: toggleSelected, onToggleAll: (all) => void toggleAllInList(all) } : undefined}
          selectionBar={
            canSelect && selectedIds.length > 0 ? (
              <SelectionBar
                count={selectedIds.length}
                onStockIn={canStockInSheet ? handleStockInSelected : undefined}
                onSend={canSendSelected ? handleSendSelected : undefined}
                onMove={canMove ? handleMoveSelected : undefined}
                moveLabel={moveIntent}
                onSetLevel={levelBranch ? () => setSettingLevel(true) : undefined}
                onShare={canSharePicked ? () => setSharingTicked(true) : undefined}
                onGroup={canGroupTicked ? () => setGroupingTicked(true) : undefined}
                onClear={clearTicks}
                showingTicked={showingTicked}
                onToggleShowTicked={() => setShowingTicked((on) => !on)}
              />
            ) : null
          }
          onRenderedChange={setRenderedProducts}
          quickActions={quickActions}
          cardSelection={cardSelection}
          byBranch={byBranch}
        />
      )}

      {!onDevice && loading && !data && !error && <ProductListSkeleton />}

      {!onDevice && !loading && error && <ErrorState message={error} onRetry={refetch} />}

      {!onDevice && !loading && !error && isTrulyEmpty && (
        <EmptyProductsState canManageProducts={canManageProducts} onBulkUpload={() => navigate('/app/products/import')} />
      )}

      {!onDevice && !error && !isTrulyEmpty && data && (
        <div
          aria-busy={loading || undefined}
          className={`relative flex flex-col gap-4 transition-opacity duration-150 ${loading ? 'opacity-60' : ''}`}
        >
          {loading && (
            <div className="absolute inset-x-0 -top-2 h-0.5 overflow-hidden rounded-full bg-primary-100" aria-hidden="true">
              <div className="h-full w-1/3 animate-pulse rounded-full bg-primary-500" />
            </div>
          )}
          {data.content.length === 0 ? (
            <div className="flex flex-col items-center gap-3 rounded-lg border border-neutral-200 bg-white px-4 py-10 text-center text-sm text-neutral-500">
              <p>
                {onlyInactiveExist
                  ? 'No active products. Every product in this catalog is deactivated.'
                  : categoryFilter && !committedSearch && statusFilter === 'all'
                    ? 'No products in this category yet. Choose a category on a product to add it here.'
                    : 'No products match your search.'}
              </p>
              {onlyInactiveExist && (
                <Button variant="secondary" onClick={() => handleStatusFilterChange('all')}>
                  Show all products
                </Button>
              )}
              {!onlyInactiveExist && <LookEverywhere query={committedSearch} />}
            </div>
          ) : (
            <>
              <div className="flex flex-col gap-2 md:hidden">
                {data.content.map((product) => (
                  <ProductCard
                    key={product.id}
                    product={product}
                    incoming={incomingFor(product).quantity}
                    quickActions={quickActions}
                    selection={
                      cardSelection && {
                        active: cardSelection.active,
                        selected: selectedIds.includes(product.id),
                        onToggle: () => cardSelection.onToggle(product.id),
                        onLongPress: () => cardSelection.onStart(product.id),
                      }
                    }
                  />
                ))}
              </div>
              {/* On a phone, selection lives in the bottom bar instead (C1, U4). */}
              {canSelect && selectedIds.length > 0 && (
                <SelectionBar
                count={selectedIds.length}
                onStockIn={canStockInSheet ? handleStockInSelected : undefined}
                onSend={canSendSelected ? handleSendSelected : undefined}
                onMove={canMove ? handleMoveSelected : undefined}
                moveLabel={moveIntent}
                onSetLevel={levelBranch ? () => setSettingLevel(true) : undefined}
                onShare={canSharePicked ? () => setSharingTicked(true) : undefined}
                onGroup={canGroupTicked ? () => setGroupingTicked(true) : undefined}
                onClear={clearTicks}
                showingTicked={showingTicked}
                onToggleShowTicked={() => setShowingTicked((on) => !on)}
              />
              )}
              <div className="hidden overflow-x-auto rounded-lg border border-neutral-200 bg-white md:block">
                <ProductTable
                  products={data.content}
                  sort={sort}
                  onSortChange={handleSortChange}
                  incomingFor={incomingFor}
                  selection={
                    canSelect
                      ? { selectedIds, listTotal, onToggle: toggleSelected, onToggleAll: (all) => void toggleAllInList(all) }
                      : undefined
                  }
                  quickActions={quickActions}
                  byBranch={byBranch}
                />
              </div>
            </>
          )}
          <Pagination page={data.number} totalPages={data.totalPages} onPageChange={handlePageChange} />
        </div>
      )}

      </div>

      {/* Said once, quietly, where a keyboard user is looking: under the list. */}
      <p className="hidden text-xs text-neutral-500 md:block">
        Keys: <Kbd>/</Kbd> search · <Kbd>j</Kbd> <Kbd>k</Kbd> move between products
        {canStockIn && (
          <>
            {' '}· <Kbd>i</Kbd> stock in
          </>
        )}
        {canStockOut && (
          <>
            {' '}· <Kbd>o</Kbd> stock out
          </>
        )}
{' '}
        · <Kbd>Enter</Kbd> open
      </p>

      <InventoryActionBar
        {...barProps}
        selecting={selecting}
        selectedCount={selectedIds.length}
        canStockInSelected={canStockInSheet}
        onStockInSelected={handleStockInSelected}
        canSendSelected={canSendSelected}
        onSendSelected={handleSendSelected}
        onMoveSelected={canMove ? handleMoveSelected : undefined}
        onSetLevelSelected={levelBranch ? () => setSettingLevel(true) : undefined}
        onShareSelected={canSharePicked ? () => setSharingTicked(true) : undefined}
        onGroupSelected={canGroupTicked ? () => setGroupingTicked(true) : undefined}
        onDoneSelecting={clearTicks}
        showingSelected={showingTicked}
        onToggleShowSelected={() => setShowingTicked((on) => !on)}
      />

      {stockActions.sheet}
      {moveSheet.sheet}
      {givenOpen && <ReceivedSheet onClose={() => setGivenOpen(false)} />}
      {turningOnShare && (
        <TurnOnShareSheet
          onClose={() => setTurningOnShare(false)}
          onTurnedOn={() => {
            setTurningOnShare(false)
            void share.refetch()
            // Straight on to sharing, for someone who may share.
            if (permissions.includes(PERMISSIONS.SHARE_PRODUCTS)) setSharedLinksOpen(true)
          }}
        />
      )}
      {sharedLinksOpen && (
        <SharedLinksSheet
          companyName={client?.name ?? ''}
          branchId={branch && !branch.isAll && branch.working ? branch.working.id : null}
          multi={branch?.isMultiBranch ?? false}
          sells={recordsSales}
          canChangeSettings={permissions.includes(PERMISSIONS.MANAGE_COMPANY_PROFILE)}
          canPrice={canChangePrices}
          openLinkId={openLinkId}
          onClose={() => {
            setSharedLinksOpen(false)
            setOpenLinkId(null)
          }}
        />
      )}
      {groupingTicked && canGroupTicked && (
        <PutInGroupSheet
          productIds={selectedIds}
          onClose={() => setGroupingTicked(false)}
          onDone={() => {
            setGroupingTicked(false)
            clearTicks()
            if (onDevice) void syncCatalog()
            else void refetch()
          }}
        />
      )}
      {sharingTicked && branch?.working && (
        <ShareTickedSheet
          productIds={selectedIds}
          branchId={branch.working.id}
          companyName={client?.name ?? ''}
          sells={recordsSales}
          canPrice={canChangePrices}
          onClose={() => setSharingTicked(false)}
        />
      )}

      {settingLevel && levelBranch && (
        <BranchLevelDialog
          branch={levelBranch}
          productIds={selectedIds}
          onClose={() => setSettingLevel(false)}
          onDone={() => {
            setSettingLevel(false)
            clearTicks()
          }}
        />
      )}

      <ManageCategoriesModal
        open={manageCategoriesOpen && canManageProducts}
        onClose={closeManageCategories}
        categories={categoryList.categories}
        loading={categoryList.loading}
        loadError={categoryList.error}
        onRetry={categoryList.reload}
        onSaved={handleCategorySaved}
        onDeleted={handleCategoryDeleted}
      />

      <NewProductSearchModal open={addProductOpen && canManageProducts} onClose={() => setAddProductOpen(false)} />
    </div>
  )
}

/** "3 products selected · Stock in selected · Clear" above the desktop table. */
function SelectionBar({
  count,
  onStockIn,
  onSend,
  onMove,
  moveLabel,
  onSetLevel,
  onShare,
  onGroup,
  onClear,
  showingTicked = false,
  onToggleShowTicked,
}: {
  count: number
  /** Show only the ticked products (GADGET_SELLERS_PLAN.md §9.7). */
  showingTicked?: boolean
  onToggleShowTicked?: () => void
  onStockIn?: () => void
  /** Send the selected products to another branch (MULTI_BRANCH_UX_PLAN.md §5.4). */
  onSend?: () => void
  /** Move them between this branch's areas (STOCK_AREAS_PART_2.md). */
  onMove?: () => void
  /** Ask or Move, as the one button reads for this person (Part 5). */
  moveLabel?: { intent: 'move' | 'ask' }
  /** One low-stock level for them at this branch (Phase 4). */
  onSetLevel?: () => void
  /** Share them with a customer (GADGET_SELLERS_PLAN.md §9.2). */
  onShare?: () => void
  /** Put them in a group (§9.10): while Groups is on, for whoever manages products. */
  onGroup?: () => void
  onClear: () => void
}) {
  return (
    <div className="hidden items-center justify-between gap-3 rounded-lg border border-primary-200 bg-primary-50 px-4 py-2.5 md:flex">
      <div className="flex items-center gap-3">
        <p className="text-sm font-medium text-primary-900">
          {count} product{count === 1 ? '' : 's'} selected
        </p>
        {onToggleShowTicked && (
          <button type="button" onClick={onToggleShowTicked} aria-pressed={showingTicked} className="text-sm font-medium text-primary-700 hover:underline">
            {showingTicked ? 'Show all products' : 'Show only these'}
          </button>
        )}
      </div>
      <div className="flex items-center gap-2">
        {onStockIn && (
          <Button variant="secondary" onClick={onStockIn}>
            <PackagePlus className="h-4 w-4" aria-hidden="true" />
            Stock in selected
          </Button>
        )}
        {onSend && (
          <Button variant="secondary" onClick={onSend}>
            <Truck className="h-4 w-4" aria-hidden="true" />
            Send to another branch
          </Button>
        )}
        {onMove && (
          <Button variant="secondary" onClick={onMove}>
            {moveLabel?.intent === 'ask' ? (
              <MessageSquarePlus className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ArrowLeftRight className="h-4 w-4" aria-hidden="true" />
            )}
            {moveLabel?.intent === 'ask' ? 'Ask for these' : 'Move to an area'}
          </Button>
        )}
        {onSetLevel && (
          <Button variant="secondary" onClick={onSetLevel}>
            Set low-stock level
          </Button>
        )}
        {onGroup && (
          <Button variant="secondary" onClick={onGroup}>
            <Layers className="h-4 w-4" aria-hidden="true" />
            Put in a group
          </Button>
        )}
        {onShare && (
          <Button variant="secondary" onClick={onShare}>
            <Share2 className="h-4 w-4" aria-hidden="true" />
            Share
          </Button>
        )}
        <button
          type="button"
          onClick={onClear}
          className="inline-flex items-center gap-1 rounded-md px-2 py-1.5 text-sm font-medium text-primary-800 hover:bg-primary-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
          Clear
        </button>
      </div>
    </div>
  )
}

interface OnDeviceListProps {
  list: CatalogList
  sort: ProductSort
  onSortChange: (field: ProductSortField) => void
  isDefaultView: boolean
  statusFilter: ProductStatusFilter
  categoryFilter: string
  committedSearch: string
  canManageProducts: boolean
  onBulkUpload: () => void
  onShowAll: () => void
  /** In an area view: "the Kitchen" / "your areas" (Part 3.6); null otherwise. */
  whereShown: string | null
  showOthers: boolean
  onShowOthers: (show: boolean) => void
  selection?: ProductTableSelection
  selectionBar: ReactNode
  onRenderedChange: (products: Product[]) => void
  quickActions?: ProductQuickActions
  cardSelection?: CardSelection
  byBranch: boolean
}

/**
 * The list when it is read from the on-device catalogue: the same empty states as the server
 * list, decided from the catalogue's own counts instead of an extra request.
 */
function OnDeviceList({
  list,
  sort,
  onSortChange,
  isDefaultView,
  statusFilter,
  categoryFilter,
  committedSearch,
  canManageProducts,
  onBulkUpload,
  onShowAll,
  whereShown,
  showOthers,
  onShowOthers,
  selection,
  selectionBar,
  onRenderedChange,
  quickActions,
  cardSelection,
  byBranch,
}: OnDeviceListProps) {
  // A branch with no products yet (V92): say so, with the way to add some (owner, 2026-11-17).
  const branch = useOptionalWorkingBranch()
  const { user } = useAuth()
  const [addingProducts, setAddingProducts] = useState(false)
  if (!list.ready) return <ProductListSkeleton />
  if (list.catalogSize === 0) {
    return <EmptyProductsState canManageProducts={canManageProducts} onBulkUpload={onBulkUpload} />
  }
  // The area holds none of the catalogue yet: say so, with the rest one tap away.
  if (list.total === 0 && whereShown && list.elsewhere > 0 && !committedSearch) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-lg border border-neutral-200 bg-white px-4 py-10 text-center text-sm text-neutral-600">
        <p>Nothing in {whereShown} yet. Move stock here, or stock it in.</p>
        <Button variant="secondary" onClick={() => onShowOthers(true)}>
          Show the other {list.elsewhere} {list.elsewhere === 1 ? 'product' : 'products'}
        </Button>
      </div>
    )
  }
  const here = branch?.isMultiBranch && !branch.isAll ? branch.working : null
  if (list.total === 0 && here && isDefaultView && !committedSearch && statusFilter === 'active' && list.activeCount > 0) {
    const mayAdd =
      user?.type === 'tenant' &&
      (user.permissions.includes(PERMISSIONS.MANAGE_PRODUCTS) || user.permissions.includes(PERMISSIONS.MANAGE_BRANCHES))
    return (
      <div className="flex flex-col items-center gap-3 rounded-lg border border-neutral-200 bg-white px-4 py-10 text-center text-sm text-neutral-600">
        <p className="font-medium text-neutral-900">No products at {here.name} yet.</p>
        <p>Add the products {here.name} will have. They show here at 0 until stock arrives.</p>
        {mayAdd && (
          <Button variant="action" onClick={() => setAddingProducts(true)}>
            Add products
          </Button>
        )}
        {addingProducts && (
          <AddBranchProductsSheet branchId={here.id} branchName={here.name} onClose={() => setAddingProducts(false)} />
        )}
      </div>
    )
  }
  if (list.total === 0) {
    const onlyInactiveExist = isDefaultView && statusFilter === 'active' && list.activeCount === 0
    return (
      <div className="flex flex-col items-center gap-3 rounded-lg border border-neutral-200 bg-white px-4 py-10 text-center text-sm text-neutral-500">
        <p>
          {onlyInactiveExist
            ? 'No active products. Every product in this catalog is deactivated.'
            : categoryFilter && !committedSearch && statusFilter === 'all'
              ? 'No products in this category yet. Choose a category on a product to add it here.'
              : 'No products match your search.'}
        </p>
        {onlyInactiveExist && (
          <Button variant="secondary" onClick={onShowAll}>
            Show all products
          </Button>
        )}
        {!onlyInactiveExist && <LookEverywhere query={committedSearch} />}
      </div>
    )
  }
  return (
    <div className="flex flex-col gap-4">
      {selectionBar}
      <CatalogProductList
        list={list}
        sort={sort}
        onSortChange={onSortChange}
        selection={selection}
        onRenderedChange={onRenderedChange}
        quickActions={quickActions}
        cardSelection={cardSelection}
        byBranch={byBranch}
      />
      {/* An area view lists the area's products; the others are counted here, one tap away (Part 3.6). */}
      {whereShown && !committedSearch && (list.elsewhere > 0 || showOthers) && (
        <p className="text-sm text-neutral-600" data-elsewhere>
          {showOthers ? (
            <>Also showing products that aren't in {whereShown}. </>
          ) : (
            <>
              {list.elsewhere} other {list.elsewhere === 1 ? "product isn't" : "products aren't"} in {whereShown}.{' '}
            </>
          )}
          <button
            type="button"
            onClick={() => onShowOthers(!showOthers)}
            className="-my-3 inline-flex min-h-11 items-center font-medium text-primary-700 hover:underline"
          >
            {showOthers ? 'Hide them' : 'Show them'}
          </button>
        </p>
      )}
    </div>
  )
}

function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="rounded-sm border border-neutral-200 bg-white px-1 font-sans text-[11px] text-neutral-600">{children}</kbd>
}

interface Ticks {
  ids: string[]
  names: Record<string, string>
}

function readTicks(key: string): Ticks {
  try {
    const raw = window.sessionStorage.getItem(key)
    if (!raw) return { ids: [], names: {} }
    const parsed = JSON.parse(raw) as Partial<Ticks>
    return { ids: Array.isArray(parsed.ids) ? parsed.ids : [], names: parsed.names ?? {} }
  } catch {
    return { ids: [], names: {} }
  }
}

function writeTicks(key: string, ids: string[], names: Record<string, string>) {
  try {
    if (ids.length === 0) window.sessionStorage.removeItem(key)
    else {
      const kept: Record<string, string> = {}
      for (const id of ids) if (names[id]) kept[id] = names[id]
      window.sessionStorage.setItem(key, JSON.stringify({ ids, names: kept }))
    }
  } catch {
    // Private mode or full storage: ticks still work, they just don't outlive the page.
  }
}

/** "Show only these": the ticked products by name, each with Untick, wherever the list or search has got to. */
function TickedList({ ids, names, onUntick, onShowAll }: { ids: string[]; names: Record<string, string>; onUntick: (id: string) => void; onShowAll: () => void }) {
  return (
    <section aria-label="Ticked products" className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold text-neutral-900">
          {ids.length} ticked
        </h2>
        <button type="button" onClick={onShowAll} className="text-sm font-medium text-primary-700 hover:underline">
          Show all products
        </button>
      </div>
      <ul className="divide-y divide-neutral-100 overflow-hidden rounded-lg border border-neutral-200 bg-white">
        {ids.map((id) => (
          <li key={id} className="flex items-center justify-between gap-3 px-4 py-3">
            <Link to={`/app/products/${id}`} className="min-w-0 truncate text-sm font-medium text-neutral-900 hover:underline">
              {names[id] ?? 'A ticked product'}
            </Link>
            <button type="button" onClick={() => onUntick(id)} className="shrink-0 text-sm font-medium text-primary-700 hover:underline">
              Untick
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
