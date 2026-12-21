import type { AreaFigure, BranchFigure } from '@/features/branches/types'
export interface Product {
  id: string
  name: string
  sku: string
  description: string | null
  /**
   * The selling price, per ONE stock unit. Required for a marketplace seller (vendor or ProcurePal);
   * optional for a company that sells from its stock (`useSellingPolicy`); `null` for one that
   * doesn't. See `ProductFormPage` for where "required" is enforced client-side.
   */
  unitPrice: number | null
  /**
   * The selling price exactly as typed, when that was per a unit other than the stock unit -
   * "5,000" per `"CARTON"` (API V47). A sale in that unit pre-fills from it, so it charges 5,000
   * rather than 24 × 208.33. Absent when the price was typed per stock unit.
   */
  unitPriceEntered?: number
  unitPriceEnteredUnit?: string
  /** Usable stock: what can be picked, sold or consumed today. */
  quantityOnHand: number
  costPrice: number | null
  /**
   * Stock bought from ProcurePal, paid for, and NOT yet physically received — visible so nobody
   * re-orders something already on its way, and explicitly not usable until receipt is confirmed.
   *
   * ⚠️ **`GET /api/products` does not currently send this.** The column exists (migration V6 added
   * `products.incoming_quantity`) and the JPA entity maps it, but `ProductResponse` — the DTO
   * behind `/api/products`, `/api/products/{id}` and `/api/products/low-stock` — predates the
   * marketplace and has no such component. Only `AdminCatalogProductResponse` exposes it today.
   *
   * Optional, and deliberately NOT normalised to `0` at the API layer: `undefined` ("the server
   * never told us") and `0` ("the server told us there is none") are different facts, and
   * `resolveIncoming()` needs to tell them apart to decide whether to fall back to the
   * order-derived figure. See `features/orders/incomingStock.ts`.
   */
  incomingQuantity?: number
  /**
   * Links a buyer's own product row back to the ProcurePal catalog product it was created from.
   * Same caveat as above: the column exists, `ProductResponse` does not expose it yet.
   */
  sourceProductId?: string
  /**
   * The low-stock trigger, **in stock units** — `UNIT_UX_CONTRACT.md` §9.4 calls this
   * `UNIT_COPY.LOW_STOCK_ALERT_AT` ("Tell me when stock falls to") wherever a human reads
   * it, and the wire keeps the old spelling because §9.4 renames headers and labels, not entity
   * fields or Java identifiers.
   *
   * <p>What DID change is the basis a human enters it in. §9.1 makes the product form count this
   * in **packs** whenever the product declares one — thirty-two bags, not 1,600 kg — while this
   * field, and the column behind it, stay in stock units exactly as before. `ProductFormPage`
   * divides on the way in and multiplies on the way out. Do not render this number raw beside a
   * pack-counted figure: they are the same quantity in two units, and the last time two such
   * numbers shared a row without saying which was which, a user entered twelve and got 12 kg.
   */
  lowStockThreshold: number | null
  /**
   * `brand` is a marketplace identity facet, READ-ONLY on this type and on `/api/products` —
   * that endpoint has never written it. A seller sets it through the marketplace-details route
   * instead: their own at `/api/vendor/catalogue/products/:id/marketplace-details`
   * (`vendorCatalogueApi.updateMarketplaceDetails`), ProcurePal's under
   * `/api/marketplace/admin/**`. Reported here so the product FORM can show a vendor what they
   * already have without a second fetch of the catalogue page. Absent for a buying company's
   * private stock, which has no marketplace facets at all.
   */
  brand?: string
  /**
   * What this product is fundamentally measured in, as a `role: "BASE"` code from the fixed
   * list served by `GET /api/products/units-of-measure` (e.g. `"KG"`, `"LITER"`, or the generic
   * `"PIECE"` for uncounted goods). Unlike `brand`, this is WRITABLE by every tenant straight
   * through `/api/products` (create/update) — it moved off the seller-only marketplace-details
   * route, which no longer accepts it. Optional on its own; only required (by the server, and
   * mirrored client-side) when either of the packaging fields below is set.
   */
  unitOfMeasure?: string
  /**
   * How this product is packaged or sold, if at all, as a `role: "PACKAGING"` code from the
   * same fixed list (e.g. `"BAG"`, `"CARTON"`). Pairs with {@link packagingSize} to mean
   * something ("BAG" + 50 = a 50kg bag, given `unitOfMeasure: "KG"`) — both or neither, enforced
   * by the server and mirrored client-side. Blank for goods sold loose with no packaging concept.
   */
  packagingUnit?: string
  /** How many of `unitOfMeasure` are in one `packagingUnit`. Renamed from the old `unitCount`. */
  packagingSize?: number | null
  /**
   * The closed list of units a quantity for this product may be entered in — `UNIT_UX_CONTRACT.md`
   * §2.3. Server-composed from §2.1 steps 1, 2 and 4 (the stock unit, the product's own pack, and
   * the same-category base units); a SUPPLIER's own pack is step 3 and appears only on
   * `ProductVendor.unitOptions`, since it is only meaningful once a supplier has been chosen.
   *
   * Optional because the API omits null fields and because a response predating this field must
   * not break the UI — `unitSet.unitOptionsForProduct` prefers this list verbatim when it is
   * present (the server is the authority; its list is what request validation runs against) and
   * derives the same set locally when it is not.
   */
  unitOptions?: UnitOption[]
  imageUrl: string | null
  /**
   * The name of this product's preferred vendor — whichever `ProductVendor` row (see
   * `features/products/vendors/types.ts`) currently has `isPreferred: true`, or `null` when the
   * product has no vendors at all, or has vendors but none is pinned (a valid resting state, not
   * an error — see the Vendors tab). Replaces the old single `companyVendorId`/`companyVendorName`/
   * `companyVendorKind` trio now that a product can have many vendors: a plain product row can no
   * longer point at "the" supplier, only at whichever one is preferred right now. Read-only here —
   * set it from the Vendors tab's preferred toggle, not from this type.
   */
  preferredVendorName: string | null
  /**
   * The company's own category for this product (`/api/company-categories`), if it has one.
   * Both are omitted from the JSON when the product is uncategorised (the API drops null fields),
   * so compare with `== null`, never `=== null`.
   */
  categoryId?: string | null
  categoryName?: string | null
  /** Its group (V119): the same product in other sizes or colours. Absent when on its own (`== null`). */
  groupId?: string | null
  groupName?: string | null
  /** "Show on shared catalogue" (V120): false keeps it off the branch's catalogue link. */
  onCatalogue?: boolean
  active: boolean
  isLowStock: boolean
  createdAt: string
  updatedAt: string
  /**
   * Multiple branches (V52): this product at each branch the person sees - the product page only, at
   * a company with more than one branch. Absent otherwise (`== null`).
   */
  branchStock?: BranchFigure[]
  /**
   * Areas inside a branch (V60): this product in each area that keeps stock, at each branch the person
   * sees that has areas - "Store 30 · Kitchen 6". Absent otherwise (`== null`).
   */
  areaStock?: AreaFigure[]
  /** The product's own units (UNITS_PLAN.md Part 1, API V82): "1 Derica = 0.6 kg". Hidden ones were used. */
  measures?: ProductMeasure[]
  /** Where a stock-out, count, move or quick mode starts for it (Part 2): a measure, a unit or a pack key. */
  usedInUnit?: string | null
  /** The units a count of it opens in (V84), as unit keys. Absent or empty: its pack and its usual unit. */
  countIn?: string[]
  /**
   * V123 (SELL_IN_UNITS_PLAN.md): the units it is sold in, as unit keys, the first what a sale opens in. Absent or
   * empty: every unit.
   */
  sellIn?: string[]
  /** V123: a price typed for one of a unit other than the main price's, by unit key ("KEG:10": 70000). */
  unitPrices?: Record<string, number>
  /**
   * When each area of the branches the phone carries last counted it - a branch's only area too - and how it was
   * typed (2026-11-10): the count list's "Counted today". The phone's catalogue only; absent when never counted.
   */
  counts?: { areaId: string; at: string; countedAs?: { unit: string; quantity: number }[] }[]
  /** Made here, not kept in stock (API V90, selling till Step 4). Absent: kept in stock. */
  madeHere?: boolean
  /** A made-here item's rough cost to make one, until a recipe works it out. */
  estimatedCost?: number | null
  /** Which branches it is for (API V92): every branch, or these. */
  forAllBranches?: boolean
  forBranchIds?: string[]
  /**
   * V107: its own price in each set of branch prices that has one; absent otherwise. A branch whose set isn't here
   * uses `unitPrice`, the main price. Read through `priceAt`, never directly.
   */
  branchPrices?: BranchListPrice[]
  warnings?: string[] | null
  /**
   * True when `packagingUnit`/`packagingSize` above are the DEFAULT among more than one distinct
   * pack shape in play for this product — its own plus every vendor's `ProductVendorPack` rows
   * (batched server-side; see `ProductManagementService.hasMultiplePacksFor`). `false`, never
   * absent, when this product's pack is the only one — the Overview "Pack" row and the inventory
   * list use it to decide whether "(default)" and a link to the Vendors tab earn their place.
   */
  hasMultiplePacks?: boolean
  /**
   * How much of this is on an OPEN expected delivery and has not arrived yet
   * (`BULK_IMPORT_CX_PLAN.md` task 3.1), in this product's own stock unit — the same unit
   * {@link quantityOnHand} is in, so the two can honestly sit beside each other. Orders written
   * in packs are converted server-side; ten 50 kg bags arrive here as 500, never as 10.
   *
   * Deliberately NOT part of {@link incomingQuantity} and never added to it: that one is paid for
   * through the marketplace and settled against a real ledger, this one is a promise a supplier
   * made on the phone. Merging the two would put a guess into a number the marketplace treats as
   * final.
   *
   * Absent — not zero — when nothing is coming, because the API omits null fields. Compare with
   * `== null`, never `=== null`.
   */
  expectedQuantity?: number
  /**
   * Sent from another branch and not yet received (MULTI_BRANCH_UX_PLAN.md §5.9) - set on the phone by
   * `scopeProduct` from the branch figures, never sent by the API on the product itself. Beside the
   * figure, never in it (rule 5).
   */
  transferOnTheWay?: number
}

/** Mirrors Spring Data's Page<T> JSON shape. */
export interface PageResponse<T> {
  content: T[]
  totalElements: number
  totalPages: number
  number: number
  size: number
  first: boolean
  last: boolean
}

export type ProductStatusFilter = 'all' | 'active' | 'inactive'

/**
 * The Inventory page's stock-level filter chips (`UX_CONSISTENCY_DESIGN_PLAN.md`, Pattern B) —
 * mirrors the backend's `StockStatus` enum exactly. `OUT` wins over `LOW` server-side wherever a
 * product has zero on hand and a threshold set, so these three partition the catalog with no
 * product counted under more than one chip.
 */
export type StockStatusFilter = 'OK' | 'LOW' | 'OUT'

export interface ProductListParams {
  search?: string
  /** The branch to list for; left out, the one this phone is viewing (Search passes it: see finders.ts). */
  branchId?: string
  active?: boolean
  /** Only products in this company category. */
  categoryId?: string
  stockStatus?: StockStatusFilter
  /** Products with (true) or without (false) a selling price - API V47's `hasSellingPrice`. */
  hasSellingPrice?: boolean
  page?: number
  size?: number
  sort?: string
}

/**
 * The first `ProductVendor` row, folded into product creation per §7.1 of the multi-vendor
 * inventory design ("first vendor + cost + quantity in the same screen, not a separate step").
 * Sent only inside {@link ProductFormPayload.initialVendor} on CREATE — an existing product's
 * vendors are added/edited from the product detail page's Vendors tab, never through this form.
 *
 * <p>When present, the server atomically creates the product, this first `ProductVendor` row
 * (marked preferred), and an opening stock-in movement for `quantity` at `cost`. `vendorSku`,
 * `packagingUnit` and `packagingSize` describe how THIS vendor packages/codes the item, which
 * may differ from the product's own base unit — all three are optional and this form does not
 * collect them yet, so they are simply omitted rather than duplicated from the product's own
 * fields.
 */
export interface InitialVendorPayload {
  /** Where the opening stock is (V52); set by `productsApi.create` from the phone's branch. */
  branchId?: string
  /** An entry in this company's own vendor directory (`/app/vendors`). */
  companyVendorId: string
  vendorSku?: string
  /**
   * The opening purchase price, **per ONE stock unit** — `UNIT_UX_CONTRACT.md` §9.2. It lands in
   * `Product.costPrice`, whose own entity doc pins the same basis. Never per pack: an ₦80,000
   * bag of 80 kg is sent as 1,000, and the form echoes the pack figure back so the divide is
   * checkable rather than remembered.
   */
  cost: number
  /**
   * The opening stock-in, **in stock units** — the ledger's own basis, unchanged.
   *
   * The FORM collects it in packs when the product declares one (§9.1's opening stock, §9.3's
   * receiving default), so what a user typed and what arrives here differ by the pack's factor.
   * `ProductFormPage.toStockUnits` is the one place that conversion happens, at §3.1's HALF_UP
   * scale 0.
   */
  quantity: number
  packagingUnit?: string
  packagingSize?: number
}

export interface ProductFormPayload {
  /** "Add another like this": with no photo sent, the server uses this product's photo. */
  photoFromProductId?: string
  /** Made here, not kept in stock (API V90): create only, and only with "Sell things you make" on. */
  madeHere?: boolean
  /** A made-here item's rough cost to make one. */
  estimatedCost?: number
  /** Which branches it is for (V92): these, or every branch with `allBranches`. */
  branchIds?: string[]
  allBranches?: boolean
  /**
   * V107: its own price at branches with their own prices, typed per the main price's unit; null takes a branch
   * back to the main price. One branch of each set of prices is enough: the set is shared.
   */
  branchPrices?: { branchId: string; price: number | null; unitPrices?: Record<string, number> }[]
  /** V123: the units it is sold in, the whole list, as unit keys; empty is every unit. */
  sellIn?: string[]
  /** V123: a price for one of each unit other than `unitPriceUnit`'s, the whole map; empty takes them off. */
  unitPrices?: Record<string, number>
  name: string
  sku: string
  description?: string
  /**
   * Optional at the wire level for every tenant — the server enforces "required for a
   * marketplace seller" itself (400 `UnitPriceRequiredException` if omitted) and silently
   * discards it for anyone else. Client-side, `ProductFormPage` still enforces "required for a
   * vendor" BEFORE submitting, for a faster and field-attributed error than that 400 gives.
   */
  unitPrice?: number
  /**
   * Which of the product's units `unitPrice` is per (API V47): a pack code such as `"CARTON"` for
   * "5,000 a carton". Omitted means the stock unit - what every caller before it meant.
   */
  unitPriceUnit?: string
  /**
   * A `role: "BASE"` code from `GET /api/products/units-of-measure` (e.g. `"KG"`), or omitted.
   * Required (the server 400s with `PackagingRequiresUnitOfMeasureException`) whenever either
   * packaging field below is set; optional on its own.
   */
  unitOfMeasure?: string
  /**
   * A `role: "PACKAGING"` code from the same list (e.g. `"BAG"`), or omitted. Must be sent
   * together with {@link packagingSize} or not at all — the server 400s
   * (`PackagingUnitAndSizeRequiredTogetherException`) if only one arrives.
   */
  packagingUnit?: string
  /** Renamed from the old `unitCount`. */
  packagingSize?: number
  /** The product's own units, the whole list (UNITS_PLAN.md Part 1). One left out that was used is hidden. */
  measures?: ProductMeasure[]
  /** Where stock-outs and counts start (Part 2): a measure, a unit or a pack key; blank is the stock unit. */
  usedInUnit?: string
  /** The units a count opens in (V84), the whole list; empty goes back to the pack and the usual unit. */
  countIn?: string[]
  // No `costPrice` here: the product's cost is a server-computed weighted-average rollup from
  // actual purchases (see MULTI_VENDOR_INVENTORY_DESIGN.md §5.3), never a value this form
  // submits. It is still read-only on `Product` above, for the detail page to display.
  /** In STOCK UNITS, like `Product.lowStockThreshold` — the form collects it in packs (§9.1)
   *  and converts before it reaches this payload. See `ProductFormPage.toStockUnits`. */
  lowStockThreshold?: number
  /**
   * Create-only, and optional — a product may be created with zero stock and no vendor at all
   * (e.g. cataloguing ahead of a first delivery). See {@link InitialVendorPayload}. Replaces the
   * old flat `companyVendorId` field: a product no longer has ONE supplier, it has many
   * `ProductVendor` rows, and this is only how the FIRST one gets created.
   */
  initialVendor?: InitialVendorPayload
  /** Create only (2026-11-10): its suppliers, several at once, each with its pack and price per stock unit. */
  suppliers?: { companyVendorId: string; cost?: number; packagingUnit?: string; packagingSize?: number }[]
  /** Create only: what's on the shelf as it's added, in stock units, and who it was bought from if anyone. */
  openingStock?: { quantity: number; companyVendorId?: string; branchId?: string }
  /**
   * A company category id. On create, omitted means uncategorised. On update, omitted means
   * "leave it as it is" — removing a category takes {@link ProductUpdatePayload.clearCategory}.
   */
  categoryId?: string
  /** Its group (V119). On update, absent leaves it; taking it out of its group takes `clearGroup`. */
  groupId?: string
  /** "Show on shared catalogue" (V120). Absent: on when made, left as it is on update. */
  onCatalogue?: boolean
}

export type UnitOfMeasureCategory = 'COUNT' | 'WEIGHT' | 'VOLUME' | 'LENGTH'

/**
 * `BASE` — what something is fundamentally measured in (every WEIGHT/VOLUME/LENGTH entry, plus
 * the single generic `PIECE` COUNT entry). `PACKAGING` — how something is packaged or sold (the
 * other 18 COUNT entries: Bag, Carton, Box, ...). Splits the one fetched list into the two
 * picker option-sets the product form needs — see `useUnitOfMeasureOptions`.
 */
export type UnitOfMeasureRole = 'BASE' | 'PACKAGING'

/** One entry of the fixed list at `GET /api/products/units-of-measure` — the source of truth. */
export interface UnitOfMeasureOption {
  code: string
  label: string
  category: UnitOfMeasureCategory
  /**
   * The unit's DECLARED role. Useful for grouping a picker; **not** the right filter for deciding
   * what may go in a stock-unit or pack field — use `canBeStockUnit`/`canBePack` for that.
   */
  role: UnitOfMeasureRole
  /** May be a product's stock unit. Served by the API so no client re-derives the rule. */
  canBeStockUnit?: boolean
  /**
   * May be a product's pack. True for every COUNT unit, including `PIECE`, whose declared role is
   * BASE — a turmeric sold in 34 g pieces is `G` + `PIECE` + 34, and filtering the pack picker on
   * `role === 'PACKAGING'` would make that undescribable.
   */
  canBePack?: boolean
  /**
   * The short form a number is written with — `"kg"` for `"Kilogram (kg)"`, `"Piece"` for
   * `"Piece"`. What every quantity on screen is suffixed with, per `UNIT_UX_CONTRACT.md` §2.1
   * step 1, and what a live "50 kg per bag" hint reads from.
   *
   * Served so no client has to keep a second table of which label abbreviates to what — that
   * duplicated table is how the four vocabularies in plan §2 grew. `unitSet.resolveUnitSymbol`
   * prefers this and falls back to parsing the label's parenthetical, so a response that predates
   * it still renders correctly. Optional because the API omits null fields.
   */
  symbol?: string
  /**
   * How many of this category's canonical unit one of these is — `UNIT_UX_CONTRACT.md` §2.2.
   * `WEIGHT: MG 0.000001 · G 0.001 · KG 1 · T 1000`, and so on per category.
   *
   * Exists so a KG product can accept a delivery expressed in tonnes: the factor from `A` to a
   * stock unit `B` is `A.factorToCanonical / B.factorToCanonical`, only ever within one
   * `UnitOfMeasureCategory` (cross-category is not a conversion and must never be offered).
   * Until this landed, `UnitOfMeasure` GROUPED kg/g/t by category while storing no factors — so
   * the picker looked like a conversion existed when none did (plan §3's P1-7).
   *
   * Absent for every PACKAGING-role constant: a Bag is not a fixed amount of anything, and its
   * factor comes from a product's `packagingSize`, never from the unit itself. Optional here
   * because the API omits null fields (Jackson NON_NULL) — compare with `== null`.
   */
  factorToCanonical?: number | null
}

/**
 * One enterable unit for a product — `UNIT_UX_CONTRACT.md` §2, the one new abstraction.
 *
 * A product's **unit set** is the closed list of these a quantity for that product may be
 * entered in. It is derived, never stored: see §2.1's algorithm, implemented on this side in
 * `features/products/unitSet.ts` and served on `ProductResponse.unitOptions` /
 * `ProductVendorResponse.unitOptions`.
 *
 * Every quantity entry point in the app draws its unit choices from a set of these and nothing
 * else. The old "full list of all ~30 units" pickers were deleted rather than repaired: a unit
 * with no conversion factor is not an alternative unit, it is an unanswerable question, and
 * offering one is what produced the reported complaint (plan §3's P1-1 and P1-3).
 */
export interface UnitOption {
  /** A `UnitOfMeasure` code — the product's stock unit code, or a packaging code like `"BAG"`.
   *  Empty string only in §2.1's single-entry set for a product with no stock unit at all. */
  code: string
  /** What a picker shows: §1's Pack phrase (`"Bag of 50 kg"`) for a pack, or the stock unit's
   *  short symbol (`"kg"`). Never a raw code — `"KG"` is our vocabulary, not the reader's. */
  label: string
  /** Multiply an entered quantity by this to reach stock units; divide an entered PRICE by it
   *  to reach a per-stock-unit price (§3.2). Always present and always > 0 — that guarantee is
   *  the whole point of the type. */
  factorToStockUnit: number
  isStockUnit: boolean
  /**
   * True when this option is a PACK (§2.1 steps 2–3), false for the stock unit and for step 4's
   * same-category base units. Mirrors the server's `UnitOption.isPack`.
   *
   * What it is for: "the ways this product is actually bought and sold" is `isStockUnit || isPack`,
   * and that is the set a quantity control should offer. Step 4's `g`/`t`/`cm` are real
   * conversions but not how anyone describes a delivery, and putting them in the same dropdown is
   * what made it read "mm · or Dozen of 12 mm · or cm · or m" — four options where two are the
   * answer. The spreadsheet already draws this line (`how_you_count_it` prints steps 1–3 only);
   * this is the same line on screen.
   */
  isPack?: boolean
  /** One of the product's own units, a derica or a cup (UNITS_PLAN.md Part 1): set once on the product. */
  isMeasure?: boolean
  /** Exactly one `true` per set — what a form preselects. The product's own pack if it has one,
   *  else the stock unit. */
  isDefault: boolean
}

/**
 * One of a product's own units (UNITS_PLAN.md Part 1): what the kitchen calls it and how much of the stock unit one
 * holds - "Derica", 0.6 (kg). The same every time, unlike a pack, so it is set once on the product.
 */
export interface ProductMeasure {
  name: string
  size: number
  /** Used, then taken off (Part 3): kept so the past still reads, never offered for new entries. */
  hidden?: boolean
}

/** Body for `POST /api/products/unit-of-measure-requests` — the "can't find your unit?" form. */
export interface UnitOfMeasureRequestPayload {
  requestedUnit: string
  note?: string
}

export interface ProductUpdatePayload extends Partial<ProductFormPayload> {
  /** Takes a made-here item's rough cost off (V90). */
  clearEstimatedCost?: boolean
  active?: boolean
  removeImage?: boolean
  /** Removes the product's category. Needed because an absent `categoryId` leaves it unchanged. */
  clearCategory?: boolean
  /** Takes the product out of its group (V119). */
  clearGroup?: boolean
  /**
   * Takes the selling price off (API V47) - a company that no longer sells this product. Needed for
   * the same reason as `clearCategory`: an absent `unitPrice` leaves it unchanged.
   */
  clearUnitPrice?: boolean
  // No `clearCompanyVendor` (or `companyVendorId`) here anymore — there is no flat per-product
  // supplier field left to clear. An existing product's vendors are added, edited and unlinked
  // from the product detail page's Vendors tab (`ProductVendor` rows), not through this payload.
  // `initialVendor`, inherited from `ProductFormPayload`, is create-only in practice: an update
  // has no use for it and `ProductFormPage` never populates it outside the create form.
}

/**
 * TRANSFER_OUT / TRANSFER_IN: stock sent to, or received from, another branch (V53). MOVE: a line of a
 * move between two areas of a branch (V63) - in the lists only, never a ledger row; it changes no
 * branch figure.
 */
export type MovementType = 'IN' | 'OUT' | 'ADJUSTMENT' | 'TRANSFER_OUT' | 'TRANSFER_IN' | 'MOVE'

export interface StockMovement {
  /** Where it happened (V51). Absent from an older API. */
  branchId?: string
  /** Areas (V60): the area of that branch it happened in; absent on rows from before areas. */
  areaId?: string
  /** A give to an area that uses what it's given (V63): that area - "Used at Housekeeping". */
  usedAreaId?: string
  /**
   * Written by a stock count (Part 3.5): a kitchen's count records what it found short as a Used stock-out,
   * which reads "Used at Kitchen · count". Absent on everything else.
   */
  count?: boolean
  /** A MOVE row: where it went (`areaId` is where it came from), the move, and both areas by name. */
  toAreaId?: string
  moveId?: string
  areaName?: string
  toAreaName?: string
  id: string
  productId: string
  /**
   * The V28 report fields. Present on `GET /api/stock/movements`, which fetch-joins the product;
   * absent on `GET /api/products/{id}/stock/history`, where the caller already knows which
   * product it asked about. Optional rather than `| null` because the API omits null fields
   * entirely (`default-property-inclusion: non_null`).
   */
  productName?: string
  productSku?: string
  unitOfMeasure?: string
  movementType: MovementType
  quantity: number
  unitPriceAtTime: number | null
  note: string | null
  createdByUserId: string | null
  /** Who recorded it: "Amaka Obi", or their username when no name was given. Absent on older APIs. */
  createdByName?: string
  /**
   * ⚠️ Two different questions, and they must not be used interchangeably. `occurredAt` is when
   * the delivery or sale actually HAPPENED; `createdAt` is when the row was WRITTEN. They are
   * equal for anything recorded as it happens, and differ for anything bulk-imported or
   * backdated. Anything showing a user "when did this arrive" wants `occurredAt` — which is also
   * what the report's date range filters on.
   */
  occurredAt?: string
  createdAt: string
  /**
   * `quantity × unitPriceAtTime`, computed server-side so the rows and the totals beside them are
   * the same arithmetic.
   *
   * ⚠️ Absent — never zero — when the movement recorded no price (every ADJUSTMENT, a free
   * sample, a delivery entered before anyone knew what it cost). Render an em dash, never ₦0.00:
   * "we don't know what this was worth" is a different claim from "it was worth nothing".
   */
  lineValue?: number
  /**
   * Multi-vendor inventory extension (design spec §5.2) — set on `IN` rows only, once the
   * backend module lands. Deliberately optional/undefined-safe: today's `GET .../stock/history`
   * may not send these yet, and callers (the stock-out advanced lot picker) must degrade to
   * "vendor unknown" rather than crash when they're absent.
   */
  companyVendorId?: string
  companyVendorName?: string
  packagingUnit?: string
  packagingSize?: number | null
  /**
   * What the human actually typed for this delivery — "10 bags at ₦28,000/bag" — kept beside
   * `quantity`/`unitPriceAtTime` (base units, per stock unit) rather than replacing them
   * (`UNIT_UX_CONTRACT.md` §7 non-negotiable 3). Null on OUT/ADJUSTMENT and on any IN entered
   * directly in the stock unit — same absence rule as `packagingUnit`/`packagingSize`, which is
   * what `enteredUnit` equals whenever both are present.
   */
  enteredUnit?: string
  enteredQuantity?: number | null
  enteredUnitPrice?: number | null
  /** Why a stock-out happened (API V46). Absent on every other row, and on a stock-out with no reason given. */
  outReason?: OutReason
  /** What a sale line went for, exactly as charged (API V45). Absent for anything else. */
  saleAmount?: number
  /** The sale line this row cancels (a sale cancelled later puts the stock back). */
  reversesMovementId?: string
  /** The sale line this row adds a price to (no stock moves). */
  correctsMovementId?: string
}

export interface CheaperVendorHint {
  companyVendorId: string
  companyVendorName: string
  unitPrice: number
  savingsPerUnit: number
}

export interface StockOutBreakdownLine {
  companyVendorId: string
  companyVendorName: string
  inMovementId: string
  inMovementCreatedAt: string
  quantity: number
}

export interface StockMutationResponse {
  product: Product
  movement: StockMovement | null
  /** True when this stock-in created the product's first `ProductVendor` row for this vendor. */
  vendorIsNewToProduct?: boolean
  /** Informational only — never auto-switched. Null/absent when no cheaper alternative exists. */
  cheaperVendorHint?: CheaperVendorHint | null
  /** Stock-out only — the FIFO (or manually-overridden) lot allocation, by vendor and delivery. */
  breakdown?: StockOutBreakdownLine[]
}

export interface StockInPayload {
  /**
   * The branch this was recorded at (V51). Stamped by `submitStockWrite` when the write is made, from
   * the phone's working branch, so a later switch never moves a queued write. Absent at a one-branch
   * company: the server's only branch, and the request exactly what it was before branches.
   */
  branchId?: string
  /**
   * The area of that branch it happened in (V60): chosen on the sheet at a branch with two or more
   * areas that keep stock. Absent otherwise - the server's only area, or its delivery area for stock in.
   */
  areaId?: string
  quantity: number
  /** Which of the product's configured units the quantity was entered in — omit for base unit. */
  unit?: string
  unitPrice?: number
  /** Required once the product has ≥1 `ProductVendor` row. */
  companyVendorId?: string
  /** Nullable snapshot of what was actually delivered — may differ from the vendor's default. */
  packagingUnit?: string
  packagingSize?: number
  note?: string
}

/**
 * Why a stock-out happened (API V46, `SELLING_PRICE_PLAN.md` §4.3). Optional everywhere: absent is
 * "No reason given", and nothing on this side ever picks one for the person. Labels live in
 * `features/stock/outReasons.ts`.
 */
export type OutReason = 'SALE' | 'USED' | 'DAMAGED' | 'EXPIRED' | 'LOST' | 'RETURNED_TO_SUPPLIER' | 'OTHER'

export interface StockOutPayload {
  /**
   * The branch this was recorded at (V51). Stamped by `submitStockWrite` when the write is made, from
   * the phone's working branch, so a later switch never moves a queued write. Absent at a one-branch
   * company: the server's only branch, and the request exactly what it was before branches.
   */
  branchId?: string
  /**
   * The area of that branch it happened in (V60): chosen on the sheet at a branch with two or more
   * areas that keep stock. Absent otherwise - the server's only area, or its delivery area for stock in.
   */
  areaId?: string
  quantity: number
  unit?: string
  /** Omitted (simple path) = server computes FIFO. Present = manual per-lot override. */
  allocations?: { inMovementId: string; quantity: number }[]
  note?: string
  /** Why it went out. Omitted when nobody said - never defaulted to "Used". */
  reason?: OutReason
  /**
   * What a sale went for, per ONE of `unit` (the unit counted in) - the server multiplies by the
   * quantity as typed, so a carton at 5,000 is 5,000. A price with no reason is a sale (API V46).
   */
  unitPrice?: number
  /** The sale this line belongs to (API V46) - made on the phone when the sale starts. */
  saleId?: string
  /** What the whole line went for, when a total was typed rather than a price each - kept exactly. */
  lineTotal?: number
  /**
   * How the customer paid for the sale this line is part of (API V88, selling till Step 1): the same on
   * every line of a basket; the server keeps the first to arrive.
   */
  paymentMethod?: 'CASH' | 'TRANSFER' | 'CARD'
  /** Step 12 (V96): the account a transfer came into. */
  paymentAccountId?: string
  /** A line sent to a table's bill (V99): its key, the meal a side goes with, its note for the kitchen. */
  billLine?: { lineKey: string; withKey?: string; note?: string; /** One Send: its lines share one ticket per area (V102). */ sendKey?: string }
  /** A counter sale's line for the kitchen (V109): what's made in another area goes on its ticket, a side with its meal. */
  counterLine?: { lineKey: string; withKey?: string; note?: string }
}

// `ProductVendor` / `ProductVendorPriceTier` (GET /api/products/{productId}/vendors) live in
// `features/products/vendors/types.ts`, not here — that's the sibling Vendors-tab module's file,
// already the richer/canonical version (adds `productId`, `createdAt`/`updatedAt`). Import from
// there rather than redeclaring a second, drifting copy here.

export interface StockAdjustmentPayload {
  newQuantity: number
  note: string
}

export interface ProductRowError {
  row: number
  column: string
  message: string
}

export interface BulkUploadResponse {
  createdCount: number
  products: Product[]
}

export type SkuResetCadence = 'NEVER' | 'YEARLY' | 'MONTHLY'

/**
 * A tenant's automatic SKU generation config — GET/PUT `/api/products/sku-settings`.
 *
 * `pattern` is the single source of truth for both the Simple and Advanced tabs in {@link
 * ProductSkuSettingsPage} — there is no separate stored "mode". A tenant that has never
 * configured this feature gets the implicit default (`enabled: false, pattern: '', resetCadence:
 * 'NEVER'`) rather than a 404 — see `ProductSkuSettingsService.get` on the backend.
 */
export interface ProductSkuSettings {
  enabled: boolean
  pattern: string
  resetCadence: SkuResetCadence
}

export type UpdateProductSkuSettingsPayload = ProductSkuSettings

/**
 * A non-committing peek at the next SKU — GET `/api/products/sku-preview`. Never advances the
 * real counter.
 *
 * `nextSequence` is the one part of this that only the server knows — the create-product form
 * fetches it once per page load and re-renders `sku` locally (`renderSku`, `skuPattern.ts`) as
 * the product name changes, rather than calling this endpoint on every keystroke: everything
 * else the pattern needs (the pattern string itself, the current date) the client already has or
 * can compute.
 */
export interface SkuPreview {
  sku: string
  nextSequence: number
}

/** A product's own price in one set of branch prices (V107): per stock unit, and as typed with its unit. */
export interface BranchListPrice {
  priceListId: string
  unitPrice: number
  unitPriceEntered?: number | null
  unitPriceEnteredUnit?: string | null
  /** V123: its own prices per unit in this set, by unit key. */
  unitPrices?: Record<string, number> | null
}
