import { useRecordsHere } from '@/features/branches/useRecordsHere'
import { useEffect, useState, type ReactNode } from 'react'
import { useWorkingBranch } from '@/features/branches/useWorkingBranch'
import { productBranchesText } from '@/features/products/components/ProductBranchesField'
import { madeWithApi, type MadeWith } from '@/features/products/madeWith'
import { useApiQuery } from '@/data/useApiQuery'
import { carryBranchStock, scopeProduct, scopeToAreas } from '@/features/branches/scopeProduct'
import { useWorkArea } from '@/features/branches/workArea'
import { OtherBranchesList } from '@/features/branches/OtherBranchesList'
import { AreaBreakdown } from '@/features/branches/AreaBreakdown'
import { hasAreas } from '@/features/branches/areas'
import { Archive, ArchiveRestore, ArrowLeft, ArrowLeftRight, CopyPlus, FileText, MessageSquarePlus, Minus, Pencil, Plus, ShoppingBag, Truck } from 'lucide-react'
import { formatNumber, pluraliseUnitNoun } from '@/features/products/unitCopy'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useAuth } from '@/auth/useAuth'
import { PERMISSIONS } from '@/auth/permissions'
import { Button } from '@/components/Button'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { SavedDataNote } from '@/components/SavedDataNote'
import { useOutboxState } from '@/features/outbox/useOutbox'
import { useToast } from '@/components/useToast'
import { productsApi } from '@/features/products/api/productsApi'
import { ProductActionBar } from '@/features/products/components/ProductActionBar'
import { ProductDetailSkeleton } from '@/features/products/components/ProductDetailSkeleton'
import { ProductImage } from '@/features/products/components/ProductImage'
import { StatusBadge } from '@/features/products/components/StatusBadge'
import { StockBreakdownPanel } from '@/features/products/components/StockBreakdownPanel'
import { StockHistoryTable } from '@/features/products/components/StockHistoryTable'
import { useLowStockAlerts } from '@/features/products/hooks/useLowStockAlerts'
import { useUnitOfMeasureOptions } from '@/features/products/hooks/useUnitOfMeasureOptions'
import { useProduct } from '@/features/products/hooks/useProduct'
import { useProductIncoming } from '@/features/products/hooks/useProductIncoming'
import { useStockActions } from '@/features/products/hooks/useStockActions'
import { useMoveSheet } from '@/features/moves/useMoveSheet'
import { useMoveIntent } from '@/features/moves/moveIntent'
import { useStockHistory } from '@/features/products/hooks/useStockHistory'
import {
  UNIT_COPY,
  formatPackCostEcho,
  formatPricePer,
  packPhrase,
  stockUnitSymbol,
} from '@/features/products/unitCopy'
import type { Product, StockMovement } from '@/features/products/types'
import { buildPackOption, productsOwnUnits, unitOptionsForProduct } from '@/features/products/unitSet'
import { VendorsTab } from '@/features/products/vendors/components/VendorsTab'
import { isAppError } from '@/types/api'
import { PriceHistory } from '@/features/selling/components/PriceHistory'
import { SoldThisMonth } from '@/features/selling/sales/SoldThisMonth'
import { formatMoney } from '@/features/selling/money'
import { perStockUnitEcho, sellInPricesText, sellingPriceText } from '@/features/selling/priceText'
import { useBranchPrices, type PriceFields } from '@/features/selling/branchPrices'
import { PricesByBranch } from '@/features/selling/PricesByBranch'
import { useSellingPolicy } from '@/features/selling/useSellingPolicy'
import { OverflowMenu, type OverflowMenuItem } from '@/components/OverflowMenu'
import { NeedsALookList, useNeedsALook } from '@/features/products/NeedsALook'
import { useOnlineStatus } from '@/hooks/useOnlineStatus'


type ProductDetailTab = 'overview' | 'vendors'

const DETAIL_TABS: { value: ProductDetailTab; label: string }[] = [
  { value: 'overview', label: 'Details and history' },
  { value: 'vendors', label: UNIT_COPY.SUPPLIERS },
]

function parseDetailTab(value: string | null): ProductDetailTab {
  return value === 'vendors' ? 'vendors' : 'overview'
}

export function ProductDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const location = useLocation()
  const { user } = useAuth()
  const { showToast } = useToast()
  const [searchParams, setSearchParams] = useSearchParams()
  const tab = parseDetailTab(searchParams.get('tab'))
  const { product: wholeProduct, setProduct, loading, error, showingSaved, updatedAt, refetch: refetchProduct } = useProduct(id)
  // A made-here item's "Made with" (V95, Step 5).
  const madeWith = useApiQuery<MadeWith>({
    queryKey: ['made-with', id],
    queryFn: () => madeWithApi.get(id!),
    fallbackError: "Couldn't load what it's made with.",
    enabled: !!id && wholeProduct?.madeHere === true,
  })
  // At a branch, the page reads that branch's figure (MULTI_BRANCH_UX_PLAN.md §5.9); the whole product,
  // with every branch's figure, stays for the "At other branches" list.
  const { working, isMultiBranch, recordable, nameOf } = useWorkingBranch()
  // As the branch holds it, then as the areas chosen in the top bar hold it (Part 3.6).
  const work = useWorkArea(working)
  const viewAreas = work.viewAreaIds
  const where = work.area ? `in the ${work.area.name}` : viewAreas ? 'in your areas' : null
  const product = wholeProduct ? scopeToAreas(scopeProduct(wholeProduct, working), viewAreas) : wholeProduct
  const { options: unitOfMeasureOptions } = useUnitOfMeasureOptions()
  const { refetch: refetchLowStockAlerts } = useLowStockAlerts()
  // A single-element array so the hook's "does the API send incomingQuantity?" check works the
  // same way here as it does on the list.
  const { incomingFor } = useProductIncoming(product ? [product] : undefined)
  const [historyPage, setHistoryPage] = useState(0)
  const { data: history, loading: historyLoading, error: historyError, refetch: refetchHistory } = useStockHistory(
    id,
    historyPage,
    { branchId: isMultiBranch ? working?.id : undefined },
  )
  // Stock in / out / count, and the toast with Undo after — shared with the Inventory list (C1).
  const moveSheet = useMoveSheet()
  // A cook asks for more; everyone else moves it (Part 5).
  const moveIntent = useMoveIntent()
  const stockActions = useStockActions({
    current: product,
    onChanged: (changed) => {
      // The write's answer carries the company figure only: keep the branch list, moved by the same
      // amount at the branch written to, and read the product again for the truth.
      setProduct((previous) => carryBranchStock(previous, changed, working?.id ?? null))
      // Areas (V60): which area moved isn't in the answer either, so its line is read again too.
      if (isMultiBranch || wholeProduct?.areaStock != null) refetchProduct()
      setHistoryPage(0)
      refetchHistory()
      refetchLowStockAlerts()
    },
  })
  const [confirmDeactivate, setConfirmDeactivate] = useState(false)
  const [deactivating, setDeactivating] = useState(false)
  /**
   * No confirmation dialog on the way back in, unlike deactivation. Putting a product back into
   * circulation is not destructive and is itself trivially undoable by the button that replaces
   * this one, so a modal would only be a speed bump in front of a reversible act.
   */
  const [activating, setActivating] = useState(false)

  // A duplicate-nudge match ("pick a match" on product creation) links here with
  // ?action=stock-in to jump straight into Stock In instead of leaving the user to find the
  // button themselves. Consumed once, then stripped from the URL so it doesn't reopen on a
  // back-navigation or refresh.
  useEffect(() => {
    if (searchParams.get('action') !== 'stock-in' || !product) return
    stockActions.open('in', product)
    setSearchParams(
      (previous) => {
        const params = new URLSearchParams(previous)
        params.delete('action')
        return params
      },
      { replace: true },
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams, product?.id])

  const canManageInventory = user?.type === 'tenant' && user.permissions.includes(PERMISSIONS.MANAGE_INVENTORY)
  const canManageProducts = user?.type === 'tenant' && user.permissions.includes(PERMISSIONS.MANAGE_PRODUCTS)
  // Either order privilege (V78): someone who can only create makes an order that waits for approval.
  const canOrder =
    user?.type === 'tenant' && (user.permissions.includes(PERMISSIONS.CREATE_PURCHASE_ORDER) || user.permissions.includes(PERMISSIONS.SEND_PURCHASE_ORDER))
  // Independently grantable since V27 — a role may receive stock, issue it, both or neither,
  // separately from MANAGE_INVENTORY (which still gates Adjust below). See StockController.
  // At a branch the person only views, nothing here records (UX §4.1, "View only").
  const recordsHere = useRecordsHere()
  const canStockIn = recordsHere && user?.type === 'tenant' && user.permissions.includes(PERMISSIONS.STOCK_IN)
  const canStockOut = recordsHere && user?.type === 'tenant' && user.permissions.includes(PERMISSIONS.STOCK_OUT)
  // "Send to another branch" (MULTI_BRANCH_UX_PLAN.md §5.4): from the branch this phone is at.
  const canSend =
    isMultiBranch &&
    user?.type === 'tenant' &&
    user.permissions.includes(PERMISSIONS.SEND_STOCK) &&
    working != null &&
    recordable.some((branch) => branch.id === working.id)

  /**
   * Back to wherever the user came from — usually the Inventory list WITH its search, filters
   * and page, which now live in that page's URL. Navigating to a fresh `/app/products` instead
   * threw all of that away on the most common round trip on the screen. A product opened directly
   * (a pasted link, a new tab) has nothing to go back to inside the app, so it falls back to the
   * list; react-router marks that first entry with the key "default".
   */
  function goBack() {
    if (location.key !== 'default') navigate(-1)
    else navigate('/app/products')
  }

  function setTab(next: ProductDetailTab) {
    setSearchParams(
      (previous) => {
        const params = new URLSearchParams(previous)
        if (next === 'overview') params.delete('tab')
        else params.set('tab', next)
        return params
      },
      { replace: true },
    )
  }

  async function handleDeactivate() {
    if (!id) return
    setDeactivating(true)
    try {
      await productsApi.deactivate(id)
      setProduct((prev) => (prev ? { ...prev, active: false } : prev))
      setConfirmDeactivate(false)
      showToast('Product deactivated.', 'success')
    } catch (err) {
      showToast(isAppError(err) ? err.message : 'Could not deactivate the product.', 'error')
    } finally {
      setDeactivating(false)
    }
  }

  async function handleActivate() {
    if (!id) return
    setActivating(true)
    try {
      await productsApi.activate(id)
      setProduct((prev) => (prev ? { ...prev, active: true } : prev))
      showToast('Product activated.', 'success')
    } catch (err) {
      showToast(isAppError(err) ? err.message : 'Could not activate the product.', 'error')
    } finally {
      setActivating(false)
    }
  }

  // The newest movement, for the hero's "last movement" line: page one's first row, kept while
  // the history is paged further back.
  const [lastMovement, setLastMovement] = useState<StockMovement | null>(null)
  useEffect(() => {
    if (historyPage === 0 && history) setLastMovement(history.content[0] ?? null)
  }, [history, historyPage])
  // This product's writes still waiting on this phone, shown first in the history (C2).
  const { ops } = useOutboxState()
  const pending = ops.filter((op) => op.productId === id)

  // Before the early returns below: a hook must run on every render.
  const { showsSellingPrice, recordsSales } = useSellingPolicy()
  const branchPrices = useBranchPrices()
  // The small line's things for this product, at the branches the person sees (BRANCH_PRICES_PLAN.md 9.2).
  const lookOnline = useOnlineStatus()
  const productLook = useNeedsALook(undefined, id, isMultiBranch && lookOnline)
  /** The price as this view says it: the working branch's, or in "All branches" the range where they differ. */
  const priceSaid = (item: Product, say: (price: PriceFields) => string | null): string | null => {
    const range = branchPrices.showingAll ? branchPrices.range(item) : null
    if (range) return `${say(range[0])} – ${say(range[1])}`
    return say(branchPrices.atWorking(item))
  }
  if (loading) return <ProductDetailSkeleton />

  if (error || !product) {
    return (
      <div className="rounded-md border border-danger-200 bg-danger-50 px-4 py-3 text-sm text-danger-700">
        {error ?? 'Product not found.'}
      </div>
    )
  }

  // Made here (V90, selling till Step 4): no stock, deliveries or suppliers - its price, its rough cost, what sold.
  // Which branches it is for (V92).
  const forText = productBranchesText(
    { all: product.forAllBranches !== false, ids: product.forBranchIds ?? [] },
    nameOf,
  )
  // Not for the branch being worked at: said so, and nothing is sold, counted or taken out here (the server
  // refuses those). Stock in stays - stock arriving here makes it for here.
  const notForHere =
    isMultiBranch && working != null && product.forAllBranches === false && !(product.forBranchIds ?? []).includes(working.id)
  const notForHereNote = notForHere ? (
    <p role="status" className="rounded-lg border border-warning-200 bg-warning-50 px-3 py-2 text-sm text-warning-800">
      For {forText} only, so it doesn't show at {working?.name}.
    </p>
  ) : null

  // Just added (owner, 2026-11-17): the form is not behind this page, so the next one is a tap from here.
  const justCreated = (location.state as { created?: boolean } | null)?.created === true
  const createdNote = justCreated ? (
    <div className="flex items-center justify-between gap-3 rounded-lg border border-accent-200 bg-accent-50 px-3 py-2 text-sm">
      <span className="font-medium text-accent-700">Added.</span>
      <Link to="/app/products/new" className="font-semibold text-primary-700 hover:underline">
        Add another product
      </Link>
    </div>
  ) : null

  if (product.madeHere) {
    const recipe = madeWith.data
    const hasRecipe = (recipe?.ingredients.length ?? 0) > 0
    // With ingredients, the cost is theirs at cost price; without, the rough cost typed in.
    const makeCost = hasRecipe ? (recipe?.costToMake ?? null) : (product.estimatedCost ?? null)
    const priceHere = branchPrices.atWorking(product).unitPrice
    const priceText = priceSaid(product, (price) => (price.unitPrice != null ? formatMoney(price.unitPrice) : null))
    const profit = priceHere != null && makeCost != null ? priceHere - makeCost : null
    return (
      <div className="mx-auto flex w-full max-w-xl flex-col gap-4">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={goBack}
            aria-label="Back"
            className="rounded-md p-1.5 text-neutral-600 hover:bg-neutral-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          </button>
          <h1 className="min-w-0 truncate text-xl font-semibold text-neutral-900 lg:text-2xl">{product.name}</h1>
        </div>
        <p className="-mt-2 text-sm text-neutral-600">Made here: sold, not kept in stock.</p>
        {createdNote}
        {notForHereNote}
        {productLook.data && productLook.data.items.length > 0 && <NeedsALookList answer={productLook.data} showBranch />}
        <dl className="flex flex-col divide-y divide-neutral-100 rounded-lg border border-neutral-200 bg-white">
          {[
            [
              'Price',
              <>
                {priceText ?? 'No price yet'}
              </>,
            ],
            ['Category', product.categoryName ?? 'None'],
            ...(isMultiBranch ? [['For', forText]] : []),
            ...(showsSellingPrice
              ? [
                  [
                    hasRecipe ? 'Costs to make' : 'Rough cost to make one',
                    makeCost != null
                      ? `${formatMoney(makeCost)}${
                          profit != null && priceHere
                            ? ` · profit ${formatMoney(profit)} each (${Math.round((profit / priceHere) * 100)}%)`
                            : ''
                        }`
                      : hasRecipe
                        ? 'An ingredient has no cost price yet'
                        : 'Not set',
                  ],
                ]
              : []),
            ...(hasRecipe && recipe?.madeIn
              ? [
                  [
                    'Made in',
                    [recipe.madeIn, ...recipe.branches.filter((at) => at.chosenForBranch && at.areaName).map((at) => `${at.areaName} at ${at.branchName}`)].join(' · '),
                  ],
                ]
              : []),
          ].map(([label, value]) => (
            <div key={String(label)} className="flex items-baseline justify-between gap-3 px-4 py-3">
              <dt className="text-sm text-neutral-600">{label}</dt>
              <dd className="text-right text-sm font-medium text-neutral-900 tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
        <PricesByBranch product={product} text={(price) => (price.unitPrice != null ? formatMoney(price.unitPrice) : null)} />
        {hasRecipe && recipe && (
          <section aria-labelledby="made-with-title" className="flex flex-col gap-2">
            <h2 id="made-with-title" className="text-xs font-semibold uppercase tracking-wide text-neutral-500">
              Made with, for one
            </h2>
            <dl className="flex flex-col divide-y divide-neutral-100 rounded-lg border border-neutral-200 bg-white">
              {recipe.ingredients.map((line) => {
                const option = line.unitOptions.find((candidate) => line.unit != null && candidate.code === line.unit) ??
                  line.unitOptions.find((candidate) => candidate.isStockUnit)
                return (
                  <div key={line.productId} className="flex items-baseline justify-between gap-3 px-4 py-3">
                    <dt className="text-sm text-neutral-600">
                      <Link to={`/app/products/${line.productId}`} className="hover:underline">
                        {line.name}
                      </Link>
                    </dt>
                    <dd className="text-right text-sm font-medium text-neutral-900 tabular-nums">
                      {+line.quantity} {option?.label ?? ''}
                      {line.cost != null ? ` · ${formatMoney(line.cost)}` : ''}
                    </dd>
                  </div>
                )
              })}
            </dl>
          </section>
        )}
        {recordsSales && <SoldThisMonth productId={product.id} stockUnit="PIECE" />}
        <div className="grid grid-cols-2 gap-3">
          {recordsSales && !notForHere && (
            <Button variant="action" onClick={() => navigate(`/app/sell?product=${product.id}`)}>
              Sell
            </Button>
          )}
          {canManageProducts && (
            <Button variant="secondary" onClick={() => navigate(`/app/products/${product.id}/edit`)}>
              Edit
            </Button>
          )}
        </div>
      </div>
    )
  }

  const incoming = incomingFor(product)

  // `unitOfMeasure`/`packagingUnit` are wire CODEs ("KG", "BAG"), never something to show a reader,
  // so each is resolved to its label against the same static list the form's pickers use. The two
  // are then rendered as UNIT_UX_CONTRACT.md §1's TWO concepts — Stock unit, and the Pack phrase
  // "Bag of 50 kg" — rather than run together into one "Unit of measure" line. That collapse is
  // exactly what the remediation plan's §2 vocabulary table records: one row that means the stock
  // unit on some products and the pack on others, under a name §1 bans.
  const stockUnitLabel = unitOfMeasureOptions.find((option) => option.code === product.unitOfMeasure)?.label
  const stockUnitText = stockUnitSymbol(stockUnitLabel)
  const packLabel = packPhrase(
    unitOfMeasureOptions.find((option) => option.code === product.packagingUnit)?.label,
    product.packagingSize,
    stockUnitText,
  )
  /**
   * This product's pack as a `UnitOption`, for `UNIT_UX_CONTRACT.md` §9.2's per-pack cost echo on
   * the two price rows below. `null` for a product sold loose, which is the case the echo has
   * nothing to add to — see `unitCopy.formatPackCostEcho`.
   */
  const packOption = buildPackOption(product, stockUnitText, unitOfMeasureOptions)
  // Sell in (V123): each unit's price where the person is working, when it sells in more than one.
  const sellInLine = showsSellingPrice
    ? sellInPricesText(branchPrices.atWorking(product), productsOwnUnits(unitOptionsForProduct(product, unitOfMeasureOptions)), stockUnitText)
    : null
  const unitPricePackEcho = formatPackCostEcho(product.unitPrice, packOption)
  const costPricePackEcho = formatPackCostEcho(product.costPrice, packOption)

  // Stock in / out / count: inside the hero from a laptop up, in a bar pinned to the bottom on a phone.
  // Sell (§6.1) opens Record a sale with this product as the first line. It is the screen's action
  // when the product has a price - a priced product is one that is sold - and Stock in steps back.
  const canSell = recordsSales && canStockOut && !notForHere
  const sellLeads = canSell && product.unitPrice != null
  const stockButtons =
    canStockIn || canStockOut || (canManageInventory && recordsHere) ? (
      <>
        {canSell && (
          <Button variant={sellLeads ? 'action' : 'secondary'} onClick={() => navigate(`/app/sell?product=${product.id}`)}>
            <ShoppingBag className="h-4 w-4" aria-hidden="true" />
            Sell
          </Button>
        )}
        {canStockIn && (
          <Button variant={sellLeads ? 'secondary' : 'action'} onClick={() => stockActions.open('in', product)}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            Stock in
          </Button>
        )}
        {canStockOut && !notForHere && (
          <Button variant="secondary" onClick={() => stockActions.open('out', product)}>
            <Minus className="h-4 w-4" aria-hidden="true" />
            Stock out
          </Button>
        )}
        {canManageInventory && recordsHere && !notForHere && (
          <Button variant="secondary" onClick={() => stockActions.open('count', product)}>
            Count
          </Button>
        )}
        {/* Running low: the next thing to do is usually to order more (purchase order redesign). */}
        {canOrder && (product.isLowStock || product.quantityOnHand <= 0) && (
          <Button variant="secondary" onClick={() => navigate(`/app/purchase-orders/new?products=${product.id}`)}>
            Order more
          </Button>
        )}
      </>
    ) : null

  // Edit and the rare, destructive things live in "⋯" (C2, finding U3); Deactivate behind its confirmation. Every item
  // has its picture (owner, 2026-11-10: one without "just seems off"); Order more has Purchase orders' own.
  const orderItem: OverflowMenuItem[] = canOrder
    ? [
        {
          label: 'Order more',
          icon: <FileText className="h-4 w-4 text-neutral-500" aria-hidden="true" />,
          onSelect: () => navigate(`/app/purchase-orders/new?products=${product.id}`),
        },
      ]
    : []
  const sendItem: OverflowMenuItem[] = canSend
    ? [
        ...orderItem,
        {
          label: 'Send to another branch',
          icon: <Truck className="h-4 w-4 text-neutral-500" aria-hidden="true" />,
          onSelect: () => navigate(`/app/transfers/send?product=${product.id}`),
        },
      ]
    : orderItem
  const menuItems: OverflowMenuItem[] = canManageProducts
    ? [
        ...sendItem,
        {
          label: 'Edit product',
          icon: <Pencil className="h-4 w-4 text-neutral-500" aria-hidden="true" />,
          onSelect: () => navigate(`/app/products/${product.id}/edit`),
        },
        {
          // GADGET_SELLERS_PLAN.md §5: the same product in another size or colour, everything copied but SKU and stock.
          label: 'Add another like this',
          icon: <CopyPlus className="h-4 w-4 text-neutral-500" aria-hidden="true" />,
          onSelect: () => navigate(`/app/products/new?like=${product.id}`),
        },
        product.active
          ? {
              label: 'Deactivate',
              tone: 'danger',
              icon: <Archive className="h-4 w-4" aria-hidden="true" />,
              onSelect: () => setConfirmDeactivate(true),
            }
          : {
              label: activating ? 'Activating…' : 'Activate',
              icon: <ArchiveRestore className="h-4 w-4 text-neutral-500" aria-hidden="true" />,
              onSelect: () => void handleActivate(),
              disabled: activating,
            },
      ]
    : sendItem

  return (
    // Room at the bottom on a phone for the action bar pinned there.
    <div className={`flex flex-col gap-6 ${stockButtons ? 'pb-20 md:pb-0' : ''}`}>
      {/* The name, small: the photo is a thumbnail beside it now (C2), not a 160px block above the stock. */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <button
            type="button"
            onClick={goBack}
            aria-label="Back"
            className="mt-1 rounded-md p-1.5 text-neutral-500 hover:bg-neutral-100"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <ProductImage src={product.imageUrl} alt={product.name} className="h-12 w-12 shrink-0 rounded-md" iconClassName="h-5 w-5" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-semibold text-neutral-900 sm:text-2xl">{product.name}</h1>
              {!product.active && <StatusBadge active={false} />}
            </div>
            <p className="mt-0.5 truncate text-sm text-neutral-500">
              SKU: {product.sku}
              {product.categoryName != null && ` · ${product.categoryName}`}
            </p>
          </div>
        </div>
        {menuItems.length > 0 && <OverflowMenu label={`More actions for ${product.name}`} items={menuItems} />}
      </div>

      <SavedDataNote showing={showingSaved} updatedAt={updatedAt} subject="this product" onRetry={refetchProduct} />

      {/* The hero, first (C2; plan §2 "the number is the hero"): on hand with its packs and anything
          waiting on this phone, the bar against the alert level, what is on the way, the last
          movement — and the stock actions beside it. */}
      <StockBreakdownPanel
        product={product}
        incoming={incoming}
        actions={stockButtons ?? undefined}
        lastMovement={lastMovement}
        sellingPrice={showsSellingPrice ? priceSaid(product, (price) => sellingPriceText(price, stockUnitText, packOption)) : null}
        where={where}
      />
      {createdNote}
      {notForHereNote}
      {productLook.data && productLook.data.items.length > 0 && <NeedsALookList answer={productLook.data} showBranch />}
      {showsSellingPrice && (
        <PricesByBranch product={product} text={(price) => sellingPriceText(price, stockUnitText, packOption)} />
      )}
      {/* Where in the branch it is, and moving it between areas (STOCK_AREAS_PART_2.md). */}
      {hasAreas(working) && (
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <AreaBreakdown product={product} unitLabel={stockUnitText} />
          {canStockOut && (
            <button
              type="button"
              onClick={() => moveSheet.open([product.id])}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-md border border-neutral-300 bg-white px-3 text-sm font-medium text-neutral-800 hover:bg-neutral-50"
            >
              {moveIntent.intent === 'ask' ? (
                <MessageSquarePlus className="h-4 w-4" aria-hidden="true" />
              ) : (
                <ArrowLeftRight className="h-4 w-4" aria-hidden="true" />
              )}
              {moveIntent.intent === 'ask' ? 'Ask for more' : 'Move'}
            </button>
          )}
        </div>
      )}

      {wholeProduct && <OtherBranchesList product={wholeProduct} unitLabel={stockUnitText} />}

      <SoldThisMonth productId={product.id} stockUnit={stockUnitText} />

      <div role="tablist" aria-label="Product detail" className="flex gap-1 border-b border-neutral-200">
        {DETAIL_TABS.map((option) => {
          const selected = option.value === tab
          return (
            <button
              key={option.value}
              type="button"
              role="tab"
              id={`product-detail-tab-${option.value}`}
              aria-selected={selected}
              aria-controls={`product-detail-panel-${option.value}`}
              onClick={() => setTab(option.value)}
              className={`-mb-px border-b-2 px-4 py-2 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:outline-none ${
                selected
                  ? 'border-primary-600 text-primary-700'
                  : 'border-transparent text-neutral-500 hover:text-neutral-700'
              }`}
            >
              {option.label}
            </button>
          )
        })}
      </div>

      {tab === 'overview' && (
        <div
          role="tabpanel"
          id="product-detail-panel-overview"
          aria-labelledby="product-detail-tab-overview"
          className="flex flex-col gap-8"
        >
          {/* Prices, units, pack and supplier: needed, but not the reason anyone opened this page —
              so a quiet ruled list below the stock, not a card above it (C2). */}
          <section aria-labelledby="product-details-heading" className="flex flex-col gap-3">
            <h2 id="product-details-heading" className="text-base font-semibold text-neutral-900">
              Details
            </h2>
            <dl className="grid grid-cols-1 gap-x-8 border-t border-neutral-200 text-sm sm:grid-cols-2">
              {/* Only where a selling price means something (useSellingPolicy): a company that only uses
                  its stock has no row at all. Said the way it was set - "₦5,000 / carton" - with the
                  per-stock-unit figure beside it, and who changed it behind one line. */}
              {showsSellingPrice && (
                <DetailRow label="Selling price">
                  <span className="font-medium text-neutral-900">
                    {priceSaid(product, (price) => sellingPriceText(price, stockUnitText, packOption)) ?? 'No selling price'}
                  </span>
                  {(perStockUnitEcho(product, stockUnitText, packOption) ?? (product.unitPriceEntered == null ? unitPricePackEcho : null)) && (
                    <span className="block text-xs text-neutral-500">
                      {perStockUnitEcho(product, stockUnitText, packOption) ?? unitPricePackEcho}
                    </span>
                  )}
                  {sellInLine && <span className="block text-xs text-neutral-600">Sells in: {sellInLine}</span>}
                  <PriceHistory productId={product.id} stockUnit={stockUnitText} />
                </DetailRow>
              )}
              {/* `costPrice` is a weighted average per ONE stock unit (§9.2), so the row names its
                  basis and echoes the pack equivalent — "₦1,463.20 / kg, = ₦73,160 / bag". */}
              <DetailRow label="Cost price">
                <span className="font-medium text-neutral-900">{formatPricePer(product.costPrice, stockUnitText)}</span>
                {costPricePackEcho && <span className="block text-xs text-neutral-500">{costPricePackEcho}</span>}
              </DetailRow>
              {stockUnitLabel && (
                <DetailRow label={UNIT_COPY.STOCK_UNIT}>
                  <span className="font-medium text-neutral-900">{stockUnitLabel}</span>
                </DetailRow>
              )}
              {packLabel && (
                <DetailRow label={UNIT_COPY.PACK}>
                  <span className="font-medium text-neutral-900">
                    {packLabel}
                    {product.hasMultiplePacks && <span className="font-normal text-neutral-500"> (default)</span>}
                  </span>
                  {product.hasMultiplePacks && (
                    <Link to={{ search: '?tab=vendors' }} className="ml-2 text-xs font-medium text-primary-600 hover:underline">
                      View packs
                    </Link>
                  )}
                </DetailRow>
              )}
              {/* The product's own units (UNITS_PLAN.md Part 1), where the rest of how it's counted is: "Derica = 0.6 kg
                  · Cup = 0.2 kg", and which one stock-outs and counts open in. Changed on the form, where they're set. */}
              {product.unitOfMeasure && ((product.measures ?? []).some((measure) => !measure.hidden) || canManageProducts) && (
                <DetailRow label="Your own units">
                  {(product.measures ?? []).some((measure) => !measure.hidden) ? (
                    <span className="font-medium text-neutral-900" data-product-measures>
                      {(product.measures ?? [])
                        .filter((measure) => !measure.hidden)
                        .map((measure) => `${measure.name} = ${formatNumber(measure.size)} ${stockUnitText}`)
                        .join(' · ')}
                    </span>
                  ) : (
                    <span className="text-neutral-500">—</span>
                  )}
                  {/* How many of each unit the stock on hand makes (owner, 2026-12-03): "Piece = 50 ml" alone left
                      them to work out 8,100 ÷ 50. Whole units, with what is left over in the stock unit. */}
                  {(product.measures ?? []).some((measure) => !measure.hidden && measure.size > 0) && product.quantityOnHand > 0 && (
                    <span className="block text-xs text-neutral-500" data-product-measures-on-hand>
                      On hand:{' '}
                      {(product.measures ?? [])
                        .filter((measure) => !measure.hidden && measure.size > 0)
                        .map((measure) => {
                          const whole = Math.floor(product.quantityOnHand / measure.size + 1e-9)
                          const left = Math.round((product.quantityOnHand - whole * measure.size) * 1000) / 1000
                          const name = pluraliseUnitNoun(measure.name.toLowerCase(), whole)
                          return `${formatNumber(whole)} ${name}${left > 0 ? ` + ${formatNumber(left)} ${stockUnitText}` : ''}`
                        })
                        .join(' · ')}
                    </span>
                  )}
                  {product.usedInUnit && (
                    <span className="block text-xs text-neutral-500">
                      Stock out starts in {product.usedInUnit.includes(':') ? packLabel : product.usedInUnit}
                    </span>
                  )}
                  {/* The units a count opens in (V84), when chosen; else the pack and the usual unit, said nowhere. */}
                  {(product.countIn ?? []).length > 0 && (
                    <span className="block text-xs text-neutral-500" data-product-count-in>
                      Counted in{' '}
                      {(product.countIn ?? [])
                        .map((key) => (key.includes(':') ? packLabel : key.toLowerCase() === (product.unitOfMeasure ?? '').toLowerCase() ? stockUnitText : key))
                        .join(' + ')}
                    </span>
                  )}
                  {canManageProducts && (
                    <Link to={`/app/products/${product.id}/edit#units`} className="ml-2 text-xs font-medium text-primary-600 hover:underline">
                      {(product.measures ?? []).some((measure) => !measure.hidden) ? 'Change' : 'Add a unit'}
                    </Link>
                  )}
                </DetailRow>
              )}
              {/* An em dash, not an absent row: "nobody has said yet" is the true reading. Only the
                  preferred supplier; the Suppliers tab has the rest. */}
              <DetailRow label={`Preferred ${UNIT_COPY.SUPPLIER.toLowerCase()}`}>
                {product.preferredVendorName ? (
                  <span className="font-medium text-neutral-900">{product.preferredVendorName}</span>
                ) : (
                  <span className="text-neutral-500">—</span>
                )}
                <Link to={{ search: '?tab=vendors' }} className="ml-2 text-xs font-medium text-primary-600 hover:underline">
                  View {UNIT_COPY.SUPPLIERS.toLowerCase()}
                </Link>
              </DetailRow>
              {isMultiBranch && (
                <DetailRow label="For">
                  <span className="font-medium text-neutral-900">{forText}</span>
                  {canManageProducts && (
                    <Link to={`/app/products/${product.id}/edit`} className="ml-2 text-sm font-medium text-primary-700 hover:underline">
                      Change
                    </Link>
                  )}
                </DetailRow>
              )}
              <DetailRow label="Description" wide>
                <span className="text-neutral-700">{product.description || 'No description provided.'}</span>
              </DetailRow>
            </dl>
          </section>

          <section aria-labelledby="product-history-heading" className="flex flex-col gap-3">
            <h2 id="product-history-heading" className="text-base font-semibold text-neutral-900">
              Movement history
            </h2>
            <StockHistoryTable
              data={history}
              loading={historyLoading}
              error={historyError}
              page={historyPage}
              onPageChange={setHistoryPage}
              stockUnit={stockUnitText}
              unitOfMeasureOptions={unitOfMeasureOptions}
              pending={pending}
            />
          </section>
        </div>
      )}

      {tab === 'vendors' && (
        <div
          role="tabpanel"
          id="product-detail-panel-vendors"
          aria-labelledby="product-detail-tab-vendors"
          className="flex flex-col gap-4"
        >
          <VendorsTab product={product} canManage={canManageInventory} />
        </div>
      )}

      {stockButtons && <ProductActionBar>{stockButtons}</ProductActionBar>}

      {stockActions.sheet}
      {moveSheet.sheet}

      <ConfirmDialog
        open={confirmDeactivate}
        title="Deactivate product"
        message={`Are you sure you want to deactivate ${product.name}? It will no longer appear in active product lists.`}
        confirmLabel="Deactivate"
        loading={deactivating}
        onConfirm={() => void handleDeactivate()}
        onCancel={() => setConfirmDeactivate(false)}
      />
    </div>
  )
}

/** One ruled line of the Details list: label above, value below. */
function DetailRow({ label, wide = false, children }: { label: string; wide?: boolean; children: ReactNode }) {
  return (
    <div className={`border-b border-neutral-100 py-3 ${wide ? 'sm:col-span-2' : ''}`}>
      <dt className="text-neutral-500">{label}</dt>
      <dd className="mt-0.5">{children}</dd>
    </div>
  )
}
