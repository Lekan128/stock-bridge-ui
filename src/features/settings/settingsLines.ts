/**
 * Every line on the Settings page, in one list that the page and Search both read (SEARCH_PLAN.md §3.1).
 *
 * A line on the Settings page takes its name and description from here by id, so a new setting can't reach the page
 * without being here, and being here is what makes Search find it. `words` are the other words people type for it
 * ("VAT" for Charges and taxes): add them when you add a line, and keep a line's old name in its words when you
 * rename it, so people who learned the old name still find it.
 */
export type SettingsGroupName = 'Stock' | 'Selling' | 'Buying' | 'People'

export interface SettingLineInfo {
  name: string
  help: string
  group: SettingsGroupName
  /** Other words people type for it. Lower case. */
  words: string[]
  /** Shown only where the company sells (Settings shows the Selling group only then). */
  sellingOnly?: boolean
  /** Shown only at a company with branches. */
  multiBranchOnly?: boolean
  /** Not shown to a vendor company (Settings hides Buying from them). */
  notForVendors?: boolean
}

export const SETTING_LINES = {
  areas: {
    name: 'Areas',
    help: 'The rooms your stock lives in at each branch, like the store room, kitchen and bar. Move stock between them and see what each holds.',
    group: 'Stock',
    words: ['store room', 'kitchen', 'bar', 'locations', 'shelves', 'move stock'],
  },
  units: {
    name: 'Units',
    help: 'Count the way the market does: rice by the bag, the kg or the derica.',
    group: 'Stock',
    words: ['unit of measure', 'bag', 'kg', 'derica', 'pack', 'measure'],
  },
  groups: {
    name: 'Groups',
    help: 'The same product in different sizes or colours, kept together, like a drink in 35cl and 50cl bottles. Shared links show them on one card.',
    group: 'Stock',
    words: ['variants', 'variations', 'sizes', 'colours', 'colors', 'options', 'group'],
  },
  'share-products': {
    name: 'Share products',
    help: 'A link to your products that customers open without an account, with or without prices. They tick what they want and ask you on WhatsApp in one message.',
    group: 'Stock',
    words: ['share', 'catalogue', 'catalog', 'price list', 'shared links', 'link name', 'change link', 'whatsapp', 'hide from catalogue', 'shop link', 'storefront'],
  },
  'stock-counts': {
    name: 'Stock counts',
    help: 'Your stock-take: count what’s on the shelf. The app’s figure is corrected to match, and the difference goes into the history.',
    group: 'Stock',
    words: ['stock take', 'stocktake', 'count', 'audit'],
  },
  'stock-alerts': {
    name: 'Stock alerts',
    help: 'A note to reorder before the shelf is empty, at the level you set on each product.',
    group: 'Stock',
    words: ['low stock', 'running low', 'reorder', 'alert', 'minimum'],
  },
  'automatic-skus': {
    name: 'Automatic SKUs',
    help: 'The code on each product’s label, made for you when nobody types one. Codes you already have are kept. Change how they’re made at any time; people allowed to can also change one product’s SKU by hand.',
    group: 'Stock',
    words: ['sku', 'skus', 'code', 'product code', 'barcode'],
  },
  'record-sales': {
    name: 'Record sales',
    help: 'Your till on any phone: ring up what you sell, stock goes down by itself, and you see each day’s takings.',
    group: 'Selling',
    words: ['sell', 'sales', 'till', 'pos', 'cashier', 'checkout'],
    sellingOnly: true,
  },
  'only-priced': {
    name: 'Only show products with a price',
    help: 'Keeps things you don’t sell, like ingredients, off the selling screen. Turn it off to show every product; you type the price as you sell.',
    group: 'Selling',
    words: ['no price', 'without a price', 'selling price', 'missing products', 'hide products', 'till'],
    sellingOnly: true,
  },
  'sell-things-you-make': {
    name: 'Sell things you make',
    help: 'Your recipes: selling a plate of jollof takes its rice, oil and tomatoes out of stock.',
    group: 'Selling',
    words: ['things you make', 'made here', 'recipe', 'recipes', 'menu', 'dish', 'ingredients'],
    sellingOnly: true,
  },
  tables: {
    name: 'Tables',
    help: 'Like a waiter’s pad for each table: its bill stays open while people order, and you see which tables are waiting to pay.',
    group: 'Selling',
    words: ['table', 'waiter', 'dine in', 'seat'],
    sellingOnly: true,
  },
  tabs: {
    name: 'Tabs (pay later)',
    help: 'Like a bar tab: kept open for someone not at a table, a customer at the bar, a room or a party, and paid when they’re done.',
    group: 'Selling',
    words: ['tab', 'pay later', 'bill', 'bills', 'credit'],
    sellingOnly: true,
  },
  tickets: {
    name: 'Kitchen and bar tickets',
    help: 'Like the order slips a kitchen works from: each order goes to the kitchen or bar that makes it.',
    group: 'Selling',
    words: ['tickets', 'kitchen', 'bar', 'order slip', 'chef'],
    sellingOnly: true,
  },
  charges: {
    name: 'Charges and taxes',
    help: 'The VAT or service charge at the bottom of every receipt.',
    group: 'Selling',
    words: ['vat', 'tax', 'service charge', 'levy'],
    sellingOnly: true,
  },
  'receipt-size': {
    name: 'Receipt size',
    help: 'The paper your receipts print on: a small roll, a wide roll or a full page.',
    group: 'Selling',
    words: ['receipt', 'paper', 'printer', 'print', '58mm', '80mm', 'a4', 'thermal', 'pos printer', 'roll'],
    sellingOnly: true,
  },
  'payment-accounts': {
    name: 'Payment accounts',
    help: 'Where the money goes: the bank accounts and POS machines each branch takes payment into.',
    group: 'Selling',
    words: ['bank', 'pos machine', 'transfer', 'account'],
    sellingOnly: true,
  },
  categories: {
    name: 'Categories',
    help: 'The sections of your menu and shelves. Add-ons go with a main item, like plantain with jollof or a charger with a phone.',
    group: 'Selling',
    words: ['category', 'menu sections', 'sides', 'add-ons', 'accessories'],
    sellingOnly: true,
  },
  'count-cash': {
    name: 'Count cash at open and close',
    help: 'Count the cash drawer when the day starts and when it ends, so any difference shows. Cash only: transfers and POS go straight to your accounts.',
    group: 'Selling',
    words: ['cash', 'drawer', 'float', 'close the day', 'cash count'],
    sellingOnly: true,
  },
  'branch-prices': {
    name: 'Different prices at each branch',
    help: 'Like each branch having its own menu board.',
    group: 'Selling',
    words: ['prices', 'branch prices', 'menu board', 'price list'],
    sellingOnly: true,
    multiBranchOnly: true,
  },
  suppliers: {
    name: 'Suppliers',
    help: 'Your suppliers’ book: who you buy from, with their prices and packs.',
    group: 'Buying',
    words: ['supplier', 'vendor', 'vendors'],
    notForVendors: true,
  },
  'purchase-orders': {
    name: 'Purchase orders',
    help: 'The order you send a supplier, checked against what arrives at the door.',
    group: 'Buying',
    words: ['po', 'order', 'buy'],
    notForVendors: true,
  },
  'purchase-history': {
    name: 'Purchase history',
    help: 'Your receipts book: everything you’ve bought and received, with what you paid.',
    group: 'Buying',
    words: ['receipts', 'bought', 'purchases', 'spend'],
    notForVendors: true,
  },
  'users-and-roles': {
    name: 'Users and roles',
    help: 'Who works where, and the keys each role carries: which parts of the app it can open.',
    group: 'People',
    words: ['users', 'roles', 'staff', 'team', 'employee', 'permissions', 'access'],
  },
  'quick-mode': {
    name: 'Quick mode',
    help: 'Like a lift’s buttons: big ones for the few things each person does all day.',
    group: 'People',
    words: ['quick', 'buttons', 'scan'],
  },
  notifications: {
    name: 'Notifications',
    help: 'A tap on the shoulder from your phone: a new ticket, an order ready, stock someone asked you for. Each person chooses on their own phone.',
    group: 'People',
    words: ['alerts', 'push', 'notify', 'bell'],
  },
} as const satisfies Record<string, SettingLineInfo>

export type SettingLineId = keyof typeof SETTING_LINES

export const SETTING_LINE_IDS = Object.keys(SETTING_LINES) as SettingLineId[]
