import { api } from '@/api/client'

/**
 * "Things to try" (TRY_THE_DEMO_PLAN.md, version 5; owner, 2026-12-06). The server says which of the person's tasks
 * are done (GET /api/demo/tour, from the demo's own data); the words and the steps are here.
 *
 * Every task starts from the menu (owner, 2026-12-06: "we don't want the user to not know their way around"): the
 * guide points at the menu item, then the button on that page, and so on, so the visitor learns where things live
 * instead of being dropped on the right screen. People are named by their job, never their name.
 */
export interface TourTask {
  id: string
  done: boolean
  /** The waiting thing the task is about (an order, a transfer); absent when there's none. Absent, never null, on the wire. */
  ref?: string
  /** Sending stock: the branch it comes from (ref is where it goes). */
  from?: string
}

export interface Tour {
  kind: 'RESTAURANT' | 'SHOP'
  person: string
  tasks: TourTask[]
}

export const tourApi = {
  get: () => api.get<Tour>('/api/demo/tour').then((response) => response.data),
}

/** What a step may need to know about its task: the thing it's about, and where stock comes from. */
export interface StepContext {
  ref?: string
  from?: string
}

/**
 * One step: the note sits beside the element marked {@code data-tour="<target>"} (or matching {@code target}, when it
 * starts with "["); "{ref}" in a target is the task's thing. The step shown is the last one whose element is on screen
 * and usable, so a step moves on by itself as the screen changes - nobody taps Next.
 */
export interface Step {
  target: string
  say: string
  more?: string
  /** Counts only when this holds (an earlier choice made right). */
  need?: (context: StepContext) => boolean
}

export interface TaskWords {
  title: string
  /** One line under the title in the list. */
  why: string
  /** Said once it's done: what changed in the business. */
  done: string
  steps: Step[]
  /** Where to go if nothing of the task is on screen (a screen without the menu): quick mode's own home. */
  home?: string
  /** A look-only task, ticked on this device when this page opens (the server can't see a look). */
  seenAt?: string
}

/** The way in: the menu item (on a phone, the menu first). */
const menu = (item: string, label: string, more?: string): Step[] => {
  // Already there: the menu isn't the next step (on a wide screen it's always showing, and the note would keep asking).
  const path = item === 'dashboard' ? '/app' : `/app/${item}`
  const away = () => window.location.pathname.replace(/\/$/, '') !== path
  return [
    { target: 'nav-open-menu', say: 'Open the menu', need: away },
    { target: `nav-${item}`, say: `Tap ${label}`, more, need: away },
  ]
}

/**
 * Lists show the branch you're on (the top bar's). An order at another branch isn't there until you switch: on the
 * list, these steps ask for its branch (or All branches) first, and the ones after wait for it.
 */
const showsBranch = (branch: string) => () => {
  const chip = document.querySelector<HTMLElement>('[data-tour="branch-chip"]')
  const now = chip?.dataset.branch
  return now == null || now === branch || now === 'All branches'
}

const switchTo = (branch: string, list: string): Step[] => {
  const wrong = () => window.location.pathname === list && !showsBranch(branch)()
  return [
    { target: 'branch-chip', say: `Switch to ${branch}`, more: `Lists show the branch you’re on; this order is at ${branch}.`, need: wrong },
    { target: `branch-${branch.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`, say: `Tap ${branch}`, need: wrong },
  ]
}

const APPROVE = (who: string, branch: string): Step[] => [
  ...menu('purchase-orders', 'Purchase orders', 'Orders waiting for you are kept here.'),
  ...switchTo(branch, '/app/purchase-orders'),
  { target: 'po-view-TO_APPROVE', say: 'Tap To approve', need: showsBranch(branch) },
  { target: 'po-check-{ref}', say: `Tap Check on the ${who}’s order`, need: showsBranch(branch) },
  {
    target: 'po-approve',
    say: 'Tap Approve and send',
    more: 'Orders from the people you choose wait for you. Nothing goes to a supplier from a demo.',
  },
]

/** Recording a delivery from its order: from the list's chip to the Record button, and the check when one is asked. */
const RECEIVE = (chip: 'WAITING' | 'LATE', supplier: string, branch: string): Step[] => [
  ...menu('purchase-orders', 'Purchase orders'),
  ...switchTo(branch, '/app/purchase-orders'),
  { target: `po-view-${chip}`, say: `Tap ${chip === 'LATE' ? 'Late' : 'Waiting'}`, need: showsBranch(branch) },
  {
    target: 'po-receive-{ref}',
    say: `Tap Receive on ${supplier}${supplier.endsWith('s') ? '’' : '’s'} order`,
    need: showsBranch(branch),
  },
  { target: 'po-receive', say: 'Tap Record what arrived' },
  { target: 'branch-gate', say: `Pick ${branch}`, more: 'The branch the delivery came to.' },
  { target: 'delivery-record', say: 'Check the amounts, then tap Record', more: 'Change a number if less came.' },
  // When something looks off (a price far from last time's), the app asks for a look before it records.
  { target: 'review-continue', say: 'Check anything marked, then tap Continue' },
  { target: 'import-confirm', say: 'Tap to add it to stock' },
]

const FILL_REQUEST: Step[] = [
  ...menu('dashboard', 'Dashboard', 'What needs you today is listed here.'),
  { target: 'request-open', say: 'Tap Move them' },
  { target: 'move-submit', say: 'Tap Move to send them over', more: 'Change a number if you send less.' },
]

const RECEIVE_TRANSFER = (from: string): Step[] => [
  ...menu('transfers', 'Transfers', 'Stock between your branches is kept here.'),
  { target: 'transfer-{ref}', say: `Tap the stock on its way from ${from}` },
  {
    target: 'transfer-receive',
    say: 'Check what came, then tap to receive it',
    more: 'If something is short, change its number: the owner sees what went missing.',
  },
]

const SELL = (what: string, product?: string): Step[] => [
  ...menu('sell', 'Record a sale'),
  { target: 'branch-gate', say: 'Pick the branch you’re selling at' },
  { target: 'sale-counter', say: 'Tap Counter', more: 'Tables are for bills that stay open; Counter is a quick sale.' },
  { target: 'sale-grid', say: what },
  ...(product ? [{ target: `product-${product}`, say: what }] : []),
  { target: 'pay', say: 'Tap how they paid', more: 'That records the sale.' },
]

const ORDER = (supplierHint: string): Step[] => [
  ...menu('purchase-orders', 'Purchase orders'),
  { target: 'po-new', say: 'Tap New purchase order' },
  { target: 'po-supplier', say: 'Pick a supplier', more: supplierHint },
  { target: 'po-items', say: 'Add what you need, and say how many' },
  { target: 'po-submit', say: 'Tap to send it for approval' },
]

/** Send stock: the From must be right before anything after it counts. */
const fromIsRight = ({ from }: StepContext) => {
  if (!from) return true
  const select = document.querySelector<HTMLSelectElement>('[data-tour="transfer-from"]')
  return select == null || select.value === from
}

/** ...and where it goes, before what goes. */
const routeIsSet = (context: StepContext) => {
  const to = document.querySelector<HTMLSelectElement>('#send-to')
  return fromIsRight(context) && (to == null || to.value !== '')
}

export const TASKS: Record<string, TaskWords> = {
  // The demo shop.
  'shop.owner.approve': {
    title: 'Approve the branch manager’s order',
    why: 'Yaba’s branch manager made an order. It waits for you before it goes to the supplier.',
    done: 'Approved. The order now waits for the delivery; when it comes, Yaba’s stock goes up.',
    steps: APPROVE('branch manager', 'Yaba'),
  },
  'shop.owner.sell': {
    title: 'Sell something at the till',
    why: 'Then see the branch’s stock go down by what you sold.',
    done: 'Sold. The branch’s stock went down by what you sold: see it in Inventory.',
    steps: SELL('Tap a few products to add them'),
  },
  'shop.owner.send': {
    title: 'Send Yaba what it’s low on',
    why: 'Yaba is low on sugar, tissue and more. The warehouse at Surulere has plenty.',
    done: 'On its way. Yaba records it when it arrives, and anything missing shows up.',
    steps: [
      ...menu('transfers', 'Transfers', 'Stock between your branches is kept here.'),
      { target: 'transfer-new', say: 'Tap Send stock' },
      { target: 'transfer-from', say: 'Send from Surulere', more: 'The warehouse, which has plenty.' },
      { target: 'transfer-to', say: 'Choose Yaba', need: fromIsRight },
      { target: 'transfer-items', say: 'Add what Yaba is low on', more: 'Type sugar or tissue, then pick it.', need: routeIsSet },
      { target: 'transfer-quantity', say: 'Type how many to send', need: routeIsSet },
      { target: 'transfer-send', say: 'Tap Send', need: routeIsSet },
    ],
  },
  'shop.chidi.receive': {
    title: 'Record today’s delivery',
    why: 'Mushin Foods’ order is due today. Record what arrived and the warehouse’s stock goes up.',
    done: 'Recorded. The warehouse’s stock went up, and the order shows what arrived.',
    steps: RECEIVE('WAITING', 'Mushin Foods', 'Surulere'),
  },
  'shop.chidi.request': {
    title: 'Send the shop floor what it asked for',
    why: 'The shop floor asked the warehouse for noodles and oil this morning.',
    done: 'Moved. The shop floor’s stock went up, and its request is done.',
    steps: FILL_REQUEST,
  },
  'shop.funmi.receive': {
    title: 'Receive the stock on its way from Surulere',
    why: 'The warehouse sent Yaba a transfer. Record it as it arrives.',
    done: 'Received. Yaba’s stock went up, and anything short is flagged.',
    steps: RECEIVE_TRANSFER('Surulere'),
  },
  'shop.funmi.order': {
    title: 'Order what Yaba is low on',
    why: 'Yaba is low on sugar and tissue. Your order waits for the owner’s approval before it goes.',
    done: 'Sent for approval. The owner sees it waiting.',
    steps: ORDER('Mushin Foods has the sugar; each product says how much is left.'),
  },
  'shop.ngozi.sell': {
    title: 'Sell something to a customer',
    why: 'Tap what they’re buying, then how they paid.',
    done: 'Sold. The shop floor’s stock went down, and the sale is in today’s list.',
    home: '/app/quick',
    steps: [
      { target: 'quick-sell', say: 'Tap Sell' },
      { target: 'sale-grid', say: 'Tap what they’re buying', more: 'Or search by name.' },
      { target: 'pay', say: 'Tap how they paid', more: 'That records the sale.' },
    ],
  },
  'shop.ngozi.today': {
    title: 'See what you sold today',
    why: 'Every sale of the day, and how each was paid.',
    done: 'That’s your day so far. The owner sees every cashier’s too.',
    home: '/app/quick',
    steps: [
      { target: 'quick-sell', say: 'Tap Sell' },
      { target: 'sales-today', say: 'Tap to see today’s sales' },
    ],
    seenAt: '/app/sell/today',
  },

  // The demo restaurant.
  'restaurant.owner.approve': {
    title: 'Approve the head chef’s order',
    why: 'The head chef made an order. It waits for you before it goes to the supplier.',
    done: 'Approved. The order now waits for the delivery; when it comes, the store’s stock goes up.',
    steps: APPROVE('head chef', 'Lekki Phase 1'),
  },
  'restaurant.owner.sell': {
    title: 'Sell a plate of jollof',
    why: 'Then see what it’s made of go down: its recipe takes the rice and chicken out.',
    done: 'Sold. What the plate is made of went down by its recipe: see it in Inventory.',
    steps: SELL('Tap Jollof rice & chicken', 'DM-MENU-JOLLOF'),
  },
  'restaurant.owner.receive': {
    title: 'Record the late drinks delivery',
    why: 'Eko Drinks’ order to Ikeja GRA is two days late. Say it came today.',
    done: 'Recorded. Ikeja’s drinks went up, and the order is no longer late.',
    steps: RECEIVE('LATE', 'Eko Drinks', 'Ikeja GRA'),
  },
  'restaurant.bisi.ready': {
    title: 'Mark a kitchen ticket ready',
    why: 'Orders from the tables come to the kitchen here.',
    done: 'Ready. The waiter sees it on the table, and takes it out.',
    steps: [
      ...menu('tickets', 'Tickets', 'What the tables ordered comes here.'),
      { target: 'ticket-ready', say: 'Tap Ready when the food is done' },
    ],
  },
  'restaurant.bisi.order': {
    title: 'Make an order',
    why: 'Yours wait for the owner’s approval before they go.',
    done: 'Sent for approval. The owner sees it waiting.',
    steps: ORDER('Each product says how much is left.'),
  },
  'restaurant.emeka.request': {
    title: 'Give the kitchen what it asked for',
    why: 'The kitchen asked the store for onions, plantain and eggs this morning.',
    done: 'Moved. The kitchen’s stock went up, and its request is done.',
    steps: FILL_REQUEST,
  },
  'restaurant.emeka.count': {
    title: 'Count one item on the shelf',
    why: 'Type what’s really there; the difference goes into the history.',
    done: 'Counted. The app’s figure matches the shelf, and the difference is in Stock movements.',
    steps: [
      ...menu('products', 'Inventory'),
      { target: 'menu-more-inventory-actions', say: 'Tap ⋯ for more', more: 'Counting is in here.' },
      { target: 'menuitem-count-stock', say: 'Tap Count stock' },
      { target: '[data-count-row] input', say: 'Type what’s on the shelf for this item', more: 'Or for any item you like.' },
      { target: 'count-save', say: 'Tap Save' },
    ],
  },
  'restaurant.halima.receive': {
    title: 'Receive the stock on its way from Lekki',
    why: 'Lekki sent Ikeja GRA a transfer. Record it as it arrives.',
    done: 'Received. Ikeja’s stock went up, and anything short is flagged.',
    steps: RECEIVE_TRANSFER('Lekki Phase 1'),
  },
  'restaurant.halima.receive-order': {
    title: 'Record the late drinks delivery',
    why: 'Eko Drinks’ order is two days late. Say it came today.',
    done: 'Recorded. The drinks went up, and the order is no longer late.',
    steps: RECEIVE('LATE', 'Eko Drinks', 'Ikeja GRA'),
  },
  'restaurant.tunde.send': {
    title: 'Take a table’s order',
    why: 'Open a free table, add jollof and a drink, and send it.',
    done: 'Sent. The kitchen and the bar each got their ticket.',
    home: '/app/quick',
    steps: [
      { target: 'quick-tables', say: 'Tap Tables' },
      { target: 'table-3', say: 'Tap a free table, say 3' },
      { target: 'sale-grid', say: 'Add Jollof rice & chicken and a drink' },
      { target: 'bill-send', say: 'Add a drink too if you like, then tap Send' },
    ],
  },
  'restaurant.tunde.pay': {
    title: 'Take a table’s payment',
    why: 'Table 7 has eaten. Take the payment.',
    done: 'Paid. The money is in today’s drawer.',
    home: '/app/quick',
    steps: [
      { target: 'quick-tables', say: 'Tap Tables' },
      { target: 'table-7', say: 'Tap table 7' },
      { target: 'pay', say: 'Tap how they paid' },
    ],
  },
}
