/**
 * Mirror of the backend permission codes (Flyway V1, V5 and V6). Adding a code here does not
 * grant anything — the server is the sole authority — it only lets the UI hide what a call
 * would be rejected for anyway.
 */
export const PERMISSIONS = {
  MANAGE_USERS: 'MANAGE_USERS',
  MANAGE_ROLES: 'MANAGE_ROLES',
  MANAGE_PRODUCTS: 'MANAGE_PRODUCTS',
  VIEW_PRODUCTS: 'VIEW_PRODUCTS',
  MANAGE_INVENTORY: 'MANAGE_INVENTORY',
  VIEW_ANALYTICS: 'VIEW_ANALYTICS',

  /**
   * Receive/issue stock — POST .../stock/stock-in and .../stock-out (V27). Split out of
   * MANAGE_INVENTORY so a role can be given one, both, or neither: separation of duties between
   * who receives deliveries and who issues stock out. Everything else the stock ledger does
   * (adjustments, history, the lot list, movements, the cost-basis report) still runs on
   * MANAGE_INVENTORY unchanged — see StockController.
   */
  STOCK_IN: 'STOCK_IN',
  STOCK_OUT: 'STOCK_OUT',

  /**
   * Edit the caller's own company record — PUT /api/company. Granted to OWNER alone (V7).
   * Reading the company (GET /api/company) is deliberately ungated on the backend, so this
   * code gates the *edit affordance* on the company settings page, never the page itself.
   */
  MANAGE_COMPANY_PROFILE: 'MANAGE_COMPANY_PROFILE',

  /**
   * Unlock and hand-edit a single product's SKU when automatic generation is on for the
   * tenant — PUT /api/products/{id} (V23). Granted to OWNER and PROCUREMENT_MANAGER, the same
   * two roles MANAGE_PRODUCTS goes to. Without it, a MANAGE_PRODUCTS holder can still create
   * and edit products in every other way; the SKU field alone stays locked while auto-generation
   * is on, and the server (not this flag) is what actually enforces that on PUT.
   */
  PRODUCT_SKU_OVERRIDE: 'PRODUCT_SKU_OVERRIDE',

  // Marketplace — buyer side (contract §4.11).
  BROWSE_MARKETPLACE: 'BROWSE_MARKETPLACE',
  PLACE_ORDERS: 'PLACE_ORDERS',
  VIEW_ORDERS: 'VIEW_ORDERS',
  MANAGE_DELIVERY_ADDRESSES: 'MANAGE_DELIVERY_ADDRESSES',
  RECEIVE_DELIVERIES: 'RECEIVE_DELIVERIES',
  // See every branch's stock, read-only (V52 gave it that meaning; owners hold it).
  VIEW_ALL_BRANCHES: 'VIEW_ALL_BRANCHES',

  /**
   * Multiple branches (V52, MULTI_BRANCH_UX_PLAN.md rule 6 and §5.14). VIEW_ALL_BRANCHES above is
   * read-only: open any branch, record at none outside one's own. WORK_AT_ALL_BRANCHES records at
   * every branch, new ones included. MANAGE_BRANCHES adds, renames and closes them.
   * CHANGE_SELLING_PRICES is split out of MANAGE_PRODUCTS: one price serves every branch.
   */
  WORK_AT_ALL_BRANCHES: 'WORK_AT_ALL_BRANCHES',
  MANAGE_BRANCHES: 'MANAGE_BRANCHES',
  CHANGE_SELLING_PRICES: 'CHANGE_SELLING_PRICES',
  /** V53: send stock to another branch. Given to every role holding STOCK_OUT; can be taken away. */
  SEND_STOCK: 'SEND_STOCK',
  /** V126: add and change expenses. Given to every role with VIEW_ANALYTICS; on its own, sees only their own. */
  RECORD_EXPENSES: 'RECORD_EXPENSES',
  /** V120 (GADGET_SELLERS_PLAN.md §9.8): send the catalogue link and links to picked products. Given to every role with MANAGE_PRODUCTS. */
  SHARE_PRODUCTS: 'SHARE_PRODUCTS',
  /**
   * V89 (selling till Step 3): cancel any sale at any time, and approve or decline a cashier's request to.
   * Given to every role holding MANAGE_INVENTORY. Without it, a cashier cancels only their own sale in its
   * first two minutes, and asks after that.
   */
  CANCEL_SALES: 'CANCEL_SALES',
  /**
   * V78 (PURCHASE_ORDER_PLAN.md section 11.5): make purchase orders that wait for approval, or approve
   * and send them. Both given to every role holding MANAGE_INVENTORY; an owner takes SEND away from a
   * role that should only ask.
   */
  CREATE_PURCHASE_ORDER: 'CREATE_PURCHASE_ORDER',
  SEND_PURCHASE_ORDER: 'SEND_PURCHASE_ORDER',

  /**
   * The buying company's own vendor directory — `/api/company-vendors` (V11).
   *
   * Two codes because reading is wider than writing, mirroring the backend seeding exactly:
   * VIEW_VENDORS goes to OWNER, PROCUREMENT_MANAGER, FINANCE_OFFICER and INVENTORY_OFFICER —
   * finance reconciles against what was paid, inventory needs to know where stock came from.
   * MANAGE_VENDORS is OWNER and PROCUREMENT_MANAGER only: maintaining the supplier list is a
   * procurement decision. STOREKEEPER holds neither, so the nav entry does not render for them.
   *
   * Note what MANAGE_VENDORS does *not* buy: a VERIFIED entry (one created automatically when the
   * company bought from a ProcurePal seller) is still not editable by anybody, whatever their
   * role — the server answers 409. The UI hides the edit affordance on those rows from the
   * `editable` flag the server sends, not from this permission.
   */
  VIEW_VENDORS: 'VIEW_VENDORS',
  MANAGE_VENDORS: 'MANAGE_VENDORS',

  // Marketplace — ProcurePal side. Every tenant's OWNER holds these, so they are NEVER
  // sufficient on their own: the route must also be behind RequirePlatformOwner, mirroring
  // the second, independent platform-owner guard on the backend (contract §6).
  MANAGE_MARKETPLACE: 'MANAGE_MARKETPLACE',
  MANAGE_MARKETPLACE_ORDERS: 'MANAGE_MARKETPLACE_ORDERS',
  VIEW_MARKETPLACE_ANALYTICS: 'VIEW_MARKETPLACE_ANALYTICS',

  /**
   * A seller's OWN sales figures — `/api/vendor/analytics/*` (V11 seeded the code, and the
   * vendor workspace is what finally serves it).
   *
   * The asymmetry to know about: the VENDOR role holds this and NOT
   * VIEW_MARKETPLACE_ANALYTICS (which means the whole marketplace, every seller's revenue).
   * ProcurePal's staff hold the opposite pair — the old code, not this one — even though
   * ProcurePal has own-sales numbers like any seller. The API therefore accepts EITHER code
   * and relies on its seller guard, and any UI check here must do the same: gating a sales
   * screen on this code alone hides it from the platform owner.
   */
  VIEW_OWN_SALES_ANALYTICS: 'VIEW_OWN_SALES_ANALYTICS',
} as const

export type Permission = (typeof PERMISSIONS)[keyof typeof PERMISSIONS]
