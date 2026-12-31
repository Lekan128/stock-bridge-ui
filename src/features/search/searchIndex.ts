import { PERMISSIONS, type Permission } from '@/auth/permissions'

/**
 * What Search knows about pages (SEARCH_PLAN.md §3). Records (products, suppliers, purchase orders) are found by
 * asking the API: see finders.ts. Settings lines are in settingsLines.ts.
 *
 * Every page under /app must be decided here, or the build stops (scripts/check-search-index.mjs):
 *
 * - A page in the menu (navConfig.ts) is found by its menu name with no step to remember; MENU_PAGE_WORDS gives it a
 *   line saying what it is, and the other words people type for it.
 * - A page that isn't in the menu but people look for goes in EXTRA_PAGES, with the same rules the route has
 *   (permissions, and whether the company sells or has branches).
 * - A page Search should never offer goes in NOT_SEARCHABLE, with the reason: one record's page (found as that
 *   record), a step inside a job, a page only reached from another.
 *
 * Renaming a page? Keep its old name in its words, so people who learned it still find it.
 */
export interface PageWords {
  /** One line saying what the page is, shown under its name. */
  description: string
  /** Other words people type for it. Lower case. */
  words: string[]
}

/** Menu pages, by path: what each is, and the other words people use for it. */
export const MENU_PAGE_WORDS: Record<string, PageWords> = {
  '/app': { description: 'Today at a glance', words: ['home', 'dashboard', 'overview'] },
  '/app/sell': { description: 'Your till: ring up a sale', words: ['till', 'sell', 'sale', 'pos', 'checkout', 'cashier'] },
  '/app/products': { description: 'Every product and how much you have', words: ['inventory', 'stock', 'products', 'items', 'store'] },
  '/app/sales': { description: 'What was sold, day by day', words: ['takings', 'revenue', 'sales report', 'receipts'] },
  '/app/expenses': {
    description: 'What you spend, and the profit after it',
    words: ['expense', 'profit', 'costs', 'spending', 'rent', 'salaries', 'salary', 'wages', 'diesel', 'fuel', 'bills', 'net profit'],
  },
  '/app/tickets': { description: 'Orders the kitchen and bar are making', words: ['kitchen', 'bar', 'orders', 'chef'] },
  '/app/stock-movements': {
    description: 'Every change to your stock, with who and why',
    words: ['history', 'adjustments', 'spoilt', 'damaged', 'waste', 'losses', 'ledger', 'movements'],
  },
  '/app/transfers': { description: 'Stock sent between branches', words: ['send stock', 'move stock', 'transfer'] },
  '/app/users': { description: 'The people who use the app', words: ['staff', 'team', 'employees', 'invite', 'people'] },
  '/app/roles': { description: 'What each role can open', words: ['roles', 'permissions', 'access', 'privileges'] },
  '/app/company': { description: 'Your company’s name, logo and Business ID', words: ['logo', 'business', 'business id', 'currency'] },
  '/app/settings': { description: 'Every setting in one place', words: ['preferences', 'options', 'switch', 'turn on'] },
  '/app/orders': { description: 'What you’ve ordered on the marketplace', words: ['marketplace orders', 'orders'] },
  '/app/addresses': { description: 'Where marketplace orders are delivered', words: ['delivery address', 'address'] },
  '/app/vendors': { description: 'Who you buy from', words: ['supplier', 'suppliers', 'vendor', 'vendors'] },
  '/app/purchase-orders': { description: 'Orders you send your suppliers', words: ['po', 'purchase order', 'order', 'buy'] },
  '/app/purchases': { description: 'Everything you’ve bought and received', words: ['receipts', 'bought', 'spend', 'purchases'] },
  '/app/selling/catalogue': { description: 'What you sell on the marketplace', words: ['listings', 'catalogue', 'catalog'] },
  '/app/marketplace/orders': { description: 'Marketplace orders to pack and send', words: ['order queue', 'orders to send'] },
  '/app/selling/analytics': { description: 'Your marketplace sales', words: ['marketplace sales', 'analytics'] },
  '/app/selling/statement': { description: 'What the marketplace owes you', words: ['statement', 'payout', 'settlement'] },
  '/app/selling/pickup-addresses': { description: 'Where couriers collect your orders', words: ['pickup', 'address'] },
  '/app/marketplace/products': { description: 'Every product on the marketplace', words: ['marketplace catalog'] },
  '/app/marketplace/analytics': { description: 'The whole marketplace’s figures', words: ['marketplace analytics'] },
}

export interface ExtraPage extends PageWords {
  path: string
  label: string
  /** Added to the path when opened: "?open=shared-links" opens a sheet, "#share-products" lands on a Settings line. */
  opens?: string
  /** Only while Share products is on (GADGET_SELLERS_PLAN.md §9.8). */
  sharingOnly?: boolean
  /** Only while Groups is on (owner, 2026-12-16): the Settings line still finds the switch when it's off. */
  groupsOnly?: boolean
  /** Any one of these opens it (the route's own rule). None: everyone in the workspace. */
  anyOf?: Permission[]
  /** Only where the company records sales. */
  recordsSalesOnly?: boolean
  /** Only at a company with branches. */
  multiBranchOnly?: boolean
  /** Not for a vendor company (Buying is hidden from them). */
  notForVendors?: boolean
}

/** Pages people look for that aren't in the menu. */
export const EXTRA_PAGES: ExtraPage[] = [
  {
    path: '/app/products/new',
    label: 'Add a product',
    description: 'A new product in your stock',
    words: ['new product', 'create product', 'add product'],
    anyOf: [PERMISSIONS.MANAGE_PRODUCTS],
  },
  {
    path: '/app/products/low-stock',
    label: 'Low-stock products',
    description: 'What’s running low and needs reordering',
    words: ['running low', 'low stock', 'reorder', 'out of stock'],
    anyOf: [PERMISSIONS.VIEW_PRODUCTS],
  },
  {
    path: '/app/products/prices',
    label: 'Price sheet',
    description: 'Every selling price on one sheet',
    words: ['prices', 'selling price', 'price list', 'menu prices'],
    anyOf: [PERMISSIONS.CHANGE_SELLING_PRICES],
  },
  {
    path: '/app/products/groups',
    label: 'Groups',
    description: 'Rename, move or remove your groups of products',
    words: ['groups', 'variants', 'variations', 'sizes', 'colours', 'options'],
    anyOf: [PERMISSIONS.VIEW_PRODUCTS],
    groupsOnly: true,
  },
  {
    path: '/app/products',
    opens: '?open=shared-links',
    label: 'Shared links',
    description: 'Share your catalogue with customers on WhatsApp',
    words: ['share', 'shared links', 'catalogue', 'catalog', 'price list', 'send products', 'whatsapp'],
    anyOf: [PERMISSIONS.SHARE_PRODUCTS],
    sharingOnly: true,
  },
  {
    path: '/app/settings',
    opens: '#share-products',
    label: 'Link names',
    description: 'Change the name in your catalogue link, its prices or WhatsApp number',
    words: ['link name', 'change link', 'catalogue link', 'shop link', 'whatsapp number'],
    anyOf: [PERMISSIONS.MANAGE_COMPANY_PROFILE],
    sharingOnly: true,
  },
  {
    path: '/app/settings',
    opens: '#share-products',
    label: 'Show on shared catalogue',
    description: 'Each product has a switch on its form to keep it off your catalogue link',
    words: ['hide from catalogue', 'hide product', 'show on catalogue', 'catalogue'],
    anyOf: [PERMISSIONS.MANAGE_PRODUCTS],
    sharingOnly: true,
  },
  {
    path: '/app/products/sku-settings',
    label: 'Automatic SKUs',
    description: 'How product codes are made, like RICE-0001',
    words: ['sku', 'skus', 'code', 'product code'],
    anyOf: [PERMISSIONS.MANAGE_PRODUCTS],
  },
  {
    path: '/app/products/count',
    label: 'Count stock',
    description: 'Count what’s on the shelf',
    words: ['stock take', 'stocktake', 'count'],
    anyOf: [PERMISSIONS.MANAGE_INVENTORY],
  },
  {
    path: '/app/products/receive',
    label: 'Record stock you received',
    description: 'A delivery that came without a purchase order',
    words: ['delivery', 'received', 'stock in', 'goods received'],
    anyOf: [PERMISSIONS.MANAGE_INVENTORY],
  },
  {
    path: '/app/products/import',
    label: 'Bulk upload',
    description: 'Add products or stock from a spreadsheet',
    words: ['import', 'upload', 'spreadsheet', 'excel', 'csv', 'bulk'],
    anyOf: [PERMISSIONS.MANAGE_PRODUCTS, PERMISSIONS.MANAGE_INVENTORY],
  },
  {
    path: '/app/quick',
    label: 'Quick mode',
    description: 'Big buttons for the few things you do all day',
    words: ['quick', 'scan', 'buttons'],
    anyOf: [PERMISSIONS.STOCK_IN, PERMISSIONS.STOCK_OUT, PERMISSIONS.MANAGE_INVENTORY],
  },
  {
    path: '/app/sell/today',
    label: 'My sales today',
    description: 'What you’ve sold today',
    words: ['my sales', 'today'],
    anyOf: [PERMISSIONS.STOCK_OUT],
    recordsSalesOnly: true,
  },
  {
    path: '/app/sell/close',
    label: 'Close the day',
    description: 'Count the drawer and close the till',
    words: ['close', 'end of day', 'count cash', 'cash count'],
    anyOf: [PERMISSIONS.STOCK_OUT],
    recordsSalesOnly: true,
  },
  {
    path: '/app/sell/money-out',
    label: 'Take money out',
    description: 'Money taken from the drawer, and what for',
    words: ['money out', 'expense', 'petty cash', 'withdraw'],
    anyOf: [PERMISSIONS.STOCK_OUT],
    recordsSalesOnly: true,
  },
  {
    path: '/app/transfers/send',
    label: 'Send stock',
    description: 'Send stock to another branch',
    words: ['transfer', 'send to branch', 'move stock'],
    anyOf: [PERMISSIONS.SEND_STOCK],
    multiBranchOnly: true,
  },
  {
    path: '/app/purchase-orders/new',
    label: 'New purchase order',
    description: 'Order from a supplier',
    words: ['po', 'order from supplier', 'buy'],
    anyOf: [PERMISSIONS.CREATE_PURCHASE_ORDER, PERMISSIONS.SEND_PURCHASE_ORDER],
    notForVendors: true,
  },
  {
    path: '/app/purchase-orders/ask',
    label: 'Ask for prices',
    description: 'Ask suppliers what they’d charge',
    words: ['quote', 'quotation', 'rfq', 'price request'],
    anyOf: [PERMISSIONS.CREATE_PURCHASE_ORDER, PERMISSIONS.SEND_PURCHASE_ORDER],
    notForVendors: true,
  },
  {
    path: '/app/company/branches',
    label: 'Branches',
    description: 'Your branches, their areas, tables and payment accounts',
    words: ['branch', 'location', 'outlet', 'shop'],
    anyOf: [PERMISSIONS.MANAGE_BRANCHES],
  },
  {
    path: '/app/talk-to-us',
    label: 'Talk to us',
    description: 'Questions, problems or ideas: WhatsApp us or write here',
    words: ['help', 'contact', 'support', 'whatsapp', 'call', 'phone', 'complain', 'complaint', 'feedback', 'idea', 'problem', 'stuck', 'customer care'],
  },
  {
    path: '/app/profile',
    label: 'Your profile',
    description: 'Your details, password, emails and notifications',
    words: ['profile', 'password', 'account', 'email', 'me', 'notifications'],
  },
]

/** Pages Search never offers, and why. Every one is reached another way. */
export const NOT_SEARCHABLE: { path: string; reason: string }[] = [
  { path: '/app/search', reason: 'Search itself' },
  { path: '/app/design-spike', reason: 'a design test page, local only' },
  { path: '/app/products/fix', reason: 'opened from the Inventory note when product details need fixing' },
  { path: '/app/products/:id', reason: 'one product: found as a product' },
  { path: '/app/products/:id/edit', reason: 'changing one product: from its page' },
  { path: '/app/products/import/new', reason: 'a step of Bulk upload' },
  { path: '/app/products/import/:sessionId', reason: 'a step of Bulk upload' },
  { path: '/app/products/import/:sessionId/confirm', reason: 'a step of Bulk upload' },
  { path: '/app/products/import/:sessionId/result', reason: 'a step of Bulk upload' },
  { path: '/app/sell/bill', reason: 'one bill: opened from the till' },
  { path: '/app/sales/:saleId', reason: 'one sale: from Sales' },
  { path: '/app/transfers/:id', reason: 'one transfer: from Transfers' },
  { path: '/app/purchase-orders/:id', reason: 'one purchase order: found as an order' },
  { path: '/app/purchase-orders/:id/change', reason: 'changing one order: from its page' },
  { path: '/app/purchase-orders/rfq/:id', reason: 'one price request: from Purchase orders' },
  { path: '/app/orders/:id', reason: 'one marketplace order: from Marketplace orders' },
  { path: '/app/vendors/:id', reason: 'one supplier: found as a supplier' },
  { path: '/app/vendors/:id/purchases', reason: 'one supplier’s purchases: from its page' },
  { path: '/app/marketplace/orders/:id', reason: 'one marketplace order: from the order queue' },
  { path: '/app/company/branches/:branchId', reason: 'one branch: from Branches, and Settings links to each' },
]
