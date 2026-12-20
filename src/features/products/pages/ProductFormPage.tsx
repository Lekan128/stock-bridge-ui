import { ProductUnitsField, UNIT_BOX, UNIT_BOX_HEADING, unitsDraftFrom, unitsPayload, type UnitsDraft } from '@/features/products/components/ProductUnitsField'
import { SellInPrices } from '@/features/products/components/SellInPrices'
import {
  SELL_IN_UNTOUCHED,
  keyOf,
  priceTexts,
  sellInDraftFrom,
  sellInList,
  soldOptions,
  typedMoney,
  unitPricesOut,
  workedOut,
  type SellInDraft,
} from '@/features/products/sellIn'
import { InfoTipButton, InfoTipPanel, useInfoTip } from '@/components/InfoTip'
import { zodResolver } from '@hookform/resolvers/zod'
import { useWorkingBranch } from '@/features/branches/useWorkingBranch'
import {
  EMPTY_MADE_WITH,
  MadeWithEditor,
  draftFromMadeWith,
  madeWithPayload,
  madeWithProblem,
  type MadeWithDraft,
} from '@/features/products/components/MadeWithEditor'
import { madeWithApi } from '@/features/products/madeWith'
import {
  ProductBranchesField,
  defaultProductBranches,
  productBranchesText,
  type ProductBranchesValue,
} from '@/features/products/components/ProductBranchesField'
import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, Banknote, Bell, ChefHat, ClipboardCheck, Lock, Ruler, Tag, Truck, X } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { PERMISSIONS } from '@/auth/permissions'
import { useAuth } from '@/auth/useAuth'
import { Button } from '@/components/Button'
import { FormError } from '@/components/FormError'
import { RequiredTag, TextField } from '@/components/TextField'
import { FormSteps, type FormStep } from '@/features/products/components/FormSteps'
import {
  LOOSE,
  ProductSuppliersField,
  SAME_PACK,
  supplierLinks,
  type SupplierDraft,
} from '@/features/products/components/ProductSuppliersField'
import { useProductVendors } from '@/features/products/hooks/useProductVendors'
import { productVendorsApi } from '@/features/products/api/productVendorsApi'
import { queryKeys } from '@/data/queryKeys'
import { useToast } from '@/components/useToast'
import { productsApi } from '@/features/products/api/productsApi'
import { CategoryField } from '@/features/products/categories/CategoryField'
import { GroupField } from '@/features/products/groups/GroupField'
import { StartFromProduct } from '@/features/products/components/StartFromProduct'
import { useShareSettings } from '@/features/share/useShareSettings'
import { Switch } from '@/components/Switch'
import { productGroupsApi } from '@/features/products/groups/api'
import { useGroupSettings, useProductGroups } from '@/features/products/groups/useProductGroups'
import type { CompanyCategory } from '@/features/products/categories/types'
import { useCompanyCategories } from '@/features/products/categories/useCompanyCategories'
import { ImageUploadField } from '@/features/products/components/ImageUploadField'
import { ErrorState } from '@/components/ErrorState'
import { ProductFormSkeleton } from '@/features/products/components/ProductFormSkeleton'
import { RequestUnitOfMeasureModal } from '@/features/products/components/RequestUnitOfMeasureModal'
import { ReviewImpactDialog } from '@/features/products/components/ReviewImpactDialog'
import { ReviewImpactNotice } from '@/features/products/components/ReviewImpactNotice'
import { useProduct } from '@/features/products/hooks/useProduct'
import { useProductSkuSettings } from '@/features/products/hooks/useProductSkuSettings'
import { useStockHistory } from '@/features/products/hooks/useStockHistory'
import { useUnitOfMeasureOptions } from '@/features/products/hooks/useUnitOfMeasureOptions'
import { BranchLevels } from '@/features/branches/BranchLevels'
import { listPriceText } from '@/features/selling/priceText'
import { useBranchPrices } from '@/features/selling/branchPrices'
import {
  makeProductFormSchema,
  productFormDefaults,
  toProductPayload,
  toProductUpdatePayload,
  toVendorMarketplaceDetailsPayload,
  type ProductFormValues,
} from '@/features/products/schemas'
import { renderSku } from '@/features/products/skuPattern'
import type { Product, UnitOfMeasureCategory, UnitOption } from '@/features/products/types'
import {
  UNIT_COPY,
  fieldLabelInUnit,
  formatPackCostEcho,
  formatQuantityEcho,
  pluraliseUnitNoun,
  roundsToZeroMessage,
  unitNoun,
  unitsPerPackHint,
  packEchoLines,
} from '@/features/products/unitCopy'
import {
  convertsCleanly,
  defaultUnitOption,
  fromBaseQuantity,
  packAmountPart,
  parsePackAmount,
  parsePackContents,
  productsOwnUnits,
  resolveUnitSymbol,
  toBaseQuantity,
  unitOptionsForProduct,
} from '@/features/products/unitSet'
import { vendorCatalogueApi } from '@/features/vendor/api/vendorCatalogueApi'
import { useVendorOptions } from '@/features/vendors/hooks/useVendorOptions'
import { isAppError } from '@/types/api'
import { useQueryClient } from '@tanstack/react-query'
import { invalidateInventory, syncProductIntoCache } from '@/data/inventoryCache'
import { DraftNote } from '@/features/drafts/DraftNote'
import { useDraft } from '@/features/drafts/useDraft'
import { useOnlineStatus } from '@/hooks/useOnlineStatus'
import { useSellingPolicy } from '@/features/selling/useSellingPolicy'
import { formatMoney } from '@/features/selling/money'
import { UnitToggle } from '@/features/products/components/UnitToggle'
import { currencySign } from '@/utils/money'

const KNOWN_FIELDS = new Set<keyof ProductFormValues>([
  'name',
  'sku',
  'description',
  'unitPrice',
  'unitOfMeasure',
  'packagingUnit',
  'packagingSize',
  'lowStockThreshold',
  'initialVendorId',
  'initialVendorCost',
  'initialVendorQuantity',
  'categoryId',
])

// Fixed display order for the "Stock unit" picker's <optgroup>s — independent of whatever
// order the server happens to return its rows in, so the groups don't shuffle between a create
// and an edit.
//
// COUNT is first, and since PACK_ENTRY_REDESIGN.md §4 it is no longer the single-entry group it
// used to be: "Piece" has been joined by Bottle, Sachet, Tin and Tube, the sealed retail items
// that are BASE-role precisely so they can be chosen HERE. That is the fix for the reported
// defect — a user stocking bottled water needs "Bottle" to be a legal stock unit, or they reach
// for Milliliter and the 750 ends up in the pack size. Every other COUNT code is role: PACKAGING
// and still lives in the second picker.
const CATEGORY_ORDER: UnitOfMeasureCategory[] = ['COUNT', 'WEIGHT', 'VOLUME', 'LENGTH']
const CATEGORY_LABELS: Record<UnitOfMeasureCategory, string> = {
  COUNT: 'Count',
  WEIGHT: 'Weight',
  VOLUME: 'Volume',
  LENGTH: 'Length',
}

/**
 * The message client-side for the same rule the server's `UnitPriceRequiredException`
 * enforces, so a vendor who left this blank sees an attributed field error before the request
 * rather than a 400 with no field to attach it to (that exception comes back as a plain
 * `{message}`, not a per-field error — see `save`'s catch block).
 */
const UNIT_PRICE_REQUIRED_MESSAGE = "Unit price is required for a marketplace seller's product."

/**
 * The identity fields this form can write, paired with the label the vendor sees.
 *
 * The server's rule now covers eight (`ProductModerationRules.invalidatesApproval`): the five
 * below plus the photo (compared by intent, not listed here), `packagingUnit` and
 * `packagingSize`, added alongside `unitOfMeasure` because a 25kg bag silently becoming 50kg is
 * exactly the kind of identity change this dialog exists to warn about. Brand is set through the
 * seller's marketplace-details route (a SECOND request from the same save, see `saveBrand`);
 * unit of measure and the packaging pair are NOT — they go to `/api/products` in the SAME
 * request as everything else now, for every tenant, not just a vendor.
 *
 * <p>The labels are the ones on the inputs below, because `ReviewImpactDialog` reads them back
 * to the vendor at the point of no return — a dialog naming a field they cannot find on the
 * form is worse than no dialog.
 */
// `keyof ProductFormValues & keyof Product`, not just `keyof ProductFormValues`: this array is
// diffed against a real `Product` in `changedIdentityLabels` below (`product[field]`), and since
// the "First supplier" fields (`initialVendorId` etc.) exist only on the form's values — there
// is no such thing as an existing product's first supplier to diff against — a wider type here
// would let one sneak into this list and fail to compile at the one place it's actually read.
const IDENTITY_FIELDS: { field: keyof ProductFormValues & keyof Product; label: string }[] = [
  { field: 'name', label: 'Product name' },
  { field: 'sku', label: 'SKU' },
  { field: 'description', label: 'Description' },
  { field: 'brand', label: 'Brand' },
  // §1's locked names, imported rather than retyped — `ReviewImpactDialog` reads these back to a
  // seller at the point of no return, and a dialog naming a field they cannot find on the form is
  // worse than no dialog. They were "Measured in" / "Packaged as" / "Pack size", three of the four
  // vocabularies `UNIT_UX_REMEDIATION_PLAN.md` §2 counted.
  { field: 'unitOfMeasure', label: UNIT_COPY.STOCK_UNIT },
  { field: 'packagingUnit', label: UNIT_COPY.PACK },
  { field: 'packagingSize', label: UNIT_COPY.CONTAINS },
]

/**
 * Create and edit a product — `/app/products/new` and `/app/products/:id/edit`.
 *
 * <h2>The form is split into two groups, and the split is the message</h2>
 * A vendor editing a listing has no way of knowing, from the fields alone, that renaming it
 * takes it off the storefront while re-pricing it does not. The rule was documented on the
 * server and invisible here, and the reported failure is exactly what that produces: a vendor
 * changes a name, sees nothing unusual, and finds the next morning that buyers cannot find
 * the product.
 *
 * So the consequence is surfaced three times, in decreasing distance from the mistake:
 * <ol>
 *   <li><b>Before typing</b> — {@link ReviewImpactNotice} enumerates both groups of fields by
 *       name, so nothing has to be inferred.</li>
 *   <li><b>While typing</b> — the fields are laid out in two labelled sections, so the group
 *       a field belongs to is visible at the moment it is edited rather than recalled.</li>
 *   <li><b>At the point of no return</b> — {@link ReviewImpactDialog} confirms, naming the
 *       fields that ACTUALLY changed. It appears only when one really did, so a price edit
 *       still saves in one click and the dialog does not get trained away.</li>
 * </ol>
 * And once more after the fact, in the success toast, because the listing has visibly
 * changed state and a silent success would leave that unexplained.
 *
 * <h2>The review-consequence framing is vendor-only; the section structure is not</h2>
 * Every tenant sees the form broken into labelled sections (Basic details, How you count and
 * pack this product, Pricing, First supplier, Stock alerts) — a flat, undifferentiated field list is confusing
 * regardless of whether re-review is a concept that applies to you. What's gated on `isVendor`
 * (mirroring the server's own condition: `ProductModerationRules.isModerated` is true for a
 * seller that is not the platform owner) is only the REVIEW-SPECIFIC copy layered onto the
 * "Basic details" and "Pricing" sections — {@link ReviewImpactNotice}, the Clock/warning-600
 * "sends the listing back for review" framing, and the Pricing section itself (it has nothing
 * left in it for a non-vendor once cost price is gone, see below). ProcurePal's own products are
 * stamped APPROVED at write time and a buying company's private stock list is never moderated at
 * all — telling either of them their napkin count is going for review would be a false statement
 * about a queue they will never enter.
 *
 * <h2>The field order is load-bearing — `UNIT_UX_CONTRACT.md` §9</h2>
 * Under §9.1 the two catalog quantities — {@link UNIT_COPY.OPENING_STOCK} and
 * {@link UNIT_COPY.LOW_STOCK_ALERT_AT} — count **packs whenever the row declares one**, and stock
 * units when it does not. A number on this form therefore has no meaning until the pack is known,
 * which is why the counting group (Stock unit → Pack → Units per pack) now comes before every
 * quantity and every price on the page, and why both quantity fields restate their unit in the
 * label and echo the stock-unit equivalent underneath as they are typed.
 *
 * The reason that echo exists is a report, not a preference: a user filled in the opening
 * quantity meaning twelve 40 kg bags and got 12 kg. Nothing on screen was wrong, and nothing on
 * screen said which of the two it was going to be.
 *
 * Cost runs the OTHER way (§9.2): it stays anchored to the stock unit — ₦ per kg, never ₦ per bag
 * — because that is the only figure comparable across suppliers whose packs differ. §9.2 names
 * the cost of that choice (an invoice reading "₦80,000 a bag" has to be divided by 80 before it
 * is typed) and pays it down with a live per-pack echo, `unitCopy.formatPackCostEcho`.
 *
 * <h2>No standalone "Cost price" field</h2>
 * In every mainstream system with vendor-based costing (Odoo's AVCO, NetSuite's Average Cost),
 * a product's cost is a computed rollup from actual purchases, never a value typed alongside a
 * separate per-vendor purchase price for the same transaction. This app's backend already works
 * that way — `Product.costPrice` is a weighted average recalculated on every stock-in (see
 * MULTI_VENDOR_INVENTORY_DESIGN.md §5.3) — so this form never collects it directly. The only
 * place a cost is typed is the "First supplier" block's own `initialVendorCost`, for that first
 * purchase; everywhere else, cost is something to look at (the detail page's Overview tab), not
 * something to edit here.
 */
/** The form's sections, in order (owner, 2026-11-10). */
type StepId = 'basics' | 'units' | 'price' | 'madeWith' | 'suppliers' | 'alert' | 'review'
const STEP_IDS: StepId[] = ['basics', 'units', 'price', 'madeWith', 'suppliers', 'alert', 'review']

/** Which section each field is in: a problem in it marks that step, and Create opens the first one with one. */
const FIELD_STEP: Record<string, StepId> = {
  name: 'basics',
  sku: 'basics',
  description: 'basics',
  brand: 'basics',
  categoryId: 'basics',
  unitOfMeasure: 'units',
  packagingUnit: 'units',
  packagingSize: 'units',
  unitPrice: 'price',
  initialVendorId: 'suppliers',
  initialVendorCost: 'suppliers',
  initialVendorQuantity: 'suppliers',
  lowStockThreshold: 'alert',
}

/** What the new-product form keeps on the phone between visits (A5). */
interface ProductDraft {
  values: ProductFormValues
  containsText: string
  skuUnlocked: boolean
  /** Kept in stock or Made here, and a made-here item's own answers (owner, 2026-11-17). Absent on older drafts. */
  madeHere?: boolean
  roughCost?: string
  madeWith?: MadeWithDraft
  /** Which branches it is for (V92). */
  branches?: ProductBranchesValue
  /**
   * The parts held beside the form's fields (owner, 2026-12-08: "Also used in" and "Counted in" were lost on a
   * reload): its own units, where stock-outs start and what a count opens in; its supplier cards; its price per
   * branch; the pack its price is typed per. Absent on older drafts.
   */
  units?: UnitsDraft
  suppliers?: SupplierDraft[]
  branchPrices?: Record<string, string>
  priceUnit?: string | null
  /** Sell in (V123): the units turned off, the one a sale opens in, and the prices typed per unit. */
  sellIn?: SellInDraft
  unitPrices?: Record<string, string>
  branchUnitPrices?: Record<string, Record<string, string>>
}

/** ✕ on the Groups tip when copying a product (§9.11): gone for good on this device. */
const GROUPS_HINT_KEY = 'pp.productForm.groupsHintGone'

export function ProductFormPage() {
  const { id } = useParams<{ id: string }>()
  const isEdit = !!id
  const navigate = useNavigate()
  // The only thing a caller ever hands this page via router state: the name someone typed into
  // the "Add a product" search (see NewProductSearchModal) before landing here having chosen
  // "Create new product". Absent on every other way of reaching this route (a bookmark, the
  // edit link, a browser refresh), so it is read once, on the very first render, and never
  // fought with afterwards.
  const location = useLocation() as { state?: { name?: string }; search: string }
  const { showToast } = useToast()
  const { user, isVendor } = useAuth()
  // One product, one price, every branch (MULTI_BRANCH_UX_PLAN.md §5.14): the form says where a change
  // lands, and the price is read-only for someone who can't change selling prices.
  // Every open branch in the company, not only those this person sees: a price applies at all of them.
  const { isMultiBranch, openBranches: branchCount, working, isAll, nameOf, branches } = useWorkingBranch()
  // Which branches it is for (V92): a new one, the branch being worked at; the line under the name changes it.
  const [productBranches, setProductBranches] = useState<ProductBranchesValue>(() => defaultProductBranches(working, isAll))
  const [branchesTouched, setBranchesTouched] = useState(false)
  useEffect(() => {
    if (!isEdit && !branchesTouched) setProductBranches(defaultProductBranches(working, isAll))
  }, [isEdit, branchesTouched, working, isAll])
  const branchFields = isMultiBranch
    ? productBranches.all
      ? { allBranches: true }
      : { branchIds: productBranches.ids }
    : {}
  const canChangePrices = user?.type === 'tenant' && user.permissions.includes(PERMISSIONS.CHANGE_SELLING_PRICES)
  // Prices per branch (BRANCH_PRICES_PLAN.md, V107): a box for each set of branch prices used where it is for.
  const branchPricing = useBranchPrices()
  const productIsFor = (branchId: string) => productBranches.all || productBranches.ids.includes(branchId)
  const priceGroups = branchPricing.on
    ? branchPricing.groups.filter((group) => group.listId && group.branches.some((branch) => productIsFor(branch.id)))
    : []
  // With prices per branch on (owner, 2026-11-21) every branch has prices: the boxes are the price; no single one.
  const pricesByBranch = branchPricing.on
  const mainPriceAt = (branchPricing.groups.find((group) => !group.listId)?.branches ?? [])
    .filter((branch) => productIsFor(branch.id))
    .map((branch) => branch.name)
  const [branchPriceValues, setBranchPriceValues] = useState<Record<string, string>>({})
  const priceHint = !canChangePrices
    ? 'Prices are set by people who can change selling prices.'
    : branchPricing.on && priceGroups.length > 0
      ? mainPriceAt.length > 0
        ? `Used at ${mainPriceAt.join(', ')}`
        : 'Used wherever a branch has no price of its own'
      : isMultiBranch
        ? `Same price at all ${branchCount} branches.`
        : undefined
  const { showsSellingPrice, requiresSellingPrice, sellsMadeHere } = useSellingPolicy()
  // Made here, not kept in stock (V90, selling till Step 4): chosen at the top when adding; fixed once added.
  const [madeHereChoice, setMadeHereChoice] = useState(false)
  const [roughCost, setRoughCost] = useState('')
  // "Made with" (V95, Step 5): read with a made-here item being edited, saved right after the product.
  const [madeWith, setMadeWith] = useState<MadeWithDraft>(EMPTY_MADE_WITH)
  const [madeWithLoaded, setMadeWithLoaded] = useState(false)
  /** The pack a company's selling price is typed per ("CARTON"), or null for the stock unit (V47). */
  const [priceUnitCode, setPriceUnitCode] = useState<string | null>(null)
  // Sell in (V123, SELL_IN_UNITS_PLAN.md): which units it is sold in, and a price typed per unit beside the main one.
  const [sellInDraft, setSellInDraft] = useState<SellInDraft>(SELL_IN_UNTOUCHED)
  const [unitPriceTexts, setUnitPriceTexts] = useState<Record<string, string>>({})
  const [branchUnitTexts, setBranchUnitTexts] = useState<Record<string, Record<string, string>>>({})
  // The product's own units and where its stock-outs start (UNITS_PLAN.md Parts 1-2), beside the form's fields.
  const [units, setUnits] = useState<UnitsDraft>(() => unitsDraftFrom(null))
  // Its suppliers, as cards (2026-11-10): several at once on a new product, more added on an edit.
  const [supplierDrafts, setSupplierDrafts] = useState<SupplierDraft[]>([])
  // The section on screen. "Change" on the product page lands on its section: /edit#units.
  const [step, setStep] = useState<StepId>(() => {
    const hash = window.location.hash.slice(1) as StepId
    return STEP_IDS.includes(hash) ? hash : 'basics'
  })
  /** Steps gone through with Next, for their ✓. */
  const [passed, setPassed] = useState<Set<StepId>>(new Set())
  /** A section's own problem the fields can't carry (a unit being typed, a supplier card): its step and what to fix. */
  const [sectionProblem, setSectionProblem] = useState<{ step: StepId; message: string } | null>(null)
  // Fresh from the server, never a cached copy: this fills the form, and saving a cached copy
  // could write another phone's newer edits back to old values. Offline it shows the error.
  const { product, loading: loadingProduct, error: productError, refetch: refetchProduct } = useProduct(id, {
    requireFresh: true,
  })
  // "Add another like this" (GADGET_SELLERS_PLAN.md §5): /app/products/new?like=<id> starts from that product,
  // everything copied but its SKU and stock, so only the name (the size, the colour) and the price need changing.
  const likeId = !isEdit ? (new URLSearchParams(location.search).get('like') ?? undefined) : undefined
  const { product: likeProduct, loading: loadingLike } = useProduct(likeId, { requireFresh: true })
  const source = product ?? likeProduct
  useEffect(() => {
    if (!isEdit || !id || product?.madeHere !== true || madeWithLoaded) return
    let live = true
    madeWithApi
      .get(id)
      .then((saved) => {
        if (live) setMadeWith(draftFromMadeWith(saved))
      })
      .catch(() => {})
      .finally(() => {
        if (live) setMadeWithLoaded(true)
      })
    return () => {
      live = false
    }
  }, [isEdit, id, product?.madeHere, madeWithLoaded])
  const queryClient = useQueryClient()
  // Gated on VIEW_VENDORS rather than fetched unconditionally: the picker is optional, and asking
  // for a list the caller is not allowed to read would be a 403 in everyone's network tab.
  const canViewVendors = user?.type === 'tenant' && user.permissions.includes(PERMISSIONS.VIEW_VENDORS)
  // Gates "+ Add new supplier" within the picker below — separate from VIEW_VENDORS, same split
  // `VendorListPage` makes for its own add/edit affordances.
  const canManageVendors = user?.type === 'tenant' && user.permissions.includes(PERMISSIONS.MANAGE_VENDORS)
  /**
   * Whether this tenant has automatic SKU generation on (`product_sku_settings.enabled`).
   * Defaults to `false` while `useProductSkuSettings` is still loading — the same
   * degrade-toward-freedom choice `stockUnitLocked` makes on an unknown state below: a false
   * "off" briefly shows an editable, required SKU field, which is exactly today's behaviour and
   * costs nothing; a false "on" would lock a field that should have been free to type into.
   */
  const { settings: skuSettings } = useProductSkuSettings()
  const skuAutoGenerated = skuSettings?.enabled ?? false
  // See the SKU field's render below — the escape hatch for a locked, auto-generated SKU.
  const canOverrideSku = user?.type === 'tenant' && user.permissions.includes(PERMISSIONS.PRODUCT_SKU_OVERRIDE)
  const [skuUnlocked, setSkuUnlocked] = useState(false)
  const { vendors: vendorOptions, upsert: addVendor } = useVendorOptions(canViewVendors)
  // The route already requires MANAGE_PRODUCTS; checked again here only so "+ New category" never
  // appears for someone the server would refuse, should the route guard ever loosen.
  const tenantPermissions = user?.type === 'tenant' ? user.permissions : []
  const canManageProducts = tenantPermissions.includes(PERMISSIONS.MANAGE_PRODUCTS)
  const canViewCategories = canManageProducts || tenantPermissions.includes(PERMISSIONS.VIEW_PRODUCTS)
  const {
    categories,
    loading: loadingCategories,
    error: categoriesError,
    upsert: addCategory,
  } = useCompanyCategories(canViewCategories)
  // Groups (V119): only where the company has them on (Settings › Stock); off for everyone until then.
  const { on: groupsOn, loaded: groupsLoaded, setData: setGroupSettings } = useGroupSettings(canViewCategories)
  // Groups off: a hint when a product is made from another, the moment groups make sense (§9.11). Only for whoever
  // may switch it on; ✕ hides it for good on this device.
  const canTurnOnGroups = tenantPermissions.includes(PERMISSIONS.MANAGE_COMPANY_PROFILE)
  const [groupsHintGone, setGroupsHintGone] = useState(() => localStorage.getItem(GROUPS_HINT_KEY) === '1')
  const [turningOnGroups, setTurningOnGroups] = useState(false)
  async function turnOnGroups() {
    setTurningOnGroups(true)
    try {
      setGroupSettings(await productGroupsApi.setOn(true))
      showToast('Groups is on. Pick or add one under Category.', 'success')
    } catch (err) {
      showToast(isAppError(err) ? err.message : 'Couldn’t switch Groups on. Try again.', 'error')
    } finally {
      setTurningOnGroups(false)
    }
  }
  const { groups, loading: loadingGroups, upsert: addGroup } = useProductGroups(groupsOn && canViewCategories)
  const [groupId, setGroupId] = useState('')
  // "Show on shared catalogue" (V120, GADGET_SELLERS_PLAN.md §9.6): only while Share products is on.
  const { on: sharingOn } = useShareSettings(canManageProducts)
  const [onCatalogue, setOnCatalogue] = useState(true)
  // `options` (the whole fetched list) as well as the two role-filtered slices: §9.1's quantity
  // fields are counted in the product's PACK, and building that pack as a `UnitOption` needs to
  // resolve a PACKAGING-role code against the same list the stock unit is resolved against.
  const { options: unitOfMeasureOptions, baseOptions, packagingOptions } = useUnitOfMeasureOptions()
  const [formError, setFormError] = useState<string | null>(null)
  const [imageFile, setImageFile] = useState<File | null>(null)
  const [removeImage, setRemoveImage] = useState(false)
  const [showUnitRequestModal, setShowUnitRequestModal] = useState(false)
  const stockUnitTip = useInfoTip()
  /** Held while the confirmation is open, so confirming submits exactly what was validated. */
  const [pendingValues, setPendingValues] = useState<ProductFormValues | null>(null)
  const [changedIdentityFields, setChangedIdentityFields] = useState<string[]>([])

  // "Stock unit" picker — BASE-role codes only, grouped by category.
  const baseUnitsByCategory = CATEGORY_ORDER.map((category) => ({
    category,
    options: baseOptions.filter((option) => option.category === category),
  })).filter((group) => group.options.length > 0)

  const {
    register,
    handleSubmit,
    reset,
    setError,
    setValue,
    watch,
    getValues,
    trigger,
    clearErrors,
    formState: { errors, isSubmitting },
  } = useForm<ProductFormValues>({
    // A fresh schema on every render, not a memoised one: react-hook-form reads `resolver` at
    // validation time, not once at mount, so this stays correct the moment `skuAutoGenerated`
    // resolves from `false` (its loading default) to whatever the fetched setting actually is.
    resolver: zodResolver(makeProductFormSchema(skuAutoGenerated)),
    // Prefilled with the name typed into the search-first "Add a product" flow, on create only —
    // an edit always starts from the product below instead. `location.state` is read once here
    // because `defaultValues` is only consulted on the form's first render; nothing re-reads it
    // after that, which is fine, since nothing navigates within this page without unmounting it.
    // A new product starts in pieces (owner, 2026-11-10: the stock unit is required, and one tap from kg or litres).
    defaultValues: isEdit ? productFormDefaults() : { ...productFormDefaults(), unitOfMeasure: 'PIECE', name: location.state?.name ?? new URLSearchParams(location.search).get('name') ?? '' },
  })

  /**
   * The create-form's disabled, pre-filled SKU field. Fetched ONCE per form load — see
   * `previewSkuDisplay` below for why re-rendering it as the name changes needs no further
   * network call. `nextSequence` is the one part of the preview the client can't compute itself
   * (the counter lives in `product_sku_settings`, server-side only); everything else the pattern
   * can produce is pure string substitution the client already has what it needs for.
   */
  const [skuNextSequence, setSkuNextSequence] = useState<number | null>(null)
  const skuPreviewFetched = useRef(false)
  useEffect(() => {
    if (isEdit || !skuAutoGenerated || skuPreviewFetched.current) return
    skuPreviewFetched.current = true
    productsApi
      .previewSku()
      .then((preview) => setSkuNextSequence(preview.nextSequence))
      .catch(() => {
        // Best-effort. The field stays blank until save, which still succeeds — the server
        // generates the real value itself regardless of what this preview showed.
      })
  }, [isEdit, skuAutoGenerated])

  /**
   * Re-rendered locally, live, from the pattern (`GET /api/products/sku-settings`, already
   * fetched above) and the once-fetched `nextSequence` — no network call as the name changes.
   * This is what fixes the create form showing a blank `{NAME:N}` part until save: the previous
   * version only asked the server for a preview once, before anything was typed, and never
   * updated it. Purely a display value — `save` below never reads it, and the server ignores
   * whatever the (hidden, unused-when-auto-generated) `sku` form field carries regardless.
   */
  const previewSkuDisplay =
    skuNextSequence != null ? renderSku(skuSettings?.pattern ?? '', skuNextSequence, watch('name')) : null

  /**
   * Which product this form has already been filled from.
   *
   * The reset below now reads `unitOfMeasureOptions` as well as `product`, because §9.1's
   * low-stock figure arrives from the server in STOCK UNITS and has to be divided back into
   * packs before it can go into a field that now counts packs. Two inputs means the effect can
   * fire twice — once before the unit list has landed, once after — and a second `reset()` would
   * silently discard whatever the user had typed in between. So it runs once per product id.
   *
   * The single run is safe even when it happens before the list arrives: a pack's conversion
   * factor IS `packagingSize` (contract §2.1 step 2), carried on the product itself. The fetched
   * list only supplies the pack's LABEL, which nothing here reads.
   */
  const filledFromProductId = useRef<string | null>(null)

  useEffect(() => {
    const product = source
    if (!product) return
    if (filledFromProductId.current === product.id) return
    filledFromProductId.current = product.id
    const copying = !isEdit

    // §9.1: `low_stock_alert_at` counts packs whenever the row declares one. Storage did not
    // change — the server still holds it in stock units — so an edit divides on the way in and
    // `save` multiplies on the way back out. `defaultUnitOption` is the pack when there is one
    // and the stock unit otherwise (§2.1), which is exactly §9.1's "whenever the row declares
    // one"; with no pack the factor is 1 and this is the identity it always was.
    const savedEntryOption = defaultUnitOption(unitOptionsForProduct(product, unitOfMeasureOptions))
    const savedLowStock =
      product.lowStockThreshold != null ? fromBaseQuantity(product.lowStockThreshold, savedEntryOption) : null

    // §15: the Contains text is an input to two fields rather than a field of its own, so it is
    // seeded here from the same product the form is reset from. `packContentsText` renders the
    // stored pair back into the one string the user typed — "50 kg" — never the "12 x 750" form,
    // because only the product of those factors is stored.
    // Just the amount: the unit is the Stock unit picker's, shown at the end of the box (owner, 2026-12-16).
    setContainsText(product.packagingUnit && product.packagingSize != null ? String(product.packagingSize) : '')
    setRoughCost(product.estimatedCost != null ? String(product.estimatedCost) : '')
    setProductBranches({ all: product.forAllBranches !== false, ids: product.forBranchIds ?? [] })
    setGroupId(product.groupId ?? '')
    setOnCatalogue(product.onCatalogue !== false)
    if (copying) {
      setBranchesTouched(true)
      setMadeHereChoice(product.madeHere === true)
    }
    reset({
      name: product.name,
      sku: copying ? '' : product.sku,
      description: product.description ?? '',
      brand: product.brand ?? '',
      unitOfMeasure: product.unitOfMeasure ?? '',
      packagingUnit: product.packagingUnit ?? '',
      packagingSize: product.packagingSize != null ? String(product.packagingSize) : '',
      // A company's price fills in as it was typed ("5,000" per carton, V47), with its unit picked
      // below; a marketplace seller's is the per-stock-unit price, as it always was.
      unitPrice:
        !requiresSellingPrice && product.unitPriceEntered != null
          ? String(product.unitPriceEntered)
          : product.unitPrice != null
            ? String(product.unitPrice)
            : '',
      lowStockThreshold: savedLowStock != null ? String(savedLowStock) : '',
      // The "First supplier" block only ever applies at creation — an existing product's
      // suppliers live on the Suppliers tab, not here — so an edit always resets these to blank.
      initialVendorId: '',
      initialVendorCost: '',
      initialVendorQuantity: '',
      categoryId: product.categoryId ?? '',
    })
    setPriceUnitCode(!requiresSellingPrice ? (product.unitPriceEnteredUnit ?? null) : null)
    setUnits(unitsDraftFrom(product))
    setSellInDraft(sellInDraftFrom(product.sellIn, productsOwnUnits(unitOptionsForProduct(product, unitOfMeasureOptions))))
    setUnitPriceTexts(priceTexts(product.unitPrices))
    setBranchUnitTexts(Object.fromEntries((product.branchPrices ?? []).map((price) => [price.priceListId, priceTexts(price.unitPrices)])))
    // Each set of branch prices' own price, as typed when it was typed per the main price's unit.
    const own: Record<string, string> = {}
    for (const price of product.branchPrices ?? []) {
      own[price.priceListId] =
        price.unitPriceEntered != null && price.unitPriceEnteredUnit === (product.unitPriceEnteredUnit ?? null)
          ? String(price.unitPriceEntered)
          : String(price.unitPrice)
    }
    setBranchPriceValues(own)
  }, [source, isEdit, reset, unitOfMeasureOptions, baseOptions, requiresSellingPrice])

  /**
   * Live values for the pack group's self-explaining copy. Read through `watch` rather than
   * `getValues` so the "50 kg per bag" suffix and the summary sentence update as the selects
   * change — plan §6.1's whole point is that the relationship between these three fields is
   * stated while it is being configured, not recalled later at the point of entry.
   */
  const watchedStockUnitCode = watch('unitOfMeasure')
  // "Choose what it's counted in" goes as soon as one is chosen.
  useEffect(() => {
    if (watchedStockUnitCode) clearErrors('unitOfMeasure')
  }, [watchedStockUnitCode, clearErrors])
  // The stock-unit box is drawn before the unit list arrives, so it can't show Piece yet: shown again once it can.
  useEffect(() => {
    const current = getValues('unitOfMeasure')
    if (!isEdit && current && baseOptions.some((option) => option.code === current)) setValue('unitOfMeasure', current)
  }, [isEdit, baseOptions, getValues, setValue])
  const watchedPackCode = watch('packagingUnit')
  const watchedUnitsPerPack = watch('packagingSize')

  // `resolveUnitSymbol` turns "KG" into "kg" — the short form these sentences repeat several
  // times over, per contract §2.1 step 1, taken from the server's own `symbol` field. Null (not
  // "units") when nothing is chosen yet, so the copy below can stay silent rather than assert
  // something about a unit that isn't set.
  const stockUnitLabel = watchedStockUnitCode ? resolveUnitSymbol(watchedStockUnitCode, baseOptions) : null
  const packLabel = watchedPackCode
    ? (packagingOptions.find((option) => option.code === watchedPackCode)?.label ?? watchedPackCode)
    : null
  const unitsPerPackNumber = watchedUnitsPerPack ? Number(watchedUnitsPerPack) : null
  /** "bag", for "One bag contains". */
  const packNoun = packLabel ? (/^[A-Z][a-z]/.test(packLabel) ? packLabel.charAt(0).toLowerCase() + packLabel.slice(1) : packLabel) : null
  const packHint = unitsPerPackHint(unitsPerPackNumber, stockUnitLabel, packLabel)
  // PACK_ENTRY_REDESIGN.md §6.3 — reads the LIVE stock unit, so the echo re-states itself the
  // moment the picker changes: the point is to be true of the product being edited right now,
  // not of an example product in a static hint.
  const echoLines = packEchoLines(packLabel, unitsPerPackNumber, stockUnitLabel)

  /**
   * §15's single field. `containsText` is what the user is typing; `unitOfMeasure` and
   * `packagingSize` are derived from it on every keystroke, so the form state the payload is built
   * from stays exactly what it always was and nothing downstream had to change.
   *
   * Seeded from the loaded product rather than kept in the form schema: it is an INPUT to two
   * fields, not a field of its own, and adding it to the schema would make it a third thing that
   * can disagree with the two it feeds.
   */
  const [containsText, setContainsText] = useState('')

  /**
   * A new product's typing, kept on the phone (A5). Create only: editing is online-only, and a
   * draft of an edit could later overwrite another phone's changes. The photo is not kept — a file
   * picked from the device cannot be stored with the draft — and the restore note says so.
   */
  const online = useOnlineStatus()
  // Not while copying a product: the copy is the starting point, and a draft offered over it would confuse.
  const draft = useDraft<ProductDraft>('product:new', !isEdit && !likeId)
  const [restoredDraft, setRestoredDraft] = useState(false)
  /** A draft for a different product than the name just typed into search: offered, not applied. */
  const [offeredDraft, setOfferedDraft] = useState<ProductDraft | null>(null)
  const [formVersion, setFormVersion] = useState(0)
  /** Only the person's own typing starts a draft — not the name carried over from search. */
  const typedSomething = useRef(false)

  function applyDraft(saved: ProductDraft) {
    typedSomething.current = true
    reset(saved.values)
    setContainsText(saved.containsText)
    setSkuUnlocked(saved.skuUnlocked)
    setMadeHereChoice(saved.madeHere === true)
    setRoughCost(saved.roughCost ?? '')
    setMadeWith(saved.madeWith ?? EMPTY_MADE_WITH)
    if (saved.branches) {
      setBranchesTouched(true)
      setProductBranches(saved.branches)
    }
    if (saved.units) setUnits(saved.units)
    if (saved.suppliers) setSupplierDrafts(saved.suppliers)
    if (saved.branchPrices) setBranchPriceValues(saved.branchPrices)
    if (saved.priceUnit !== undefined) setPriceUnitCode(saved.priceUnit)
    if (saved.sellIn) setSellInDraft(saved.sellIn)
    if (saved.unitPrices) setUnitPriceTexts(saved.unitPrices)
    if (saved.branchUnitPrices) setBranchUnitTexts(saved.branchUnitPrices)
    setRestoredDraft(true)
    setOfferedDraft(null)
  }

  const { initial: initialDraft, save: saveDraftNow } = draft
  useEffect(() => {
    if (!initialDraft) return
    const nameFromSearch = (location.state?.name as string | undefined)?.trim()
    if (nameFromSearch && nameFromSearch.toLowerCase() !== initialDraft.value.values.name.trim().toLowerCase()) {
      setOfferedDraft(initialDraft.value)
    } else {
      applyDraft(initialDraft.value)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialDraft])

  useEffect(() => {
    const subscription = watch((_values, { type }) => {
      if (type === 'change') typedSomething.current = true
      setFormVersion((version) => version + 1)
    })
    return () => subscription.unsubscribe()
  }, [watch])

  useEffect(() => {
    if (isEdit || initialDraft === undefined || offeredDraft || !typedSomething.current) return
    const values = getValues()
    if (!values.name?.trim() && !containsText.trim()) return
    saveDraftNow({
      values,
      containsText,
      skuUnlocked,
      madeHere: madeHereChoice,
      roughCost,
      madeWith,
      ...(branchesTouched ? { branches: productBranches } : {}),
      units,
      suppliers: supplierDrafts,
      branchPrices: branchPriceValues,
      priceUnit: priceUnitCode,
      sellIn: sellInDraft,
      unitPrices: unitPriceTexts,
      branchUnitPrices: branchUnitTexts,
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    formVersion,
    containsText,
    skuUnlocked,
    initialDraft,
    offeredDraft,
    madeHereChoice,
    roughCost,
    madeWith,
    productBranches,
    units,
    supplierDrafts,
    branchPriceValues,
    priceUnitCode,
    sellInDraft,
    unitPriceTexts,
    branchUnitTexts,
  ])

  /** "Start blank" after starting from another product: the empty form again. */
  function startBlank() {
    filledFromProductId.current = null
    navigate('/app/products/new', { replace: true })
    discardDraft()
  }

  function discardDraft() {
    void draft.clear()
    typedSomething.current = false
    setRestoredDraft(false)
    setOfferedDraft(null)
    reset({ ...productFormDefaults(), unitOfMeasure: 'PIECE', name: location.state?.name ?? '' })
    setContainsText('')
    setSkuUnlocked(false)
    setMadeHereChoice(false)
    setRoughCost('')
    setMadeWith(EMPTY_MADE_WITH)
    setBranchesTouched(false)
    setUnits(unitsDraftFrom(null))
    setSupplierDrafts([])
    setBranchPriceValues({})
    setPriceUnitCode(null)
    setSellInDraft(SELL_IN_UNTOUCHED)
    setUnitPriceTexts({})
    setBranchUnitTexts({})
  }

  const [containsError, setContainsError] = useState<string | null>(null)
  const packRegister = register('packagingUnit')

  /**
   * Contains, with a pack chosen. The unit is the Stock unit picked above (owner, 2026-12-16: choosing Piece and then
   * typing "piece" again was easy to forget, even in a demo), so "50" or "12 x 750" is enough. A unit typed anyway
   * ("50 kg", "12 x 750 ml", as the spreadsheet takes it) still works and sets the picker, unless stock has moved.
   */
  const onContainsChange = (next: string) => {
    typedSomething.current = true
    setContainsText(next)
    if (!next.trim()) {
      setContainsError(null)
      setValue('packagingSize', '', { shouldDirty: true })
      return
    }
    const amount = parsePackAmount(next)
    if (amount != null) {
      if (!watchedStockUnitCode) {
        setContainsError('Choose the stock unit above first.')
        return
      }
      setContainsError(null)
      setValue('packagingSize', String(amount), { shouldDirty: true })
      return
    }
    const parsed = parsePackContents(next, baseOptions)
    if (!parsed || parsed.packSize == null) {
      setContainsError(containsHelp)
      return
    }
    if (stockUnitLocked && parsed.unitCode !== watchedStockUnitCode) {
      setContainsError(`This product is counted in ${stockUnitLabel ?? 'its stock unit'}. Type the amount in ${stockUnitLabel ?? 'that unit'}.`)
      return
    }
    setContainsError(null)
    if (!stockUnitLocked) setValue('unitOfMeasure', parsed.unitCode, { shouldDirty: true })
    setValue('packagingSize', String(parsed.packSize), { shouldDirty: true })
  }

  /** Once the unit typed has gone to the picker, the box keeps just the amount, so it never reads "50 kg kg". */
  const onContainsBlur = () => {
    if (containsError || parsePackAmount(containsText) != null) return
    const amount = packAmountPart(containsText)
    if (amount) setContainsText(amount)
  }

  const containsHelp = `How much is in one ${packNoun ?? 'pack'}, like “50”. Smaller ones inside? “12 x 4” means 12 of 4${
    stockUnitLabel ? ` ${stockUnitLabel}` : ''
  } each.`

  /**
   * The unit every quantity on this form is counted in — `UNIT_UX_CONTRACT.md` §9.1.
   *
   * This is the amendment's whole substance on this screen. `opening_stock` and
   * `low_stock_alert_at` count **packs whenever the row declares one, and stock units when it
   * does not**; no field asks which, because the three fields above already answered it. Built
   * from the LIVE form values rather than from the saved product, so choosing Bag/50 re-labels
   * both quantity fields the moment it is chosen, on a create where there is no saved product to
   * read at all.
   *
   * §9.3's receiving default, in one line: `defaultUnitOption` is the pack when there is one
   * (`isDefault`, §2.1), else the stock unit — and catalog opening stock sits on the receiving
   * side of that split, with deliveries and invoices, not the issuing side. `null` until a stock
   * unit is chosen: before then a quantity has no unit to be in and the fields say nothing rather
   * than guessing "units".
   *
   * <h2>Decimals</h2>
   * §9.1 is explicit that **both** these quantities accept them: "thirty kegs and a half-full one
   * is a real shelf, and an integer count of packs cannot say it." `inputMode` is decimal on both
   * fields, `toStockUnits` rounds at §3.1's HALF_UP scale 0 on the way out, and `productFormSchema`
   * now refines `lowStockThreshold` / `initialVendorQuantity` as non-negative / positive NUMBERS
   * (the integer rules were closed by the stock-modal module, which owns `schemas.ts` per §0).
   * That also unblocked editing an existing product whose stored threshold does not divide evenly
   * by its pack — 1,010 kg against a 50 kg bag fills in here as "20.2", which the old integer rule
   * then refused to save back.
   */
  const quantityOption: UnitOption | null = watchedStockUnitCode
    ? defaultUnitOption(
        unitOptionsForProduct(
          {
            unitOfMeasure: watchedStockUnitCode,
            packagingUnit: watchedPackCode,
            packagingSize: unitsPerPackNumber,
          },
          unitOfMeasureOptions,
        ),
      )
    : null
  // The live set, for the Units section: the product's own pack to start in, and the standard units (g, t) that
  // need no setting up.
  const liveUnitSet = watchedStockUnitCode
    ? unitOptionsForProduct(
        { unitOfMeasure: watchedStockUnitCode, packagingUnit: watchedPackCode, packagingSize: unitsPerPackNumber },
        unitOfMeasureOptions,
      )
    : []
  const livePackOption = liveUnitSet.find((option) => option.isPack) ?? null
  const standardUnits = liveUnitSet.filter((option) => !option.isStockUnit && !option.isPack && !option.isMeasure).map((option) => option.label)
  // Standard units of another kind, each needing its conversion on this product: L for oil kept in kg.
  const stockCategory = unitOfMeasureOptions.find((option) => option.code === watchedStockUnitCode)?.category
  const otherKinds = ['KG', 'G', 'LITER', 'ML', 'PIECE']
    .map((code) => unitOfMeasureOptions.find((option) => option.code === code))
    .filter((option): option is NonNullable<typeof option> => option != null && option.category !== stockCategory)
    .map((option) => (option.code === 'PIECE' ? 'Piece' : resolveUnitSymbol(option.code, unitOfMeasureOptions)))
  /** True when the quantity fields are counting packs, i.e. when a conversion is happening at all. */
  const countsInPacks = quantityOption != null && !quantityOption.isStockUnit
  /** Whether the opening-stock field is on this render at all — it lives in the create-only,
   *  VIEW_VENDORS-gated "First supplier" block, so an edit has only the alert level to talk about. */
  const showOpeningStock = !isEdit && canViewVendors

  const watchedOpeningStock = watch('initialVendorQuantity')
  const watchedLowStock = watch('lowStockThreshold')
  const watchedUnitPrice = watch('unitPrice')

  /**
   * A company's selling price (`SELLING_PRICE_PLAN.md` §6.4): typed per the stock unit or the pack,
   * whichever the shop prices in, and stated back in the other - never a bare figure. The profit
   * line appears once a cost is known, in naira only: "16%" reads as markup to a trader and margin
   * to a report, and the same ₦800 is both.
   */
  const priceOptions: UnitOption[] = watchedStockUnitCode
    ? productsOwnUnits(
        unitOptionsForProduct(
          {
            unitOfMeasure: watchedStockUnitCode,
            packagingUnit: watchedPackCode,
            packagingSize: unitsPerPackNumber,
            // Its own units as typed on the Units step (V123): a Portion can be priced and sold.
            measures: (isEdit ? product?.madeHere === true : sellsMadeHere && madeHereChoice)
              ? []
              : units.measures
                  .filter((measure) => !measure.hidden && measure.name.trim() !== '' && Number(measure.size) > 0)
                  .map((measure) => ({ name: measure.name.trim(), size: Number(measure.size) })),
          },
          unitOfMeasureOptions,
        ),
      )
    : []
  const priceOption: UnitOption | null =
    priceOptions.find((option) => !option.isStockUnit && option.code === priceUnitCode) ??
    priceOptions.find((option) => option.isStockUnit) ??
    null
  const pricePerPack = priceOption != null && !priceOption.isStockUnit
  // Sell in (V123): with two or more units, a chip for each and a price box for each one sold; the main price is one
  // of them - the unit `priceUnitCode` names. A marketplace seller's price stays per stock unit.
  const sellInMode = !requiresSellingPrice && priceOptions.length > 1
  const mainKey = priceOption ? keyOf(priceOption) : ''
  const sold = soldOptions(sellInDraft, priceOptions, mainKey)

  /** The main price moves to `target` (its unit was turned off): its box keeps its own price, else the worked-out one. */
  function moveMainTo(target: UnitOption | undefined) {
    if (!target || !priceOption) return
    const key = keyOf(target)
    const carry = (own: string | undefined, mainText: string | undefined) => {
      if ((own ?? '').trim() !== '') return own as string
      const guess = workedOut(typedMoney(mainText), priceOption, target)
      return guess == null ? '' : String(guess)
    }
    setValue('unitPrice', carry(unitPriceTexts[key], getValues('unitPrice')))
    setUnitPriceTexts(({ [key]: _gone, ...rest }) => rest)
    setBranchPriceValues((current) =>
      Object.fromEntries(Object.entries(current).map(([listId, text]) => [listId, carry(branchUnitTexts[listId]?.[key], text)])),
    )
    setBranchUnitTexts((current) =>
      Object.fromEntries(Object.entries(current).map(([listId, texts]) => [listId, Object.fromEntries(Object.entries(texts).filter(([other]) => other !== key))])),
    )
    setPriceUnitCode(target.isStockUnit ? null : target.code)
  }

  function toggleSellIn(option: UnitOption) {
    typedSomething.current = true
    const key = keyOf(option)
    const off = sellInDraft.off.includes(key) ? sellInDraft.off.filter((other) => other !== key) : [...sellInDraft.off, key]
    const next = { ...sellInDraft, off }
    setSellInDraft(next)
    if (key === mainKey && off.includes(key)) moveMainTo(soldOptions(next, priceOptions, mainKey)[0])
  }

  // The main price's unit always has a box: a product whose list leaves it out starts at its first unit sold.
  const mainUnsold = sellInMode && sold.length > 0 && !sold.some((option) => keyOf(option) === mainKey)
  useEffect(() => {
    if (mainUnsold) moveMainTo(sold[0])
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mainUnsold])
  const typedPrice = Number(watchedUnitPrice)
  const priceTyped = watchedUnitPrice.trim() !== '' && Number.isFinite(typedPrice) && typedPrice > 0
  const priceUnitWord = priceOption == null ? null : pricePerPack ? unitNoun(priceOption) : stockUnitLabel
  const otherPackOption = priceOptions.find((option) => !option.isStockUnit) ?? null
  const priceConversion = !priceTyped || priceOption == null
    ? null
    : pricePerPack
      ? stockUnitLabel && `${formatMoney(typedPrice / priceOption.factorToStockUnit)} a ${stockUnitLabel}`
      : otherPackOption && `${formatMoney(typedPrice * otherPackOption.factorToStockUnit)} a ${unitNoun(otherPackOption)}`
  /** What one stock unit costs: the product's average on an edit, the first delivery's price on a create. */
  const draftLinks = supplierLinks(supplierDrafts, livePackOption)
  const pricedLinks = 'links' in draftLinks ? draftLinks.links.filter((link) => link.cost != null) : []
  const costPerStockUnit: number | null = isEdit
    ? (product?.costPrice ?? null)
    : ((pricedLinks.find((link) => link.companyVendorId === watch('initialVendorId')) ?? pricedLinks[0])?.cost ?? null)
  const profitPerPriceUnit =
    priceTyped && costPerStockUnit != null && priceOption != null
      ? typedPrice - costPerStockUnit * (pricePerPack ? priceOption.factorToStockUnit : 1)
      : null

  /**
   * "= 1,600 kg" under a field reading "32", in bags.
   *
   * Not decoration. This is the same number the ledger will hold, converted with the same helper
   * and the same HALF_UP scale-0 rounding the server rounds with (§3.1), so what is on screen is
   * what is stored (§7.3) rather than an approximation of it. It is only worth printing when a
   * conversion is actually happening — "= 12 kg" under a field already labelled kg is noise, and
   * §9.1's static hint covers the no-pack case instead.
   */
  function baseQuantityEcho(typed: string): string | null {
    if (!countsInPacks || quantityOption == null || stockUnitLabel == null) return null
    const value = Number(typed)
    if (!typed || !Number.isFinite(value) || value <= 0) return null
    if (!convertsCleanly(value, quantityOption)) return null
    return formatQuantityEcho(toBaseQuantity(value, quantityOption), stockUnitLabel)
  }

  /**
   * The hint under a §9.1 quantity field: the live conversion once there is a number, and what
   * the field is counted in before there is one.
   *
   * Carried in the field's `hint` rather than in a paragraph beside it so it is wired into
   * `aria-describedby` — a conversion a screen reader cannot reach is a conversion half the
   * readers cannot check.
   */
  function quantityHint(typed: string): string | undefined {
    const echo = baseQuantityEcho(typed)
    if (echo) return echo
    if (quantityOption == null) return undefined
    if (!countsInPacks) return `${UNIT_COPY.COUNTED_IN} ${quantityOption.label}.`
    // "Counted in bags — 50 kg per bag." The second half is `unitsPerPackHint`'s own sentence,
    // reused rather than rebuilt, so the pack's arithmetic is stated one way in this whole form.
    const perPack = packHint ? ` — ${packHint}` : ''
    return `${UNIT_COPY.COUNTED_IN} ${pluraliseUnitNoun(unitNoun(quantityOption), 2)}${perPack}.`
  }

  /**
   * The stock unit is immutable once the product has any `StockMovement`
   * (MULTI_VENDOR_INVENTORY_DESIGN.md §5.3): it is the unit every historical quantity is
   * implicitly recorded in, so changing it later would silently reinterpret every past movement
   * rather than convert anything. The server enforces that; this form did not, so the field
   * offered a choice it would then reject — a control that looks available and is not is a worse
   * failure than one that explains itself, and Odoo locks its product UoM the same way (and for
   * the same reason) once stock moves exist.
   *
   * One extra request, on the edit route only — `useStockHistory` no-ops without a product id.
   * "Unknown" (a failed or still-loading fetch) deliberately falls to UNLOCKED: a false lock would
   * strand someone who legitimately needs to set a unit, whereas a false unlock still hits the
   * server's own rule and produces an attributed error. Degrade toward the user's freedom, not
   * away from it.
   */
  const { data: stockHistory } = useStockHistory(isEdit ? id : undefined, 0, { requireFresh: true })
  const stockUnitLocked = isEdit && (stockHistory?.totalElements ?? 0) > 0

  function handleImageFileSelect(selected: File | null) {
    setImageFile(selected)
    if (selected) setRemoveImage(false)
  }

  /**
   * Which identity fields this save actually changes, by the same comparison the server makes
   * — a value resent unchanged is not an edit, so retyping a name identically must not warn.
   * The photo is compared by intent rather than by value: a new file or an explicit removal is
   * a change, and there is nothing on the client to diff a File against a URL.
   */
  function changedIdentityLabels(values: ProductFormValues): string[] {
    if (!product) return []
    const changed = IDENTITY_FIELDS.filter(({ field }) => {
      // `?? ''` throughout: the API omits null fields entirely, so an unset brand arrives as
      // undefined and comparing it to the form's '' would report a change on every save.
      const before = product[field] ?? ''
      return String(values[field] ?? '').trim() !== String(before).trim()
    }).map(({ label }) => label)

    if (imageFile || removeImage) changed.push('Photo')
    return changed
  }

  /**
   * Whether brand needs its own request.
   *
   * On an edit, only when it actually moved — the route re-triggers review on a real brand
   * change and a needless call is a needless round trip. On a create there is no "before", so
   * it is sent whenever the vendor typed something.
   *
   * <p>Used to also cover `unitOfMeasure`, back when both travelled through this route. That
   * field now goes to `/api/products` in the SAME request as everything else (see
   * `toProductPayload`), so this only has one field left to ask about.
   */
  function brandChanged(values: ProductFormValues): boolean {
    if (!isEdit) return values.brand.length > 0
    if (!product) return false
    return values.brand.trim() !== (product.brand ?? '').trim()
  }

  /**
   * The second request, and the reason there has to be one.
   *
   * `/api/products` has never accepted brand; the seller's marketplace-details route is the
   * only thing that writes it, and it needs a product id, which on a create does not exist
   * until the first request has returned. So the order is fixed: save the product, then set
   * its brand.
   *
   * <p>The failure is handled rather than propagated, because the product IS saved by the time
   * this runs and throwing here would show a red error over a successful save and send the
   * vendor round again to create a duplicate. A vendor whose brand did not stick is told
   * exactly that, and can fix it by editing — which is a far smaller problem than the one a
   * rollback would invent.
   *
   * @returns null on success, or a sentence to append to the success toast.
   */
  async function saveBrand(productId: string, values: ProductFormValues): Promise<string | null> {
    try {
      await vendorCatalogueApi.updateMarketplaceDetails(productId, toVendorMarketplaceDetailsPayload(values))
      return null
    } catch (err) {
      return isAppError(err)
        ? `but the brand could not be saved (${err.message}) — edit the product to try again.`
        : 'but the brand could not be saved — edit the product to try again.'
    }
  }

  /**
   * A number the user typed in packs, in the stock units the wire carries — `UNIT_UX_CONTRACT.md`
   * §9.1's "converted to stock units and rounded HALF_UP at scale 0 on the way in, exactly as
   * §3.1 rounds every other quantity".
   *
   * <h2>Why the conversion happens here and not in `schemas.ts`</h2>
   * `toProductPayload` / `toInitialVendorPayload` are pure functions of the form values and know
   * nothing about the fetched unit list, so they cannot resolve a pack's factor. Rather than
   * thread the unit set through them — they belong to another module (contract §0's ownership
   * map puts `schemas.ts` with the stock modals) — the payload is built as it always was and the
   * two §9.1 quantities are overridden on top of it. One place, both fields, next to the request
   * they ride on.
   *
   * Returns `undefined` for a blank field, never `0`: an omitted `lowStockThreshold` means "no
   * alert", and sending zero would mean "alert me when it hits nothing".
   */
  function toStockUnits(typed: string): number | undefined {
    if (!typed) return undefined
    const value = Number(typed)
    if (!Number.isFinite(value)) return undefined
    // No pack configured ⇒ factor 1 ⇒ the number is already in stock units, which is precisely
    // the behaviour every caller had before this amendment (§7.8).
    return quantityOption ? toBaseQuantity(value, quantityOption) : value
  }

  /**
   * A company's price goes with the unit it was typed per, and a blank one on an edit takes the
   * price off (the product is no longer sold). A marketplace seller's price is untouched: per
   * stock unit, never cleared - its form has no such choice.
   */
  function companyPriceFields(values: ProductFormValues): {
    unitPrice?: number
    unitPriceUnit?: string
    clearUnitPrice?: boolean
    sellIn?: string[]
    unitPrices?: Record<string, number>
  } {
    if (!showsSellingPrice || requiresSellingPrice) return {}
    if (sellInMode) return sellInFields(values)
    if (pricesByBranch) return pricePerPack && priceOption ? { unitPriceUnit: priceOption.code } : {}
    if (values.unitPrice.trim() === '') return isEdit && product?.unitPrice != null ? { clearUnitPrice: true } : {}
    return pricePerPack && priceOption ? { unitPriceUnit: priceOption.code } : {}
  }

  /**
   * Sell in (V123): the units it is sold in, and its prices. The main price is the main unit's box; left blank with
   * another box typed, the first typed one becomes the main price, so a price typed only per portion still sells.
   */
  function sellInFields(values: ProductFormValues): ReturnType<typeof companyPriceFields> {
    const sellIn = sellInList(sellInDraft, sold)
    if (pricesByBranch) return { sellIn, ...(pricePerPack && priceOption ? { unitPriceUnit: priceOption.code } : {}) }
    let main = priceOption
    let mainPrice = typedMoney(values.unitPrice)
    if (mainPrice == null) {
      const first = sold.find((option) => typedMoney(unitPriceTexts[keyOf(option)]) != null)
      if (first) {
        main = first
        mainPrice = typedMoney(unitPriceTexts[keyOf(first)])
      }
    }
    if (mainPrice == null || main == null) {
      return { sellIn, unitPrices: {}, ...(isEdit && product?.unitPrice != null ? { clearUnitPrice: true } : {}) }
    }
    const texts = main === priceOption ? unitPriceTexts : { ...unitPriceTexts, [keyOf(main)]: '' }
    return {
      sellIn,
      unitPrice: mainPrice,
      unitPriceUnit: main.isStockUnit ? undefined : main.code,
      unitPrices: unitPricesOut(texts, sold, keyOf(main)),
    }
  }

  /**
   * The price "Made with" works profit out from (owner, 2026-11-21): with branch prices on, the box of the branch being
   * worked at, else the first box with a price, naming where; otherwise the one price.
   */
  const madeWithPrice = (() => {
    const number = (typed: string | undefined) => {
      const clean = (typed ?? '').replace(/,/g, '').trim()
      return clean !== '' && Number(clean) >= 0 ? Number(clean) : null
    }
    if (!pricesByBranch) return { price: number(watch('unitPrice')), where: undefined }
    const here = priceGroups.find((group) => group.branches.some((branch) => branch.id === branchPricing.workingId))
    const group = here && number(branchPriceValues[here.listId as string]) != null
      ? here
      : priceGroups.find((candidate) => number(branchPriceValues[candidate.listId as string]) != null)
    if (!group) return null
    const names = group.branches.filter((branch) => productIsFor(branch.id)).map((branch) => branch.name)
    return { price: number(branchPriceValues[group.listId as string]), where: priceGroups.length > 1 ? names.join(', ') : undefined }
  })()

  /** V107: the boxes for branches with their own prices - one branch of each set is enough, the set is shared. */
  function branchPriceFields(): { branchPrices?: { branchId: string; price: number | null; unitPrices?: Record<string, number> }[] } {
    if (!branchPricing.on || !canChangePrices || !showsSellingPrice || requiresSellingPrice || priceGroups.length === 0) return {}
    return {
      branchPrices: priceGroups.map((group) => {
        const typed = (branchPriceValues[group.listId as string] ?? '').replace(/,/g, '').trim()
        const price = typed === '' ? null : Number(typed)
        // Sell in (V123): its other units' prices there, the whole set, so one cleared goes.
        const unitPrices = sellInMode && price != null ? unitPricesOut(branchUnitTexts[group.listId as string] ?? {}, sold, mainKey) : undefined
        return { branchId: group.branches[0].id, price, ...(unitPrices ? { unitPrices } : {}) }
      }),
    }
  }

  async function save(values: ProductFormValues) {
    setFormError(null)
    setSectionProblem(null)
    // The product's own units go with the rest (UNITS_PLAN.md Part 1); one still being typed is said here.
    // A made-here item: whatever was typed under "Kept in stock" (units, suppliers) is neither checked nor sent - the
    // two kinds never mix (owner, 2026-11-17).
    const unitFields = unitsPayload(units, { stockUnitCode: watchedStockUnitCode ?? '', packOption: livePackOption })
    if (!madeHere && 'problem' in unitFields) {
      setSectionProblem({ step: 'units', message: unitFields.problem })
      setStep('units')
      return
    }
    try {
      const willReview = isVendor && isEdit && changedIdentityLabels(values).length > 0
      // §9.1 — both catalog quantities count packs when the row declares one. The wire is
      // unchanged and still carries stock units, so the conversion happens on this side of the
      // request rather than becoming a new field on it.
      const lowStockThreshold = toStockUnits(values.lowStockThreshold)
      const links = madeHere ? { links: [] } : supplierLinks(supplierDrafts, livePackOption)
      // The copied product's photo, unless another was picked or it was taken off.
      const copiedPhoto = likeId && !imageFile && !removeImage && likeProduct?.imageUrl ? { photoFromProductId: likeId } : {}
      // Its group: set on a new one; on an edit, changed or taken out, and left alone while Groups is off.
      const groupFields = {
        ...(!groupsOn ? {} : groupId ? { groupId } : isEdit && product?.groupId != null ? { clearGroup: true } : {}),
        ...(sharingOn ? { onCatalogue } : {}),
      }
      if ('problem' in links) {
        setSectionProblem({ step: 'suppliers', message: links.problem })
        setStep('suppliers')
        return
      }
      const openingQuantity = toStockUnits(values.initialVendorQuantity)
      const saved =
        isEdit && id
          ? await productsApi.update(
              id,
              {
                ...toProductUpdatePayload(values, product?.categoryId),
                ...groupFields,
                ...companyPriceFields(values),
                ...branchPriceFields(),
                ...(pricesByBranch ? { unitPrice: undefined } : {}),
                ...(madeHere ? {} : unitFields),
                ...(madeHere ? {} : { lowStockThreshold }),
                ...(madeHere
                  ? roughCost.trim() === ''
                    ? { clearEstimatedCost: true }
                    : { estimatedCost: Number(roughCost) }
                  : {}),
                ...branchFields,
                removeImage: removeImage || undefined,
              },
              imageFile,
            )
          : // The "First supplier" block (§7.1) rides in the SAME create request as everything
            // else — one atomic write for the product, its first ProductVendor row, and the
            // opening stock-in, rather than a create followed by a second stock-in call the
            // user could abandon halfway through. `toInitialVendorPayload` returns undefined
            // when the block was left blank, so this is a no-op for a product created with no
            // supplier or stock yet.
            madeHere
            ? // Made here (V90): name, category, photo, price and a rough cost - nothing about stock.
              await productsApi.create(
                {
                  ...toProductPayload(values),
                  ...companyPriceFields(values),
                ...branchPriceFields(),
                ...(pricesByBranch ? { unitPrice: undefined } : {}),
                  unitOfMeasure: undefined,
                  packagingUnit: undefined,
                  packagingSize: undefined,
                  lowStockThreshold: undefined,
                  madeHere: true,
                  ...(roughCost.trim() !== '' && Number.isFinite(Number(roughCost)) ? { estimatedCost: Number(roughCost) } : {}),
                  ...branchFields,
                  ...copiedPhoto,
                  ...groupFields,
                },
                imageFile,
              )
            : await productsApi.create(
              {
                ...toProductPayload(values),
                ...companyPriceFields(values),
                ...branchPriceFields(),
                ...(pricesByBranch ? { unitPrice: undefined } : {}),
                ...branchFields,
                ...('measures' in unitFields && unitFields.measures.length > 0 ? unitFields : {}),
                lowStockThreshold,
                // Its suppliers, several at once, and the stock on the shelf now - one atomic write (2026-11-10).
                ...(links.links.length > 0 ? { suppliers: links.links } : {}),
                ...(openingQuantity != null && openingQuantity > 0
                  ? { openingStock: { quantity: openingQuantity, companyVendorId: values.initialVendorId || undefined } }
                  : {}),
                ...copiedPhoto,
                ...groupFields,
              },
              imageFile,
            )

      // An edit's new supplier cards, each linked once the product is saved; one that fails is said, the rest stand.
      let suppliersWarning: string | null = null
      if (isEdit && links.links.length > 0) {
        for (const link of links.links) {
          try {
            await productVendorsApi.link(saved.id, link)
          } catch (err) {
            suppliersWarning = isAppError(err) ? err.message : 'a supplier could not be added.'
          }
        }
        void queryClient.invalidateQueries({ queryKey: queryKeys.products.vendors(saved.id) })
      }

      // "Made with" (V95): after the product, which it belongs to. A refusal leaves the product saved and says so.
      let madeWithWarning: string | null = null
      if (madeHere && (isEdit ? madeWithLoaded : madeWith.ingredients.length > 0)) {
        try {
          await madeWithApi.set(saved.id, madeWithPayload(madeWith, branches, productBranches))
          void queryClient.invalidateQueries({ queryKey: ['made-with', saved.id] })
        } catch (error) {
          madeWithWarning = isAppError(error) ? error.message : 'its ingredients were not saved.'
        }
      }

      // Vendors only. ProcurePal's staff set brand on the admin catalogue screen, and an
      // ordinary buying company has no marketplace facets at all — the route would 403 them,
      // which is why the input is not rendered for either.
      const detailsWarning = isVendor && brandChanged(values) ? await saveBrand(saved.id, values) : null

      setPendingValues(null)
      // The saved product replaces any cached copy, and everything stock-related is refreshed: a
      // new product with opening stock changes the list, the low-stock count and the dashboard.
      syncProductIntoCache(queryClient, saved)
      void invalidateInventory(queryClient)

      if (madeWithWarning) {
        showToast(`Product saved, but ${madeWithWarning}`, 'error')
      } else if (detailsWarning) {
        showToast(`Product saved, ${detailsWarning}`, 'error')
      } else if (suppliersWarning) {
        showToast(`Product saved, but ${suppliersWarning}`, 'error')
      } else if (saved.warnings?.length) {
        showToast(`Product saved, but ${saved.warnings.join(' ')}`, 'success')
      } else if (willReview) {
        // Stated after the fact as well as before it: the listing has visibly changed state,
        // and a bare "Product updated." would leave a vendor to discover the rest from the
        // catalogue screen.
        showToast('Saved. This listing is back with us for review and will return to the storefront once approved.', 'success')
      } else if (isVendor && !isEdit) {
        showToast('Product created. It goes for a quick review before buyers can see it.', 'success')
      } else if (isMultiBranch && isEdit && priceChanged(product, saved)) {
        // One price for the company (MULTI_BRANCH_UX_PLAN.md §5.6): the toast says where it now applies.
        const price = listPriceText(saved, unitOfMeasureOptions)
        // With branches on their own prices (V107), the main price is only where no own price is used.
        const where = pricesByBranch ? null : `all ${branchCount} branches`
        showToast(price && where ? `Saved. ${price.replace(' / ', ' a ')} at ${where}.` : 'Product updated.', 'success')
      } else {
        showToast(isEdit ? 'Product updated.' : 'Product created.', 'success')
      }
      // A draft that was only offered belongs to a different product: it stays for later.
      if (!isEdit && !offeredDraft) await draft.finish()
      // The form isn't kept behind the product (owner, 2026-11-17): Back from the product goes where they came from -
      // Inventory - and a new product's page offers "Add another" instead.
      if (isEdit && (window.history.state?.idx ?? 0) > 0) navigate(-1)
      else navigate(`/app/products/${saved.id}`, { replace: true, state: isEdit ? undefined : { created: true } })
    } catch (err) {
      setPendingValues(null)
      if (!isAppError(err)) {
        setFormError('Something went wrong. Please try again.')
        return
      }

      if (err.status === 409) {
        setError('sku', { message: err.message })
        return
      }

      let mappedAny = false
      for (const fieldError of err.errors ?? []) {
        if (fieldError.field && KNOWN_FIELDS.has(fieldError.field as keyof ProductFormValues)) {
          setError(fieldError.field as keyof ProductFormValues, { message: fieldError.message })
          mappedAny = true
        }
      }
      if (mappedAny) return

      // Also where UnitPriceRequiredException, InvalidUnitOfMeasureException and
      // UnitOfMeasureAndCountRequiredTogetherException land if they ever reach the server
      // despite the client-side checks above (`onSubmit`'s vendor check, the schema's
      // superRefine pairing rule, and the <select> making an invalid code structurally
      // impossible from this UI). All three are plain `{message}` bodies with no `errors`
      // array, so `err.errors ?? []` above is empty, `mappedAny` stays false, and they fall
      // through to here as a general form error rather than being silently dropped.
      setFormError(err.message)
    }
  }

  /**
   * Validation runs first, then the confirmation — so a vendor is never asked to accept a
   * review they were going to fail validation for anyway.
   *
   * <p>Unit price's "required for a vendor" rule is enforced HERE rather than in
   * `productFormSchema`, because the schema has no way to know whether the caller is a vendor
   * — it is one static shape shared by both tenant kinds, and baking `isVendor` into it would
   * mean carrying a second schema instance just for this one field. This mirrors the server's
   * own `UnitPriceRequiredException`, which is why the message matches it exactly.
   */
  async function onSubmit(values: ProductFormValues) {
    if (isMultiBranch && !productBranches.all && productBranches.ids.length === 0) {
      setSectionProblem({ step: 'basics', message: 'Choose at least one branch it is for.' })
      setStep('basics')
      return
    }
    if (madeHere) {
      const problem = madeWithProblem(madeWith, branches, productBranches)
      if (problem) {
        setSectionProblem({ step: 'madeWith', message: problem })
        setStep('madeWith')
        return
      }
    }
    if (!isEdit && !values.unitOfMeasure && !madeHere) {
      setError('unitOfMeasure', { message: 'Choose what it’s counted in.' })
      setStep('units')
      return
    }
    if (requiresSellingPrice && values.unitPrice.trim().length === 0) {
      setError('unitPrice', { message: UNIT_PRICE_REQUIRED_MESSAGE })
      setStep('price')
      return
    }
    // A branch's own price (V107): a number, or blank for the main price.
    const badBranchPrice = priceGroups.find((group) => {
      const typed = (branchPriceValues[group.listId as string] ?? '').replace(/,/g, '').trim()
      return typed !== '' && !(Number(typed) >= 0)
    })
    // Sell in at a branch (V123): its other units' prices go with a main price there.
    const noMainThere = sellInMode
      ? priceGroups.find((group) => {
          const listId = group.listId as string
          return typedMoney(branchPriceValues[listId]) == null && Object.values(branchUnitTexts[listId] ?? {}).some((text) => typedMoney(text) != null)
        })
      : undefined
    if (!badBranchPrice && noMainThere && priceOption) {
      setSectionProblem({
        step: 'price',
        message: `Type the price per ${priceUnitWord ?? 'unit'} at ${noMainThere.branches[0].name} too: the other prices there go with it.`,
      })
      setStep('price')
      return
    }
    if (badBranchPrice) {
      setSectionProblem({
        step: 'price',
        message: `Type the price at ${badBranchPrice.branches[0].name} as a number, or leave it blank for the main price.`,
      })
      setStep('price')
      return
    }

    // §3.1's round-to-zero refusal, and §9.1 is what makes it reachable from this form: a
    // quantity typed in packs is multiplied on its way to the ledger, so it cannot vanish — but
    // it can be typed in a pack whose factor is below one (a "Dozen of 0.5 g" against a kg stock
    // unit), and a disappearing opening stock written as a silent 0 is the class of defect this
    // whole remediation exists to close. Checked here rather than left to a 400 so the message
    // lands on the field that caused it.
    if (quantityOption != null && stockUnitLabel != null) {
      for (const field of ['initialVendorQuantity', 'lowStockThreshold'] as const) {
        const typed = Number(values[field])
        if (values[field] && Number.isFinite(typed) && !convertsCleanly(typed, quantityOption)) {
          setError(field, { message: roundsToZeroMessage(typed, quantityOption, stockUnitLabel) })
          setStep(FIELD_STEP[field])
          return
        }
      }
    }
    if (isVendor && isEdit) {
      const changed = changedIdentityLabels(values)
      if (changed.length > 0) {
        setChangedIdentityFields(changed)
        setPendingValues(values)
        return
      }
    }
    await save(values)
  }

  /**
   * The saved category is always offered, even when the list has not loaded (or failed to): a
   * picker missing the product's own category would show "No category" and invite a save that
   * looks like it keeps the category while the screen says otherwise.
   */
  const categoryOptions: CompanyCategory[] =
    product?.categoryId != null && !categories.some((category) => category.id === product.categoryId)
      ? [...categories, { id: product.categoryId, name: product.categoryName ?? 'Current category', productCount: 0 }]
      : categories

  /** Create opened with something missing: to the first step that has it. */
  function onInvalid(fieldErrors: Partial<Record<string, unknown>>) {
    const first = steps.find((candidate) => Object.keys(fieldErrors).some((field) => FIELD_STEP[field] === candidate.id))
    if (first) setStep(first.id as StepId)
  }

  // The suppliers it already has, on an edit.
  const { data: linkedSuppliers } = useProductVendors(isEdit && canViewVendors ? id : undefined)

  // Copying a product: its suppliers become cards, each with its pack and last price, once.
  // The hook answers an empty list while it loads: only a loaded answer is copied.
  const { data: likeSuppliers, loading: loadingLikeSuppliers } = useProductVendors(likeId && canViewVendors ? likeId : undefined)
  const copiedSuppliers = useRef(false)
  useEffect(() => {
    if (copiedSuppliers.current || !likeProduct || !likeSuppliers || loadingLikeSuppliers) return
    copiedSuppliers.current = true
    setSupplierDrafts(
      likeSuppliers
        .filter((supplier) => supplier.companyVendorActive)
        .map((supplier) => {
          const unit = supplier.defaultPackagingUnit
          const size = supplier.defaultPackagingSize
          const samePack = unit != null && unit === likeProduct.packagingUnit && size === likeProduct.packagingSize
          const factor = unit != null && size != null ? size : 1
          return {
            key: `s-${supplier.id}`,
            companyVendorId: supplier.companyVendorId,
            pack: samePack ? SAME_PACK : unit != null && size != null ? unit : LOOSE,
            size: !samePack && unit != null && size != null ? String(size) : '',
            price: supplier.lastCostPrice != null ? String(Math.round(supplier.lastCostPrice * factor * 100) / 100) : '',
          }
        }),
    )
  }, [likeProduct, likeSuppliers, loadingLikeSuppliers])

  /** The fields a step's Next checks. */
  function fieldsOf(stepId: StepId): (keyof ProductFormValues)[] {
    return (Object.keys(FIELD_STEP) as (keyof ProductFormValues)[]).filter((field) => FIELD_STEP[field] === stepId)
  }

  function goTo(stepId: string) {
    setSectionProblem(null)
    setStep(stepId as StepId)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  /** Next: this step's own fields checked, then on. Required ones stop it; optional ones left empty don't. */
  async function next() {
    const ok = await trigger(fieldsOf(shownStep))
    if (!ok) return
    if (shownStep === 'basics' && isMultiBranch && !productBranches.all && productBranches.ids.length === 0) {
      return setSectionProblem({ step: 'basics', message: 'Choose at least one branch it is for.' })
    }
    if (shownStep === 'madeWith') {
      const problem = madeWithProblem(madeWith, branches, productBranches)
      if (problem) return setSectionProblem({ step: 'madeWith', message: problem })
    }
    if (shownStep === 'units' && !isEdit && !getValues('unitOfMeasure')) {
      setError('unitOfMeasure', { message: 'Choose what it’s counted in.' })
      return
    }
    if (shownStep === 'units') {
      const unitFields = unitsPayload(units, { stockUnitCode: watchedStockUnitCode ?? '', packOption: livePackOption })
      if ('problem' in unitFields) return setSectionProblem({ step: 'units', message: unitFields.problem })
    }
    if (shownStep === 'price' && requiresSellingPrice && getValues('unitPrice').trim() === '') {
      setError('unitPrice', { message: UNIT_PRICE_REQUIRED_MESSAGE })
      return
    }
    if (shownStep === 'suppliers') {
      const links = supplierLinks(supplierDrafts, livePackOption)
      if ('problem' in links) return setSectionProblem({ step: 'suppliers', message: links.problem })
    }
    setPassed((current) => new Set(current).add(shownStep))
    const following = steps[stepIndex + 1]
    if (following) goTo(following.id)
  }

  // The steps this person has (owner, 2026-11-10): Price only where products are sold, Suppliers only for someone
  // who sees them, Review only when adding.
  const madeHere = isEdit ? product?.madeHere === true : sellsMadeHere && madeHereChoice
  const stepProblem = (stepId: StepId) =>
    sectionProblem?.step === stepId || Object.keys(errors).some((field) => FIELD_STEP[field] === stepId)
  const steps: FormStep[] = (
    [
      { id: 'basics', label: 'Basics', icon: Tag },
      // Made here (V90): no units, suppliers or stock alert - nothing about stock applies.
      ...(madeHere ? [] : [{ id: 'units', label: 'Units', icon: Ruler }]),
      ...(showsSellingPrice ? [{ id: 'price', label: 'Price', icon: Banknote, optional: !requiresSellingPrice }] : []),
      // Step 5 (V95): what goes into one, and where it's made.
      ...(madeHere ? [{ id: 'madeWith', label: 'Made with', icon: ChefHat, optional: true }] : []),
      ...(canViewVendors && !madeHere ? [{ id: 'suppliers', label: 'Suppliers', icon: Truck, optional: true }] : []),
      ...(madeHere ? [] : [{ id: 'alert', label: 'Stock alert', icon: Bell, optional: true }]),
      ...(isEdit ? [] : [{ id: 'review', label: 'Review', icon: ClipboardCheck }]),
    ] as (Omit<FormStep, 'done' | 'problem' | 'id'> & { id: StepId })[]
  ).map((candidate) => ({
    ...candidate,
    done: !isEdit && passed.has(candidate.id) && !stepProblem(candidate.id),
    problem: stepProblem(candidate.id),
  }))
  // The section shown: the one asked for, or Basics while it isn't one this person has (/edit#price where nothing is
  // sold, or before the selling settings have loaded) - never an empty card.
  const shownStep: StepId = steps.some((candidate) => candidate.id === step) ? step : 'basics'
  const stepIndex = Math.max(0, steps.findIndex((candidate) => candidate.id === shownStep))

  // Review: each section in a line, "None" for one left empty.
  const reviewValues = watch()
  const supplierNames = supplierDrafts
    .map((draft) => vendorOptions.find((vendor) => vendor.id === draft.companyVendorId)?.name)
    .filter((name): name is string => !!name)
  const openingTyped = reviewValues.initialVendorQuantity?.trim()
  const reviewLines: { step: StepId; title: string; text: string; empty?: boolean }[] = [
    {
      step: 'basics',
      title: 'Basics',
      text: [
        reviewValues.name?.trim() || 'No name yet',
        categoryOptions.find((category) => category.id === reviewValues.categoryId)?.name,
        groupsOn && groupId ? groups.find((group) => group.id === groupId)?.name : null,
        isMultiBranch ? `for ${productBranchesText(productBranches, nameOf)}` : null,
      ]
        .filter(Boolean)
        .join(' · '),
    },
    {
      step: 'units',
      title: 'Units',
      text: [
        stockUnitLabel ? `Counted in ${stockUnitLabel}` : 'No stock unit yet',
        livePackOption?.label,
        units.measures.filter((row) => !row.hidden && row.name.trim()).length > 0
          ? `also ${units.measures.filter((row) => !row.hidden && row.name.trim()).map((row) => row.name.trim()).join(', ')}`
          : null,
      ]
        .filter(Boolean)
        .join(' · '),
    },
    ...(madeHere
      ? [
          {
            step: 'madeWith' as StepId,
            title: 'Made with',
            text:
              madeWith.ingredients.length === 0
                ? 'None'
                : `${madeWith.ingredients.map((line) => line.name).join(', ')}${madeWith.madeIn ? ` · made in ${madeWith.madeIn}` : ''}`,
            empty: madeWith.ingredients.length === 0,
          },
        ]
      : []),
    ...(showsSellingPrice
      ? [
          {
            step: 'price' as StepId,
            title: 'Price',
            text: pricesByBranch
              ? // V107: each branch's price, "₦5,500 at Ikeja · No price at Lekki".
                priceGroups
                  .map((group) => {
                    const typed = (branchPriceValues[group.listId as string] ?? '').replace(/,/g, '').trim()
                    const names = group.branches.filter((branch) => productIsFor(branch.id)).map((branch) => branch.name).join(', ')
                    return typed === '' || !(Number(typed) >= 0)
                      ? `No price at ${names}`
                      : `${formatMoney(Number(typed))} a ${priceUnitWord ?? 'unit'} at ${names}`
                  })
                  .join(' · ') || 'None'
              : sellInMode
                ? // Sell in (V123): each unit typed for, "₦1,500 a portion · ₦70,000 a keg".
                  sold
                    .map((option) => {
                      const value = typedMoney(keyOf(option) === mainKey ? reviewValues.unitPrice : unitPriceTexts[keyOf(option)])
                      return value == null ? null : `${formatMoney(value)} a ${option.isStockUnit ? (stockUnitLabel ?? 'unit') : unitNoun(option)}`
                    })
                    .filter(Boolean)
                    .join(' · ') || 'None'
                : reviewValues.unitPrice?.trim()
                  ? `${formatMoney(Number(reviewValues.unitPrice))} a ${priceUnitWord ?? 'unit'}`
                  : 'None',
            empty: pricesByBranch
              ? priceGroups.every((group) => (branchPriceValues[group.listId as string] ?? '').trim() === '')
              : !reviewValues.unitPrice?.trim() && !(sellInMode && sold.some((option) => typedMoney(unitPriceTexts[keyOf(option)]) != null)),
          },
        ]
      : []),
    ...(canViewVendors
      ? [
          {
            step: 'suppliers' as StepId,
            title: 'Suppliers',
            text:
              [
                supplierNames.length > 0 ? supplierNames.join(', ') : null,
                openingTyped
                  ? `${openingTyped} ${quantityOption ? pluraliseUnitNoun(unitNoun(quantityOption), Number(openingTyped)) : ''} on the shelf`.replace(/\s+/g, ' ')
                  : null,
              ]
                .filter(Boolean)
                .join(' · ') || 'None',
            empty: supplierNames.length === 0 && !openingTyped,
          },
        ]
      : []),
    {
      step: 'alert',
      title: 'Stock alert',
      text: reviewValues.lowStockThreshold?.trim()
        ? `When it falls to ${reviewValues.lowStockThreshold.trim()} ${quantityOption ? pluraliseUnitNoun(unitNoun(quantityOption), Number(reviewValues.lowStockThreshold)) : ''}`.trim()
        : 'None',
      empty: !reviewValues.lowStockThreshold?.trim(),
    },
  ]


  if ((isEdit && loadingProduct) || (likeId && loadingLike)) {
    return <ProductFormSkeleton />
  }

  // An edit form with no product behind it must never render: every field would be blank, and
  // saving it would write those blanks over the real product. This used to happen whenever the
  // load failed (a dropped connection, a deleted product); it is also what offline looks like
  // now that this form only ever fills from fresh data.
  if (isEdit && !product) {
    return (
      <ErrorState
        title="Couldn't open this product for editing"
        message={productError ?? 'This product could not be loaded.'}
        onRetry={refetchProduct}
      />
    )
  }

  const categoryField = canViewCategories ? (
    <CategoryField
      value={watch('categoryId')}
      onChange={(categoryId) => setValue('categoryId', categoryId, { shouldDirty: true, shouldValidate: true })}
      categories={categoryOptions}
      loading={loadingCategories}
      loadError={categoriesError}
      canCreate={canManageProducts}
      onCreated={addCategory}
      error={errors.categoryId?.message}
    />
  ) : null

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => navigate(-1)}
          aria-label="Back"
          className="rounded-md p-1.5 text-neutral-500 hover:bg-neutral-100"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        {isEdit ? (
          <div className="min-w-0">
            <p className="text-sm font-medium text-neutral-500">Edit product</p>
            <h1 className="truncate text-xl font-semibold text-neutral-900 lg:text-2xl">{product?.name ?? 'Product'}</h1>
          </div>
        ) : (
          <div>
            <h1 className="text-xl font-semibold text-neutral-900 lg:text-2xl">{likeProduct ? 'Add another like this' : 'Add product'}</h1>
            {likeProduct ? (
              <p className="text-sm text-neutral-600">
                Copied from <strong className="font-medium text-neutral-800">{likeProduct.name}</strong>. Change the name and anything
                else that differs, like the size or the price. Stock starts at nothing.{' '}
                {/* Started here from "Start from another product": undone the same way (§9.10). */}
                {step === 'basics' && !passed.has('basics') && (
                  <button type="button" onClick={startBlank} className="font-medium text-primary-700 hover:underline">
                    Start blank
                  </button>
                )}
              </p>
            ) : (
              // What must be filled, said once (owner, 2026-11-10); the fields say "Required" themselves.
              <p className="text-sm text-neutral-600">Only what says Required has to be filled. The rest can wait.</p>
            )}
            {likeProduct && groupsLoaded && !groupsOn && canTurnOnGroups && !groupsHintGone && step === 'basics' && (
              <div className="mt-3 flex items-start gap-3 rounded-lg border border-primary-200 bg-primary-50 px-3 py-2.5 text-sm text-primary-900" data-groups-hint>
                <p className="flex-1">
                  Making the same item in another size or colour? <strong className="font-semibold">Groups</strong> keeps them together,
                  and shared links show them as one.{' '}
                  <button
                    type="button"
                    onClick={() => void turnOnGroups()}
                    disabled={turningOnGroups}
                    className="font-semibold text-primary-700 hover:underline disabled:opacity-60"
                  >
                    {turningOnGroups ? 'Turning on…' : 'Turn on'}
                  </button>
                </p>
                <button
                  type="button"
                  aria-label="Hide this tip"
                  onClick={() => {
                    localStorage.setItem(GROUPS_HINT_KEY, '1')
                    setGroupsHintGone(true)
                  }}
                  className="-m-1 rounded p-1 text-neutral-500 hover:bg-primary-100"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            )}
            {/* Small, and gone once they press Next (owner, 2026-12-16). */}
            {!likeProduct && !loadingLike && step === 'basics' && !passed.has('basics') && (
              <div className="mt-2 flex flex-col">
                <StartFromProduct onPick={(productId) => navigate(`/app/products/new?like=${productId}`, { replace: true })} />
              </div>
            )}
          </div>
        )}
      </div>

      {isVendor && <ReviewImpactNotice mode={isEdit ? 'edit' : 'create'} />}

      {!isEdit && offeredDraft && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm text-neutral-700">
          <span className="flex-1">
            You have an unsent draft for <span className="font-medium">{offeredDraft.values.name || 'a product'}</span>.
          </span>
          <Button variant="secondary" type="button" onClick={() => applyDraft(offeredDraft)}>
            Open the draft
          </Button>
          <button
            type="button"
            onClick={discardDraft}
            className="rounded-sm px-1 font-medium text-neutral-700 underline underline-offset-2 hover:bg-neutral-100"
          >
            Discard it
          </button>
        </div>
      )}

      {!isEdit && !offeredDraft && (
        <DraftNote
          savedAt={draft.savedAt}
          restored={restoredDraft}
          onDiscard={discardDraft}
          caveat="Add the photo again if it had one."
        />
      )}

      {/* "Kept in stock" or "Made here" (V90, selling till Step 4): the same form, the steps that apply. */}
      {!isEdit && sellsMadeHere && (
        <div className="flex max-w-xl flex-col gap-1.5">
          {/* Small, like the Inventory tabs - noticeable, not a slab (owner, 2026-11-17). */}
          <div role="radiogroup" aria-label="What is it?" className="inline-flex w-fit items-center gap-0.5 rounded-full border border-neutral-300 bg-white p-0.5">
            {([
              [false, 'Kept in stock'],
              [true, 'Made here'],
            ] as const).map(([value, label]) => (
              <button
                key={label}
                type="button"
                role="radio"
                aria-checked={madeHereChoice === value}
                onClick={() => {
                  typedSomething.current = true
                  setMadeHereChoice(value)
                  setStep('basics')
                }}
                className={`min-h-9 rounded-full px-4 text-sm font-semibold ${
                  madeHereChoice === value ? 'bg-primary-50 text-primary-800 ring-1 ring-primary-300' : 'text-neutral-600 hover:text-neutral-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <p className="text-xs text-neutral-500">
            {madeHereChoice
              ? 'You make or prepare it when someone buys it: a meal, a cocktail, a service. It isn’t counted as stock.'
              : 'You buy it and count it: drinks, rice, oil, napkins.'}
          </p>
        </div>
      )}
      {isEdit && madeHere && <p className="text-sm text-neutral-600">Made here: sold, not kept in stock.</p>}

      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[13rem_minmax(0,48rem)] lg:gap-8">
        <div className="lg:sticky lg:top-6 lg:self-start">
          <FormSteps
            steps={steps}
            current={shownStep}
            onSelect={goTo}
            numbered={!isEdit}
            label={isEdit ? 'Sections of this product' : 'Steps to add a product'}
          />
        </div>
      <form
        onSubmit={(event) => {
          // Adding creates only from Review; anywhere else, Enter is Next.
          if (!isEdit && shownStep !== 'review') {
            event.preventDefault()
            void next()
            return
          }
          void handleSubmit(onSubmit, onInvalid)(event)
        }}
        noValidate
        // One white card, as the app's other pages hold their content; its buttons along the bottom edge.
        className="-mx-4 min-w-0 border-y border-neutral-200 bg-white sm:mx-0 sm:rounded-xl sm:border sm:shadow-sm"
      >
        <div className="flex flex-col gap-6 px-4 py-5 sm:px-7 sm:py-6">
        <FormSection
          id="basics"
          current={shownStep}
          title="Basics"
          description={isVendor ? 'What it is. Changing any of this sends the listing back for review.' : 'What it is, and how you’ll find it.'}
        >
        {/* -------------------------------------------------------------- Product image */}
        {/* A small tile beside the name (2026-11-10), as a product looks in a list: its picture, then what it's called. */}
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
        <div className="shrink-0">
          <p className="mb-1.5 text-sm font-medium text-neutral-700">Photo</p>
          <ImageUploadField
            compact
            file={imageFile}
            existingImageUrl={source?.imageUrl}
            removed={removeImage}
            onFileSelect={handleImageFileSelect}
            onRemove={() => setRemoveImage(true)}
          />
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-5">

        <TextField label="Name" requiredMark error={errors.name?.message} {...register('name')} />
        {/* Locked whenever the tenant has auto-generation on — see ProductSkuSettingsPage for the
            toggle. Create mode shows a live, client-rendered preview (`previewSkuDisplay`); edit
            mode shows the product's real sku. An edit-mode holder of PRODUCT_SKU_OVERRIDE (V23)
            can unlock it for this one product; everyone else just sees the generated value.
            Mirrors the locked stock-unit field's shape below: a hidden input keeps
            react-hook-form's value intact while the box shows it as read-only text with the
            reason on screen. */}
        {/* Automatic SKUs fill only the blanks (owner, 2026-12-08): adding a product, the box is open, showing the
            SKU it will get if left empty; a typed one is kept. */}
        {skuAutoGenerated && !isEdit ? (
          <TextField
            label="SKU"
            error={errors.sku?.message}
            placeholder={previewSkuDisplay || undefined}
            hint={previewSkuDisplay ? `Leave it empty and it gets ${previewSkuDisplay}. Or type your own.` : 'Leave it empty and one is made for you. Or type your own.'}
            {...register('sku')}
          />
        ) : skuAutoGenerated && !skuUnlocked ? (
          <div>
            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
              {/* Same reasoning the locked stock-unit label above uses: no htmlFor when there is
                  no focusable control for it to point at. */}
              <label className="block text-sm font-medium text-neutral-700">SKU</label>
              {isEdit && canOverrideSku && (
                <button
                  type="button"
                  onClick={() => setSkuUnlocked(true)}
                  className="shrink-0 rounded-sm text-xs font-medium text-primary-600 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
                >
                  Unlock to edit
                </button>
              )}
            </div>
            <input type="hidden" {...register('sku')} />
            <div className="flex items-center gap-2 rounded-md border border-neutral-200 bg-neutral-50 px-3 py-2">
              <Lock className="h-3.5 w-3.5 shrink-0 text-neutral-500" aria-hidden="true" />
              {/* Edit mode shows the product's real, already-saved sku (registered above via
                  reset()); create mode shows the client-rendered preview — see
                  `previewSkuDisplay` — which updates as the name field changes with no server
                  round trip. `save` below never reads either of these; the server decides the
                  real value at commit time regardless. */}
              <span className="text-sm font-medium text-neutral-700">
                {(isEdit ? watch('sku') : previewSkuDisplay) || 'Generating…'}
              </span>
            </div>
            <p className="mt-1.5 text-xs text-neutral-500">
              {isEdit ? 'Generated automatically for this product.' : 'Generated automatically — confirmed once you save.'}
            </p>
          </div>
        ) : (
          <TextField label="SKU" requiredMark error={errors.sku?.message} {...register('sku')} />
        )}
        </div>
        </div>

        <div>
          <label htmlFor="description" className="mb-1.5 block text-sm font-medium text-neutral-700">
            Description
          </label>
          <textarea
            id="description"
            rows={3}
            className="w-full rounded-md border border-neutral-200 px-3 py-2 text-sm text-neutral-900 focus:border-primary-500 focus:ring-2 focus:ring-primary-100 focus:outline-none"
            {...register('description')}
          />
        </div>

        {/* Brand. Vendors only, and inside the "Basic details" group rather than after it,
            because that grouping is the form's whole explanation of which edits cost a listing
            its place on the storefront — putting an identity field outside it would quietly
            make the rule wrong.

            Not rendered for anyone else, and the reason differs by audience rather than being
            one blanket rule: an ordinary buying company's private stock has no marketplace
            facets at all and the seller route would 403 them, while ProcurePal's staff set
            this on the admin catalogue screen (MarketplaceDetailsModal), which also offers the
            slug and the category a vendor deliberately does not get.

            Posts to a DIFFERENT endpoint from every other field on this form — see `saveBrand`.
            That is invisible here on purpose: which of two routes a field lands on is the API's
            problem, not the supplier's. Unit of measure USED to sit next to this for the same
            reason; it now goes through `/api/products` with everything else and lives below,
            ungated, because every tenant can set it. */}
        {isVendor && (
          <TextField
            label="Brand"
            hint="Optional. The name a buyer would recognise — Dangote, Golden Penny."
            error={errors.brand?.message}
            {...register('brand')}
          />
        )}

        {/* A seller's category goes further down, under its own heading: it is the company's own
            grouping, the server does not count it as an identity change, and placing it under
            "Changing anything here sends the listing back for review" would say otherwise. */}
        {/* A seller's category is the company's own grouping: not part of the listing, and said so. */}
        {categoryField && (
          <div>
            {categoryField}
            {groupsOn && canViewCategories && (
              <div className="mt-4">
              <GroupField
                value={groupId}
                onChange={setGroupId}
                groups={groups}
                loading={loadingGroups}
                canCreate={canManageProducts}
                onCreated={addGroup}
              />
              {/* A product has one group: changing it says where it leaves (§9.10). */}
              {isEdit && product?.groupId != null && groupId !== product.groupId && (
                <p className="mt-1.5 rounded-md border border-warning-200 bg-warning-50 px-3 py-2 text-xs text-warning-800">
                  {groupId ? 'Moves it out of' : 'Takes it out of'}{' '}
                  <b className="font-semibold">{product.groupName ?? 'its group'}</b>. A product is in one group at a time.
                </p>
              )}
              </div>
            )}
            {isVendor && <p className="mt-1.5 text-xs text-neutral-500">Only your team sees this. Changing it does not affect your listing.</p>}
          </div>
        )}
        <ProductBranchesField
          value={productBranches}
          onChange={(value) => {
            setBranchesTouched(true)
            setProductBranches(value)
            if (sectionProblem?.step === 'basics') setSectionProblem(null)
          }}
        />
        {sharingOn && canManageProducts && (
          <div className="flex items-start justify-between gap-4">
            <div>
              <p id="on-catalogue-label" className="text-sm font-medium text-neutral-900">
                Show on shared catalogue
              </p>
              <p className="text-sm text-neutral-600">
                Off keeps it off the link customers open. You can still pick it to share on purpose.
              </p>
            </div>
            <Switch checked={onCatalogue} onChange={setOnCatalogue} label="Show on shared catalogue" labelledBy="on-catalogue-label" />
          </div>
        )}
        </FormSection>

        {/* ------------------------------------------------- How you count and pack this product */}
        {/* Rendered for EVERY tenant, not gated on `isVendor` — unlike brand, this is a universal
            product attribute: a buying company gets it as new capability (it had nothing like it
            before), and a seller gets it moved into this same request instead of the second one
            brand still needs (`toProductPayload` vs `toVendorMarketplaceDetailsPayload`).

            Three fields for three concepts, named per `UNIT_UX_CONTRACT.md` §1 and laid out to
            say how they relate:

              Stock unit                what every stored quantity is counted in
              Pack + Units per pack     an optional named container, and how much fits in it

            The pair sits on one row because §1 makes them ONE idea — a Pack is always rendered as
            the single phrase "Bag of 50 kg", never as a noun and a number a reader has to join up
            themselves. Stock unit gets its own row above them because both depend on it: "50" is
            meaningless until the form knows 50 of WHAT, which is why "Units per pack" reads its
            suffix live off the select above rather than from a static example sentence at the
            bottom of the group (that sentence is deleted — plan §6.1). Odoo's product form groups
            its UoM fields the same way, and Zoho's Unit Group configuration states the base unit
            beside every conversion for the same reason.

            Both <select>s are populated only with codes the server just returned via
            `useUnitOfMeasureOptions`, split by `role` — which is what makes an invalid or
            wrong-role code structurally impossible from this UI, so the schema does not validate
            the value against the list. packagingUnit + packagingSize are optional together
            (both-or-neither) and require unitOfMeasure, both enforced by the schema's
            superRefine.

            THIS GROUP MOVED, and the move is the point of `UNIT_UX_CONTRACT.md` §9 on this
            screen. It used to sit below Pricing and below the stock-alert field. Under §9.1 a
            quantity's MEANING now depends on the pack — "32" is thirty-two bags or thirty-two
            kilograms depending on three fields — so a form that asked for the quantity first was
            asking a question whose answer it had not yet given the reader the means to give. The
            counting fields come first now, everywhere on the form: nothing below this group is a
            quantity or a price that this group does not already define the unit of.

            That ordering is not invented here. Odoo 18's product form puts Unit of Measure and
            Purchase UoM together in the General Information tab, above the quantities on the
            Inventory tab; NetSuite's Units Type / base-unit setup precedes any stock figure that
            references it; and Zoho Inventory's Unit Group states the base unit beside every
            conversion it appears in. The common rule is that the definition of a unit is
            configuration and precedes the counting, and every one of those products learned it
            the way this one just did. */}
        <FormSection
          id="units"
          current={shownStep}
          title="Units"
          description={showsSellingPrice && !requiresSellingPrice ? 'How you measure it. Prices come on the next step.' : 'How you measure it.'}
        >
        <div>
          <div className="flex flex-col gap-4">
            {/* Grouped (SELL_IN_UNITS_PLAN.md, owner 2026-12-20): a grey box per idea, headings, no numbers - the
                form's steps are already numbered-feeling, and the boxes needn't be filled in order. */}
            <div className={UNIT_BOX} data-unit-box="stock">
              <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                {/* A locked stock unit is rendered as text, not a <select>, so there is no
                    control for this label to point at — pointing it at a hidden input would send
                    a screen reader somewhere invisible. */}
                <span className="flex items-center">
                <label
                  htmlFor={stockUnitLocked ? undefined : 'unitOfMeasure'}
                  className={UNIT_BOX_HEADING}
                >
                  {/* PACK_ENTRY_REDESIGN.md §6.1: the locked term names the concept, the
                      question names the DECISION — and it is the decision that separates "Bottle"
                      from "Milliliter" for a sealed 750 ml bottle. The concept word stays as the
                      label so §1's vocabulary lock still holds and the field is still findable by
                      the name used everywhere else; the question rides underneath it. */}
                  {UNIT_COPY.STOCK_UNIT}
                </label>
                {/* Required for a new product (owner, 2026-11-10): every count, pack and price builds on it. An old one
                    without it still saves. Beside the label, so the box is still called "Stock unit". */}
                {!isEdit && <RequiredTag />}
                {!stockUnitLocked && <InfoTipButton tip={stockUnitTip} label="About the stock unit" />}
                </span>
                <button
                  type="button"
                  onClick={() => setShowUnitRequestModal(true)}
                  className="shrink-0 rounded-sm text-xs font-medium text-primary-600 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
                >
                  Can&apos;t find your unit?
                </button>
              </div>
              <InfoTipPanel tip={stockUnitTip}>
                Pick the one that stays true whatever it arrives in: water is <span className="font-semibold">ml</span> whether it
                comes as a 750 ml bottle or a 2 L keg. It can&apos;t change once stock starts moving, because every past
                quantity is recorded in it.
              </InfoTipPanel>

              {stockUnitLocked ? (
                <>
                  {/* Locked, with the reason on screen. The value still submits — a disabled
                      <select> contributes nothing to form state, and `toProductPayload` would
                      then send `unitOfMeasure: undefined` and quietly try to clear the very field
                      that cannot change. The hidden input keeps react-hook-form's value intact. */}
                  <input type="hidden" {...register('unitOfMeasure')} />
                  <div className="flex flex-wrap items-center gap-2 rounded-md border border-neutral-200 bg-white px-3 py-2">
                    <Lock className="h-3.5 w-3.5 shrink-0 text-neutral-500" aria-hidden="true" />
                    <span className="text-sm font-medium text-neutral-700">
                      {baseOptions.find((option) => option.code === watchedStockUnitCode)?.label ||
                        watchedStockUnitCode ||
                        'Not set'}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs text-neutral-500">
                    Locked because this product already has stock movements. Every past quantity is
                    recorded in {stockUnitLabel ?? 'this unit'}, so changing it would silently rewrite what
                    those movements meant. The pack below can still be changed at any time.
                  </p>
                </>
              ) : (
                <>
                  <select
                    id="unitOfMeasure"
                    aria-required={!isEdit || undefined}
                    className="w-full rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm text-neutral-900 focus:border-primary-500 focus:ring-2 focus:ring-primary-100 focus:outline-none sm:max-w-xs"
                    {...register('unitOfMeasure')}
                  >
                    <option value="">{isEdit ? 'No unit selected' : 'Choose a unit'}</option>
                    {baseUnitsByCategory.map((group) => (
                      <optgroup key={group.category} label={CATEGORY_LABELS[group.category]}>
                        {group.options.map((option) => (
                          <option key={option.code} value={option.code}>
                            {option.label}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                  {/* PACK_ENTRY_REDESIGN.md §2, as corrected. The stock unit names the SUBSTANCE
                      and has to stay the same whatever it arrives in — the same water bought as a
                      750 ml bottle today and a 2 L keg tomorrow is one product with one balance.
                      This field is immutable once stock moves, so a container word here would
                      strand the user on a second product for the same water. Containers go in
                      Pack, where there can be many of them over time. */}
                  <p className="mt-1.5 text-xs text-neutral-500">
                    Stock is kept in this. It can&apos;t change once stock starts moving.
                  </p>
                </>
              )}
              {errors.unitOfMeasure?.message && (
                <p className="mt-1.5 text-xs text-danger-600">{errors.unitOfMeasure.message}</p>
              )}
            </div>

            <div className={UNIT_BOX} data-unit-box="pack">
            <div className="flex items-center gap-2">
              <h3 className={UNIT_BOX_HEADING}>Pack it comes in</h3>
              <span className="text-xs text-neutral-500">Optional</span>
            </div>
            {/* Pack and Units per pack — one idea, one row. Stacks at 360px. */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="packagingUnit" className="mb-1.5 block text-sm font-medium text-neutral-700">
                  {UNIT_COPY.PACK}
                </label>
                <select
                  id="packagingUnit"
                  className="w-full rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm text-neutral-900 focus:border-primary-500 focus:ring-2 focus:ring-primary-100 focus:outline-none"
                  {...packRegister}
                  onChange={(event) => {
                    void packRegister.onChange(event)
                    // Sold loose: nothing to contain, so no amount is kept for a pack that isn't there.
                    if (!event.target.value) {
                      setContainsText('')
                      setContainsError(null)
                      setValue('packagingSize', '', { shouldDirty: true })
                    }
                  }}
                >
                  <option value="">None — sold loose</option>
                  {packagingOptions.map((option) => (
                    <option key={option.code} value={option.code}>
                      {option.label}
                    </option>
                  ))}
                </select>
                {errors.packagingUnit?.message && (
                  <p className="mt-1.5 text-xs text-danger-600">{errors.packagingUnit.message}</p>
                )}
              </div>

              {/* PACK_ENTRY_REDESIGN.md §15 — one field, the same text the spreadsheet takes.

                  The stock unit is already inside the answer: somebody who types "50 kg" has said
                  the unit is kg, so a separate picker asked the same question twice in the most
                  abstract words on the form. And "12 x 750 ml" — a pack of twelve 750 ml bottles —
                  is the case that had no expression at all until this field existed; the system
                  does the multiplying, which is what the buyer asked for at the very start.

                  This input is the single source of truth. It writes `unitOfMeasure` and
                  `packagingSize` through setValue, and the picker above is the read-back — so the
                  two can never disagree, which is what a second editable control would risk. */}
              {/* Only with a pack: sold loose, there is nothing to contain, and the summary below already says what
                  stock is counted in. The unit is the Stock unit's, shown at the end of the box. */}
              {watchedPackCode ? (
                <TextField
                  id="product-contains"
                  label={packNoun ? `One ${packNoun} contains` : UNIT_COPY.CONTAINS}
                  placeholder="50"
                  inputMode="decimal"
                  suffix={stockUnitLabel ?? undefined}
                  hint={containsHelp}
                  error={containsError ?? errors.packagingSize?.message}
                  value={containsText}
                  onChange={(event) => onContainsChange(event.target.value)}
                  onBlur={onContainsBlur}
                />
              ) : null}
            </div>

            {/* The one-line live summary — plan §6.1. This sentence is the entire mental model,
                stated once, at the point of configuration, in the user's own numbers. It replaces
                a static "E.g. Measured in: Kilogram, Packaged as: Bag, Pack size: 50 → a 50kg
                bag" that described a different product than the one being edited.

                Tinted primary-50 rather than left as muted body text because it is a RESULT, not
                a hint: it reflects back what the three fields above now mean together. Colour is
                never the message — the sentence says everything on its own for anyone who cannot
                see the tint.

                A second sentence was added under `UNIT_UX_CONTRACT.md` §9.1, and it is the one
                the reported failure needed: this group no longer just describes the product, it
                decides what the numbers further down the form MEAN. Saying so here, once, at the
                point the decision is made, is cheaper than being surprised by it two fields
                later — and it is said again on each of those fields, because a reader filling one
                in is looking at one field, not at this box. */}
            {echoLines.length > 0 && (
              <p className="rounded-md border border-primary-200 bg-primary-50 px-3 py-2 text-xs text-primary-900">
                {/* PACK_ENTRY_REDESIGN.md §6.3 — the echo, from the one shared function so this
                    form, the stock-in modal and the import review grid cannot drift apart.

                    It states the CONSEQUENCE, never the input: repeating "12 units per pack" back
                    at somebody who just typed it is worthless, where "1 pack = 12 bottles" is a
                    fact they can check against a shelf. The §0 defect renders here as
                    "1 pack = 750 bottles", and nobody believes that — which is how a user catches
                    the error without being told the rule. */}
                {echoLines.join(' ')}
                {countsInPacks && quantityOption && (
                  <>
                    {' '}
                    {/* Named individually rather than as "the quantities below", because the
                        opening-stock field is create-only and gated on VIEW_VENDORS — a sentence
                        promising a field that is not on this render is worse than a shorter one. */}
                    {showOpeningStock ? `${UNIT_COPY.OPENING_STOCK} and your alert level are` : 'Your alert level is'}{' '}
                    counted in{' '}
                    <span className="font-semibold">{pluraliseUnitNoun(unitNoun(quantityOption), 2)}</span>, not{' '}
                    {stockUnitLabel}.
                  </>
                )}
              </p>
            )}
            </div>
            {/* A product's own units (UNITS_PLAN.md Parts 1-2): rice bought in bags, used in dericas. */}
            <ProductUnitsField
              draft={units}
              onChange={setUnits}
              stockUnitCode={watchedStockUnitCode ?? ''}
              stockSymbol={stockUnitLabel ?? ''}
              standardUnits={standardUnits}
              otherKinds={otherKinds}
              packOption={livePackOption}
              stockWord={stockUnitLabel ?? ''}
            />
          </div>
        </div>
        </FormSection>

        {/* -------------------------------------------------------------- Pricing */}
        {/* Sellers only (a vendor, or ProcurePal — `useSellingPolicy`), and only Unit price now — the
            marketplace selling price, required for a seller (enforced in `onSubmit`, mirroring the
            server's UnitPriceRequiredException). It used to be gated on `isVendor`, which left
            ProcurePal with no price field and a save the server refused for want of one.
            There is no standalone "Cost price" field anywhere on this form any more: a product's
            cost is a server-computed weighted average of actual purchases (see
            MULTI_VENDOR_INVENTORY_DESIGN.md §5.3), never a value typed here. A buying company's
            only price entry point is the "First supplier" block's `initialVendorCost` below, for
            its opening purchase — so a non-vendor has nothing left to show in this section, and
            it is not rendered for them at all. */}
        {showsSellingPrice && (
        <FormSection
          id="price"
          current={shownStep}
          title="Price"
          description={
            requiresSellingPrice
              ? isVendor
                ? 'What buyers pay. This goes live straight away; your listing stays on the storefront.'
                : 'What buyers pay once the product is listed on the storefront.'
              : 'What you sell one for. Leave it blank if you don’t sell this.'
          }
        >
        {showsSellingPrice && !requiresSellingPrice && sellInMode && stockUnitLabel && (
          <SellInPrices
            options={priceOptions}
            sold={sold}
            mainKey={mainKey}
            stockUnitLabel={stockUnitLabel}
            readOnly={!canChangePrices}
            onToggle={toggleSellIn}
            onOpenIn={(option) => {
              typedSomething.current = true
              setSellInDraft((draft) => ({ ...draft, opener: keyOf(option) }))
            }}
            single={
              pricesByBranch
                ? undefined
                : {
                    mainField: register('unitPrice'),
                    mainText: watchedUnitPrice,
                    mainError: errors.unitPrice?.message,
                    hint: priceHint,
                    texts: unitPriceTexts,
                    onText: (key, value) => {
                      typedSomething.current = true
                      setUnitPriceTexts((current) => ({ ...current, [key]: value }))
                    },
                    costPerStockUnit,
                  }
            }
            branches={
              pricesByBranch
                ? {
                    columns: priceGroups.map((group) => ({
                      listId: group.listId as string,
                      names: group.branches.filter((branch) => productIsFor(branch.id)).map((branch) => branch.name).join(', '),
                    })),
                    textAt: (listId, key) => (key === mainKey ? (branchPriceValues[listId] ?? '') : (branchUnitTexts[listId]?.[key] ?? '')),
                    onTextAt: (listId, key, value) => {
                      typedSomething.current = true
                      if (key === mainKey) setBranchPriceValues((current) => ({ ...current, [listId]: value }))
                      else setBranchUnitTexts((current) => ({ ...current, [listId]: { ...(current[listId] ?? {}), [key]: value } }))
                    },
                  }
                : undefined
            }
          />
        )}
        {showsSellingPrice && !requiresSellingPrice && !(sellInMode && stockUnitLabel) && (
          <>
            <div>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:gap-2">
                <div className={pricesByBranch ? 'hidden' : 'flex-1'}>
                  <TextField
                    label={priceUnitWord ? `Selling price (${currencySign()} per ${priceUnitWord})` : `Selling price (${currencySign()})`}
                    inputMode="decimal"
                    hint={priceHint}
                    readOnly={!canChangePrices}
                    error={errors.unitPrice?.message}
                    {...register('unitPrice')}
                  />
                </div>
                {priceOptions.length > 1 && priceOption && (
                  <div className="sm:pb-0.5">
                    {/* Prices per branch (V107): with no single box beside it, the choice says what it is. */}
                    {pricesByBranch && <p className="mb-1.5 text-sm font-medium text-neutral-700">Priced per</p>}
                    <UnitToggle
                      value={priceOption.label}
                      onChange={(option) => setPriceUnitCode(option.isStockUnit ? null : option.code)}
                      options={priceOptions}
                      label="Priced per"
                    />
                  </div>
                )}
              </div>
              {/* At most two facts under the field: the price per the other unit, and the profit. */}
              {!pricesByBranch && (priceConversion || profitPerPriceUnit != null) && (
                <p className="mt-1.5 text-xs text-neutral-600" data-price-echo>
                  {priceConversion}
                  {priceConversion && profitPerPriceUnit != null && ' · '}
                  {profitPerPriceUnit != null &&
                    (profitPerPriceUnit >= 0 ? (
                      <span>
                        {formatMoney(profitPerPriceUnit)} profit a {priceUnitWord}
                      </span>
                    ) : (
                      <span className="font-medium text-warning-700">{formatMoney(-profitPerPriceUnit)} less than you pay</span>
                    ))}
                </p>
              )}
            </div>
            {/* Prices per branch (V107): a box for each set of branch prices used where this is for. Blank: the main price. */}
            {priceGroups.map((group) => {
              const listId = group.listId as string
              const names = group.branches.filter((branch) => productIsFor(branch.id)).map((branch) => branch.name)
              return (
                <div key={listId} className="sm:max-w-xs">
                  <TextField
                    id={`branch-price-${listId}`}
                    label={`At ${names.join(', ')}${priceUnitWord ? ` (${currencySign()} per ${priceUnitWord})` : ` (${currencySign()})`}`}
                    inputMode="decimal"
                    readOnly={!canChangePrices}
                    hint={
                      group.branches.length > names.length || names.length > 1
                        ? 'One price for these branches: they share their prices.'
                        : 'Blank: no price there yet.'
                    }
                    value={branchPriceValues[listId] ?? ''}
                    onChange={(event) => {
                      typedSomething.current = true
                      setBranchPriceValues((current) => ({ ...current, [listId]: event.target.value }))
                    }}
                  />
                </div>
              )
            })}
          </>
        )}

        {showsSellingPrice && requiresSellingPrice && (
          <>
            {/* "Unit price" alone was a price field with no basis — `UNIT_UX_CONTRACT.md` §7.2's
                non-negotiable, and the one this section was still failing. A selling price is per
                ONE stock unit (`CheckoutService` multiplies it by an order quantity, and order
                quantities are stock units), so the label says so, and §9.2's echo restates it per
                pack underneath: a seller who quotes ₦80,000 a bag can see at a glance whether the
                ₦1,000 they just typed is the figure they meant. */}
            <TextField
              label={stockUnitLabel ? `Unit price (${currencySign()} per ${stockUnitLabel})` : 'Unit price'}
              requiredMark
              inputMode="decimal"
              hint={
                formatPackCostEcho(Number(watchedUnitPrice), quantityOption) ??
                (stockUnitLabel ? `What a buyer pays for one ${stockUnitLabel}.` : undefined)
              }
              readOnly={!canChangePrices}
              error={errors.unitPrice?.message}
              {...register('unitPrice')}
            />
          </>
        )}

        {/* A made-here item's rough cost to make one (V90): profit shows until a recipe works it out. */}
        {madeHere && madeWith.ingredients.length === 0 && (
          <TextField
            id="estimatedCost"
            label={`Rough cost to make one (${currencySign()}, optional)`}
            inputMode="decimal"
            hint="So the Sales page can show profit. Leave it empty if you don’t know."
            value={roughCost}
            onChange={(event) => {
              typedSomething.current = true
              setRoughCost(event.target.value)
            }}
          />
        )}
        </FormSection>
        )}

        {/* -------------------------------------------------------------- Made with (Step 5, V95) */}
        {madeHere && (
          <FormSection
            id="madeWith"
            current={shownStep}
            title="Made with"
            description="What goes into one, and where it's made. Selling it takes these out of that area. Optional."
          >
            <MadeWithEditor
              value={madeWith}
              onChange={(value) => {
                typedSomething.current = true
                setMadeWith(value)
                if (sectionProblem?.step === 'madeWith') setSectionProblem(null)
              }}
              forBranches={productBranches}
              price={madeWithPrice?.price ?? null}
              priceWhere={madeWithPrice?.where}
              itemId={id}
            />
            {sectionProblem?.step === 'madeWith' && (
              <p role="alert" className="mt-3 text-sm text-danger-700">
                {sectionProblem.message}
              </p>
            )}
          </FormSection>
        )}

        {/* -------------------------------------------------------------- Suppliers */}
        {/* Several at once (owner, 2026-11-10), each a card; on a new product, the stock on the shelf now is its own
            question below them, "bought from" one of them or nobody. Gated on VIEW_VENDORS: it needs the directory. */}
        {canViewVendors && (
          <FormSection
            id="suppliers"
            current={shownStep}
            title="Suppliers"
            description="Who you buy it from, with the pack they send and what they charge. Add as many as you have."
          >
            <ProductSuppliersField
              drafts={supplierDrafts}
              onChange={setSupplierDrafts}
              vendors={vendorOptions}
              onVendorAdded={addVendor}
              canAddVendor={canManageVendors}
              linked={isEdit ? linkedSuppliers : undefined}
              productPack={livePackOption}
              stockSymbol={stockUnitLabel ?? ''}
              packagingOptions={packagingOptions}
            />
            {!isEdit && (
              <div className="flex flex-col gap-3 border-t border-neutral-200 pt-5" data-opening-stock>
                <h3 className="text-sm font-semibold text-neutral-900">Stock you have now</h3>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <TextField
                    label={fieldLabelInUnit(UNIT_COPY.OPENING_STOCK, quantityOption)}
                    inputMode="decimal"
                    hint={quantityHint(watchedOpeningStock) ?? 'Leave it blank if there’s none yet.'}
                    error={errors.initialVendorQuantity?.message}
                    {...register('initialVendorQuantity')}
                  />
                  <div>
                    <label htmlFor="opening-from" className="mb-1.5 block text-sm font-medium text-neutral-700">
                      Bought from
                    </label>
                    <select
                      id="opening-from"
                      className="w-full rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm text-neutral-900 focus:border-primary-500 focus:ring-2 focus:ring-primary-100 focus:outline-none"
                      {...register('initialVendorId')}
                    >
                      <option value="">Nobody named</option>
                      {supplierDrafts
                        .filter((draft) => draft.companyVendorId)
                        .map((draft) => (
                          <option key={draft.key} value={draft.companyVendorId}>
                            {vendorOptions.find((vendor) => vendor.id === draft.companyVendorId)?.name ?? 'Supplier'}
                          </option>
                        ))}
                    </select>
                    <p className="mt-1.5 text-xs text-neutral-500">One of the suppliers above, at their price.</p>
                  </div>
                </div>
              </div>
            )}
          </FormSection>
        )}

        {/* -------------------------------------------------------------- Stock alerts */}
        {/* Last, and directly under Opening stock, because the two are one idea now: both are
            §9.1 quantities, both count the same thing in the same unit, and a reader who has just
            decided "32 bags arrived" is in exactly the right frame of mind to answer "tell me when
            it falls to 4". It used to sit above the First supplier block, where the only quantity
            it could be compared against was several hundred pixels away.

            "Low stock threshold" named the database column, not the question — §9.4 renames it to
            the question. `inputMode` moves from numeric to decimal for the same reason §9.1 accepts
            decimals: half a bag is a real shelf, and a numeric keypad with no decimal point on a
            phone would make it untypeable. */}
        <FormSection id="alert" current={shownStep} title="Stock alert" description="We’ll tell you when it runs low.">
        <div>
          <TextField
            label={fieldLabelInUnit(UNIT_COPY.LOW_STOCK_ALERT_AT, quantityOption)}
            inputMode="decimal"
            hint={quantityHint(watchedLowStock) ?? 'Get an alert when what you have on hand drops to this or below'}
            error={errors.lowStockThreshold?.message}
            {...register('lowStockThreshold')}
          />
          {isMultiBranch && isEdit && product?.branchStock != null && (
            <BranchLevels key={product.id} product={product} unit={stockUnitLabel ?? undefined} />
          )}
        </div>
        </FormSection>

        {/* -------------------------------------------------------------- Review (adding only) */}
        {!isEdit && (
          <FormSection id="review" current={shownStep} title="Review" description="Check it, then create it. Change anything from here.">
            <dl className="flex flex-col divide-y divide-neutral-100 rounded-lg border border-neutral-200 bg-white" data-review>
              {reviewLines.filter((line) => steps.some((candidate) => candidate.id === line.step)).map((line) => (
                <div key={line.step} className="flex items-start gap-3 px-4 py-3" data-review-line={line.step}>
                  <div className="min-w-0 flex-1">
                    <dt className="text-xs font-medium text-neutral-500">{line.title}</dt>
                    <dd className={`text-sm ${line.empty ? 'text-neutral-500' : 'text-neutral-900'}`}>{line.text}</dd>
                  </div>
                  <button
                    type="button"
                    onClick={() => goTo(line.step)}
                    aria-label={`Change ${line.title}`}
                    className="min-h-10 shrink-0 rounded-md px-2 text-sm font-medium text-primary-700 hover:bg-primary-50"
                  >
                    Change
                  </button>
                </div>
              ))}
            </dl>
          </FormSection>
        )}

        <FormError message={formError} />

        {isMultiBranch && isEdit && (
          <p className="text-right text-sm text-neutral-600">
            {priceGroups.length > 0
              ? `Changes apply at all ${branchCount} branches. Each branch's own price stays its own.`
              : `Changes to this product apply at all ${branchCount} branches.`}
          </p>
        )}
        </div>
        {/* Adding: Next, step by step, and Create only on Review. Editing: Save from any section, since what's required
            is already filled in (owner, 2026-11-10). Kept at the bottom of a phone's screen. */}
        {/* Pinned to the bottom on a phone, where Next is always in reach; at the end of the card on a wider screen, so it
            never covers a field (owner, 2026-11-10: "hidden"). */}
        <div className="sticky bottom-0 z-10 flex items-center justify-end gap-2 border-t border-neutral-200 bg-neutral-50 px-4 py-3 sm:static sm:rounded-b-xl sm:px-7">
          {!isEdit && stepIndex > 0 ? (
            <Button variant="secondary" type="button" onClick={() => goTo(steps[stepIndex - 1].id)}>
              Back
            </Button>
          ) : (
            <Button
              variant="secondary"
              type="button"
              onClick={async () => {
                // Cancel means "not this product": its draft goes too. The back arrow keeps it.
                // Awaited: going back can leave the page entirely (the form was opened directly),
                // and an unfinished delete would bring the draft back next time.
                if (!isEdit) await draft.clear()
                navigate(-1)
              }}
            >
              Cancel
            </Button>
          )}
          {!isEdit && shownStep !== 'review' ? (
            // Keyed apart from Create: one button changing into the other mid-click would submit the form.
            <Button key="next" type="button" variant="action" onClick={() => void next()}>
              Next: {steps[stepIndex + 1]?.label}
            </Button>
          ) : (
            // Creating a product needs the server (its SKU, its duplicate checks), so offline the draft waits and the
            // button says so (A5).
            <Button key="create" type="submit" variant="action" loading={isSubmitting} disabled={!isEdit && !online}>
              {isEdit ? 'Save changes' : online ? 'Create product' : 'Create when online'}
            </Button>
          )}
        </div>
        {!isEdit && !online && (
          <p className="text-right text-xs text-neutral-500">
            You're offline. This product is saved on this phone; create it once you're connected.
          </p>
        )}
      </form>
      </div>

      <ReviewImpactDialog
        open={pendingValues !== null}
        changedFields={changedIdentityFields}
        saving={isSubmitting}
        onConfirm={() => {
          if (pendingValues) void save(pendingValues)
        }}
        onCancel={() => setPendingValues(null)}
      />

      {showUnitRequestModal && (
        <RequestUnitOfMeasureModal
          onClose={() => setShowUnitRequestModal(false)}
          onSuccess={() => {
            setShowUnitRequestModal(false)
            showToast("Thanks — we'll review this unit.", 'success')
          }}
        />
      )}
    </div>
  )
}

/** The selling price, as typed, is not what it was before this save. */
function priceChanged(before: Product | null | undefined, after: Product): boolean {
  return (
    after.unitPrice != null &&
    (before?.unitPrice !== after.unitPrice ||
      before?.unitPriceEntered !== after.unitPriceEntered ||
      before?.unitPriceEnteredUnit !== after.unitPriceEnteredUnit)
  )
}

/**
 * One section of the form (owner, 2026-11-10): shown when it's the step on screen, kept in the page otherwise, so
 * everything typed stays and is checked together on Create.
 */
function FormSection({
  id,
  current,
  title,
  description,
  children,
}: {
  id: StepId
  current: StepId
  title: string
  description?: string
  children: React.ReactNode
}) {
  return (
    <section
      id={`section-${id}`}
      aria-labelledby={`section-${id}-title`}
      className={current === id ? 'flex flex-col gap-5' : 'hidden'}
      data-form-section={id}
    >
      <div className="border-b border-neutral-100 pb-4">
        <h2 id={`section-${id}-title`} className="text-lg font-semibold text-neutral-900">
          {title}
        </h2>
        {description && <p className="mt-0.5 text-sm text-neutral-600">{description}</p>}
      </div>
      {children}
    </section>
  )
}
