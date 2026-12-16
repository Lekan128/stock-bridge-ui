import { forwardRef, useEffect, useId, useRef, useState } from 'react'
import { ArrowLeftRight, Banknote, ClipboardCheck, Download, ListChecks, MessageSquarePlus, Plus, Search, Settings, Share2, ShoppingBag, SlidersHorizontal, Tags, Truck, Undo2, Upload, Zap } from 'lucide-react'
import { Button } from '@/components/Button'
import { useMediaQuery } from '@/hooks/useMediaQuery'
import { OverflowMenu, type OverflowMenuItem } from '@/components/OverflowMenu'
import type { CompanyCategory } from '@/features/products/categories/types'
import type { ProductStatusFilter, StockStatusFilter } from '@/features/products/types'
import type { PriceFilter } from '@/features/catalog/types'
import { useClickOutside } from '@/hooks/useClickOutside'

export type StockLevelFilter = 'all' | StockStatusFilter

export interface InventoryBarProps {
  search: string
  onSearchChange: (value: string) => void
  statusFilter: ProductStatusFilter
  onStatusFilterChange: (value: ProductStatusFilter) => void
  stockLevelFilter: StockLevelFilter
  onStockLevelFilterChange: (value: StockLevelFilter) => void
  /** Per-chip counts, when the device catalogue can answer them instantly. */
  stockLevelCounts?: Record<StockLevelFilter, number>
  /** The "Made here" tab (V90): no stock levels to filter by. */
  hideStockLevels?: boolean
  categories: CompanyCategory[]
  categoryFilter: string
  onCategoryFilterChange: (categoryId: string) => void
  /** Back to the default view (active products, every category) in one step. */
  onClearFilters: () => void
  /**
   * The selling-price census (`SELLING_PRICE_PLAN.md` §6.5) - present only where products have a
   * selling price at all. Neutral words on purpose: a restaurant's gas will never have a price, and
   * "No price yet" would nag it forever.
   */
  priceFilter?: PriceFilter
  onPriceFilterChange?: (value: PriceFilter) => void
  priceCounts?: { has: number; none: number }
  canManageProducts: boolean
  canRecordDelivery: boolean
  /** Quick mode (C4): receive, issue or count one item after another. */
  onQuickMode?: () => void
  onAddProduct: () => void
  onBulkUpload: () => void
  onRecordDelivery: () => void
  /** Move stock between the branch's areas - present at a branch with areas, for whoever may stock out. */
  onMoveStock?: () => void
  /**
   * The other way to get stock from one area to another (Part 5): Ask for someone whose button is Move, Move for
   * someone whose button is Ask - in "⋯", so the bar keeps one button for it.
   */
  onOtherMove?: { label: string; onSelect: () => void }
  /** "Give back or report" what arrived (Part 6): for someone who works in an area of this branch. */
  onGiveBack?: () => void
  /** Count stock (owner, 2026-11-10): the closing count of the area, or of a branch with one, as a list. */
  onCountStock?: () => void
  /** The price sheet (V107, BRANCH_PRICES_PLAN.md §10): for people who change selling prices, where products have them. */
  onPriceSheet?: () => void
  /** Shared links (GADGET_SELLERS_PLAN.md §9.5): with Share products on, for whoever may share. */
  onSharedLinks?: () => void
  /** Share products is off: the line stays, marked Off, for whoever can switch it on (owner, 2026-12-16, §9.11). */
  onShareOff?: () => void
  /** "Select products" (§9.9): a phone's visible way into ticking, besides press and hold; first in its ⋯. */
  onSelectProducts?: () => void
  /** How the Move button reads for this person (Part 5): "Ask for stock" for a cook, "Move stock" otherwise. */
  moveLabel?: { label: string; short: string }
  /**
   * Record a sale (§6.1) - present when the company records sales and this person may. It is then
   * the screen's action, the thing done all day; Record a delivery steps back to secondary.
   */
  onRecordSale?: () => void
  onExport: () => void
  onSkuSettings: () => void
  onManageCategories: () => void
}

// The census, not just the alarm (UX_PATTERNS.md Pattern B): every chip carries its count.
const STOCK_CHIPS: { value: StockLevelFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'OK', label: 'Well stocked' },
  { value: 'LOW', label: 'Low' },
  { value: 'OUT', label: 'Out' },
]

const PRICE_OPTIONS: { value: PriceFilter; label: string }[] = [
  { value: 'all', label: 'Any' },
  { value: 'has', label: 'Has a price' },
  { value: 'none', label: 'No selling price' },
]

const STATUS_OPTIONS: { value: ProductStatusFilter; label: string }[] = [
  { value: 'active', label: 'Active' },
  { value: 'inactive', label: 'Inactive' },
  { value: 'all', label: 'All' },
]

/**
 * The Inventory page's "⋯": everything done a handful of times a year (C1) - and, on a phone, whichever of Move and
 * Ask the bar at the bottom has no room for (on a laptop both are buttons).
 */
function inventoryMenuItems(props: InventoryBarProps, compact: boolean): OverflowMenuItem[] {
  const icon = 'h-4 w-4 text-neutral-500'
  return [
    ...(props.onSelectProducts && compact
      ? [{ label: 'Select products', icon: <ListChecks className={icon} aria-hidden="true" />, onSelect: props.onSelectProducts }]
      : []),
    ...(props.onQuickMode
      ? [{ label: 'Quick mode', icon: <Zap className={icon} aria-hidden="true" />, onSelect: props.onQuickMode }]
      : []),
    ...(props.onOtherMove && compact
      ? [
          {
            label: props.onOtherMove.label,
            // Ask has its own sign (owner, 2026-11-01): a speech bubble with a + (telling the Store you need more), not Move's arrows.
            icon: props.onOtherMove.label.startsWith('Ask') ? (
              <MessageSquarePlus className={icon} aria-hidden="true" />
            ) : (
              <ArrowLeftRight className={icon} aria-hidden="true" />
            ),
            onSelect: props.onOtherMove.onSelect,
          },
        ]
      : []),
    ...(props.onCountStock
      ? [{ label: 'Count stock', icon: <ClipboardCheck className={icon} aria-hidden="true" />, onSelect: props.onCountStock }]
      : []),
    ...(props.onPriceSheet
      ? [{ label: 'Price sheet', icon: <Banknote className={icon} aria-hidden="true" />, onSelect: props.onPriceSheet }]
      : []),
    ...(props.onSharedLinks
      ? [{ label: 'Shared links', icon: <Share2 className={icon} aria-hidden="true" />, onSelect: props.onSharedLinks }]
      : []),
    ...(props.onShareOff
      ? [{ label: 'Share products', tag: 'Off', icon: <Share2 className={icon} aria-hidden="true" />, onSelect: props.onShareOff }]
      : []),
    ...(props.onGiveBack
      ? [{ label: 'Give back or report', icon: <Undo2 className={icon} aria-hidden="true" />, onSelect: props.onGiveBack }]
      : []),
    ...(props.canManageProducts
      ? [
          { label: 'Bulk upload', icon: <Upload className={icon} aria-hidden="true" />, onSelect: props.onBulkUpload },
          { label: 'Categories', icon: <Tags className={icon} aria-hidden="true" />, onSelect: props.onManageCategories },
          { label: 'Automatic SKUs', icon: <Settings className={icon} aria-hidden="true" />, onSelect: props.onSkuSettings },
        ]
      : []),
    { label: 'Download my products', icon: <Download className={icon} aria-hidden="true" />, onSelect: props.onExport },
  ]
}

/**
 * The Inventory list's one compact bar (C1, finding U1 — it replaces three stacked rows of search,
 * two segmented controls and an action row). Search, the stock chips with their counts, one
 * "Filters" popover for the rarely-changed status and category, and on the right the screen's
 * action — Record a delivery, the thing done every morning — then Add product and "⋯".
 *
 * On a phone the actions move to the bottom bar (`InventoryActionBar`), and the chips scroll
 * sideways on one line instead of wrapping onto three.
 */
export const InventoryBar = forwardRef<HTMLInputElement, InventoryBarProps>(function InventoryBar(props, searchRef) {
  const { search, onSearchChange, stockLevelFilter, onStockLevelFilterChange, stockLevelCounts } = props
  // A phone's row also holds Filters and Quick mode: the short word, whole, rather than "Search nam…".
  const wide = useMediaQuery('(min-width: 768px)')
  return (
    // One row on a laptop — search, Filters, the chips, then the actions pushed right; on a phone,
    // search and Filters, with the chips on their own scrolling line beneath.
    // The actions sit in the page's title row on a laptop (owner, 2026-11-01), so this row is all finding: the
    // search keeps its room at any width.
    <div className="flex flex-col gap-2 md:flex-row md:items-center">
      {/* Relative: on a phone the Filters panel spans this row, under it. */}
      {/* The search takes the room that's left, so this row ends where the title row does (owner, 2026-11-01). */}
      <div className="relative flex min-w-0 items-center gap-2 md:min-w-[16rem] md:flex-1">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-neutral-500" aria-hidden="true" />
          <label htmlFor="product-search" className="sr-only">
            Search products
          </label>
          <input
            ref={searchRef}
            id="product-search"
            type="search"
            value={search}
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder={wide ? 'Search name or SKU' : 'Search'}
            aria-keyshortcuts="/"
            className="w-full rounded-md border border-neutral-200 bg-white py-2 pr-9 pl-9 text-sm text-neutral-900 placeholder:text-neutral-500 focus:border-primary-500 focus:ring-2 focus:ring-primary-100 focus:outline-none"
          />
          <kbd
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 right-2.5 hidden -translate-y-1/2 rounded-sm border border-neutral-200 px-1.5 text-[11px] text-neutral-500 md:block"
          >
            /
          </kbd>
        </div>
        <FiltersPopover {...props} />
        {/* On a phone, quick mode is one tap from the list (C4), and says so in words - it's how people learn
            there's a quick way (owner, 2026-11-01). On a laptop it's in "⋯". */}
        {props.onQuickMode && (
          <button
            type="button"
            onClick={props.onQuickMode}
            className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-md border border-neutral-200 bg-white px-3 text-sm font-medium whitespace-nowrap text-neutral-700 md:hidden"
          >
            <Zap className="h-4 w-4" aria-hidden="true" />
            Quick mode
          </button>
        )}
      </div>

      {/* One line on a phone, scrolling sideways rather than wrapping. Not on the "Made here" tab (V90). */}
      <div hidden={props.hideStockLevels} className="-mx-1 overflow-x-auto px-1 md:mx-0 md:shrink-0 md:px-0">
        <div role="group" aria-label="Stock level" className="flex w-max items-center gap-1 rounded-md border border-neutral-200 bg-neutral-50 p-0.5">
          {STOCK_CHIPS.map((chip) => (
            <button
              key={chip.value}
              type="button"
              aria-pressed={stockLevelFilter === chip.value}
              onClick={() => onStockLevelFilterChange(chip.value)}
              className={`rounded-sm px-3 py-1.5 text-sm font-medium whitespace-nowrap transition-colors ${
                stockLevelFilter === chip.value ? 'bg-white text-neutral-900 shadow-sm' : 'text-neutral-500 hover:text-neutral-800'
              }`}
            >
              {chip.label}
              {stockLevelCounts && (
                <span className="ml-1.5 tabular-nums text-neutral-500">{stockLevelCounts[chip.value].toLocaleString()}</span>
              )}
            </button>
          ))}
        </div>
      </div>

    </div>
  )
})

/**
 * Record a delivery is the screen's action when the person may record one; Add product is then
 * secondary. For someone who manages products but doesn't receive stock, Add product is the action.
 */
export function InventoryActions(props: InventoryBarProps & { compact?: boolean }) {
  const { canRecordDelivery, canManageProducts, onRecordDelivery, onRecordSale, onMoveStock, onAddProduct, compact = false } = props
  const moveWords = props.moveLabel ?? { label: 'Move stock', short: 'Move' }
  const selling = onRecordSale != null
  // One action-coloured button: Record a sale, else Record a delivery, else Add product.
  const productIsAction = !selling && !canRecordDelivery
  const iconOnly = (others: boolean) => compact && others
  return (
    <>
      {selling && (
        <Button variant="action" onClick={onRecordSale} className={compact ? 'flex-1' : 'whitespace-nowrap'}>
          <ShoppingBag className="h-4 w-4" aria-hidden="true" />
          Record a sale
        </Button>
      )}
      {canRecordDelivery && (
        <Button
          variant={selling ? 'secondary' : 'action'}
          onClick={onRecordDelivery}
          title="Record a delivery"
          aria-label={iconOnly(selling) || (compact && onMoveStock) ? 'Record a delivery' : undefined}
          className={compact ? (selling ? '' : 'flex-1 whitespace-nowrap') : 'whitespace-nowrap'}
        >
          <Truck className="h-4 w-4" aria-hidden="true" />
          {/* On a phone beside Move, the short word keeps the bar on one line. */}
          {iconOnly(selling) ? null : selling && !compact ? (
            <span className="hidden xl:inline">Record a delivery</span>
          ) : compact && onMoveStock ? (
            'Delivery'
          ) : (
            'Record a delivery'
          )}
        </Button>
      )}
      {/* Move stock, beside Record a delivery: at a branch with areas it is done every day. */}
      {onMoveStock && (
        <Button
          variant={!selling && !canRecordDelivery && !canManageProducts ? 'action' : 'secondary'}
          onClick={onMoveStock}
          title={moveWords.label}
          aria-label={iconOnly(selling) ? moveWords.label : undefined}
          className={compact ? '' : 'whitespace-nowrap'}
        >
          {moveWords.label.startsWith('Ask') ? (
            <MessageSquarePlus className="h-4 w-4" aria-hidden="true" />
          ) : (
            <ArrowLeftRight className="h-4 w-4" aria-hidden="true" />
          )}
          {iconOnly(selling) ? null : compact ? moveWords.short : <MoveWords words={moveWords} />}
        </Button>
      )}
      {/* On a laptop the other one is a button too (owner, 2026-11-01: room enough, so not hidden in "⋯"). */}
      {!compact && props.onOtherMove && (
        <Button variant="secondary" onClick={props.onOtherMove.onSelect} title={props.onOtherMove.label} className="whitespace-nowrap">
          {props.onOtherMove.label.startsWith('Ask') ? (
            <MessageSquarePlus className="h-4 w-4" aria-hidden="true" />
          ) : (
            <ArrowLeftRight className="h-4 w-4" aria-hidden="true" />
          )}
          <MoveWords words={{ label: props.onOtherMove.label, short: props.onOtherMove.label.startsWith('Ask') ? 'Ask' : 'Move' }} />
        </Button>
      )}
      {canManageProducts && (
        <Button
          variant={productIsAction ? 'action' : 'secondary'}
          onClick={onAddProduct}
          title="Add product"
          className={compact ? (productIsAction ? 'flex-1' : '') : 'whitespace-nowrap'}
          aria-label={compact && productIsAction ? undefined : 'Add product'}
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          {iconOnly(!productIsAction) ? null : compact ? 'Add product' : <span className="hidden 2xl:inline">Add product</span>}
        </Button>
      )}
      {/* On a phone these sit in the bar along the bottom, so the menu opens upwards to stay on screen. */}
      <OverflowMenu label="More inventory actions" items={inventoryMenuItems(props, compact)} side={compact ? 'above' : 'below'} />
    </>
  )
}

/** Status and category — changed rarely, so behind one button rather than always on screen. */
function FiltersPopover({
  statusFilter,
  onStatusFilterChange,
  categories,
  categoryFilter,
  onCategoryFilterChange,
  onClearFilters,
  priceFilter,
  onPriceFilterChange,
  priceCounts,
}: InventoryBarProps) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const panelId = useId()
  useClickOutside(ref, () => setOpen(false))
  // Escape closes it from anywhere — after "Clear filters" the button that had focus is gone.
  useEffect(() => {
    if (!open) return
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape') return
      setOpen(false)
      buttonRef.current?.focus()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [open])
  // Active is the default view, so only a departure from it counts as a filter.
  const applied = (statusFilter !== 'active' ? 1 : 0) + (categoryFilter ? 1 : 0) + (priceFilter && priceFilter !== 'all' ? 1 : 0)
  const categoryName = categories.find((category) => category.id === categoryFilter)?.name

  return (
    <div className="md:relative" ref={ref}>
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => setOpen((value) => !value)}
        className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-2 text-sm font-medium whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-400 ${
          applied > 0 ? 'border-primary-200 bg-primary-50 text-primary-800' : 'border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50'
        }`}
      >
        <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
        {/* The word on a laptop; on a phone the icon, so Quick mode beside it keeps its words. */}
        <span className="sr-only md:not-sr-only">Filters</span>
        {applied > 0 && <span className="tabular-nums">· {applied}</span>}
      </button>
      {open && (
        <div
          id={panelId}
          role="dialog"
          aria-label="Filters"
          // On a phone, the width of the search row under it - always on screen; on a laptop, under the button.
          className="absolute inset-x-0 top-full z-30 mt-2 flex flex-col gap-4 rounded-md border border-neutral-200 bg-white p-4 shadow-paper md:inset-x-auto md:left-0 md:w-72"
        >
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 text-xs font-semibold tracking-wider text-neutral-500 uppercase">Show</legend>
            <div className="flex items-center gap-1 rounded-md border border-neutral-200 bg-neutral-50 p-0.5">
              {STATUS_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={statusFilter === option.value}
                  onClick={() => onStatusFilterChange(option.value)}
                  className={`flex-1 rounded-sm px-3 py-1.5 text-sm font-medium ${
                    statusFilter === option.value ? 'bg-white text-neutral-900 shadow-sm' : 'text-neutral-500 hover:text-neutral-800'
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </fieldset>
          {priceFilter && onPriceFilterChange && (
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-1 text-xs font-semibold tracking-wider text-neutral-500 uppercase">Selling price</legend>
              <div className="flex flex-col gap-0.5">
                {PRICE_OPTIONS.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={priceFilter === option.value}
                    onClick={() => onPriceFilterChange(option.value)}
                    className={`flex items-center justify-between rounded-sm px-3 py-1.5 text-left text-sm font-medium ${
                      priceFilter === option.value ? 'bg-neutral-100 text-neutral-900' : 'text-neutral-600 hover:bg-neutral-50'
                    }`}
                  >
                    {option.label}
                    {priceCounts && option.value !== 'all' && (
                      <span className="tabular-nums text-neutral-500">{priceCounts[option.value].toLocaleString()}</span>
                    )}
                  </button>
                ))}
              </div>
            </fieldset>
          )}
          {categories.length > 0 && (
            <div className="flex flex-col gap-1.5">
              <label htmlFor="product-category-filter" className="text-xs font-semibold tracking-wider text-neutral-500 uppercase">
                Category
              </label>
              <select
                id="product-category-filter"
                value={categoryFilter}
                onChange={(event) => onCategoryFilterChange(event.target.value)}
                className="w-full rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm text-neutral-900 focus:border-primary-500 focus:ring-2 focus:ring-primary-100 focus:outline-none"
              >
                <option value="">All categories</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
            </div>
          )}
          {applied > 0 && (
            <Button
              variant="quiet"
              className="self-start px-2 py-1"
              onClick={() => {
                onClearFilters()
                buttonRef.current?.focus()
              }}
            >
              Clear filters{categoryName ? ` (${categoryName})` : ''}
            </Button>
          )}
        </div>
      )}
    </div>
  )
}

/** "Move stock" / "Ask for stock" where there's room, "Move" / "Ask" on a narrower laptop, so the title row fits. */
function MoveWords({ words }: { words: { label: string; short: string } }) {
  return (
    <>
      <span className="xl:hidden">{words.short}</span>
      <span className="hidden xl:inline">{words.label}</span>
    </>
  )
}
