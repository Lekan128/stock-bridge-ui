// Who sees what on the dashboard, Sales, Expenses and Stock movements (owner, 2027-01-01): "some people will not get to
// see the dashboards or summaries if they don't have the privilege". Each kind of person signs in for real; every answer
// from the API is watched, so a screen that merely hides a refused request fails too.
import { chromium } from 'playwright'
import { API, UI, launchOptions, psqlCommand, shotsPrefix } from '../config.mjs'
import { randomUUID } from 'node:crypto'
import { execSync } from 'node:child_process'

const SHOTS = shotsPrefix('dashboard-access')
const PASSWORD = 'correct-horse-battery-staple'

const results = []
let browser
async function check(name, fn) {
  try {
    await fn()
    results.push(['PASS', name])
    console.log('PASS', name)
  } catch (err) {
    results.push(['FAIL', name, err.message])
    console.log('FAIL', name, '\n   ', err.message.split('\n')[0])
    let i = 0
    for (const ctx of browser.contexts()) for (const pg of ctx.pages()) {
      console.log('    page:', pg.url())
      await pg.screenshot({ path: SHOTS + `fail-${results.length}-${i++}.png` }).catch(() => {})
    }
  }
}
function assert(cond, msg) {
  if (!cond) throw new Error(msg)
}

async function api(path, { token, method = 'GET', body } = {}) {
  const res = await fetch(API + path, {
    method,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body && !(body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body instanceof FormData ? body : body ? JSON.stringify(body) : undefined,
  })
  const text = await res.text()
  return { status: res.status, json: text ? JSON.parse(text) : null }
}

async function signup(label) {
  const unique = randomUUID().slice(0, 8)
  const response = await api('/api/clients/signup', {
    method: 'POST',
    body: { name: `E2E ${label} ${unique}`, adminEmail: `${label}-${unique}@example.com`, password: PASSWORD, confirmPassword: PASSWORD },
  })
  return { ...response.json, unique }
}

async function contextFor(session, viewport = { width: 1280, height: 900 }) {
  const context = await browser.newContext({ viewport })
  await context.addInitScript(
    ([rt]) => {
      if (!localStorage.getItem('__seeded')) {
        localStorage.setItem('sb.refreshToken', rt)
        localStorage.setItem('__seeded', '1')
      }
    },
    [session.tokens.refreshToken],
  )
  return context
}


const psql = (sql) => execSync(psqlCommand, { input: sql }).toString().trim()
const day = () => { const at = new Date(); return `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, '0')}-${String(at.getDate()).padStart(2, '0')}` }
const must = (answer, what) => { if (answer.status >= 300) throw new Error(`${what}: ${answer.status} ${JSON.stringify(answer.json)}`); return answer.json }

browser = await chromium.launch(launchOptions)
const owner = await signup('access')
const token = owner.tokens.accessToken
const slug = owner.user.clientIdentifier
must(await api('/api/company/selling', { token, method: 'PUT', body: { sellsStock: true, source: 'OWNER' } }), 'selling')
const products = []
for (const [name, price, cost, stock] of [['Rice 50 kg', 80000, 60000, 40], ['Cooking oil 5 L', 14000, 11000, 60], ['Phone charger', 6500, 4000, 30], ['Notebook', 1500, 900, 200], ['Soap bar', 1200, 800, 3]]) {
  const form = new FormData()
  form.append('product', new Blob([JSON.stringify({ name, sku: `${name.slice(0, 3)}-${owner.unique}`, unitPrice: price, unitOfMeasure: 'PIECE', lowStockThreshold: 5 })], { type: 'application/json' }))
  const product = must(await api('/api/products', { token, method: 'POST', body: form }), name)
  must(await api(`/api/products/${product.id}/stock/stock-in`, { token, method: 'POST', body: { quantity: stock, unitPrice: cost } }), 'in')
  products.push({ ...product, price })
}
async function sell(i, quantity, paymentMethod, hoursAgo = 0) {
  const saleId = randomUUID()
  must(await api(`/api/products/${products[i].id}/stock/stock-out`, { token, method: 'POST', body: { quantity, reason: 'SALE', unitPrice: products[i].price, saleId, paymentMethod } }), 'sale')
  return { saleId, hoursAgo }
}
const sales = [await sell(0, 2, 'CASH', 0), await sell(1, 3, 'TRANSFER', 1), await sell(2, 1, 'CARD', 2), await sell(3, 10, 'CASH', 3), await sell(0, 1, 'TRANSFER', 7 * 24 + 1), await sell(1, 2, 'CASH', 7 * 24 + 2)]
must(await api(`/api/products/${products[4].id}/stock/stock-out`, { token, method: 'POST', body: { quantity: 3, reason: 'USED' } }), 'used')
for (const sale of sales) if (sale.hoursAgo) psql(`UPDATE stock_movements SET occurred_at = occurred_at - interval '${sale.hoursAgo} hours' WHERE sale_id = '${sale.saleId}';`)
for (const [kind, amount, covers, note] of [['POWER', 9000, 'ONCE', 'Diesel'], ['TRANSPORT', 4000, 'ONCE', null]]) must(await api('/api/expenses', { token, method: 'POST', body: { amount, kind, covers, note, paidOn: day() } }), 'expense')

async function staff(name, ...permissionCodes) {
  const role = must(await api('/api/roles', { token, method: 'POST', body: { name: `${name} ${owner.unique}`, permissionCodes } }), 'role')
  const username = `${name}-${owner.unique}`
  must(await api('/api/users', { token, method: 'POST', body: { username, password: PASSWORD, roleId: role.id } }), 'user')
  return must(await api('/api/auth/login', { method: 'POST', body: { clientIdentifier: slug, username, password: PASSWORD } }), 'login')
}

/** Opens the pages as this person and says what each showed, and every answer the API refused. */
async function visit(session, name, viewport, paths = ['/app']) {
  const context = await contextFor(session, viewport)
  const page = await context.newPage()
  const refused = []
  // The app's frame asks for the cart and the bell's low stock whoever is signed in; not these screens.
  const frame = /\/api\/(cart|products\/low-stock)$/
  page.on('response', (response) => { if ([401, 403, 500].includes(response.status()) && response.url().includes('/api/') && !frame.test(new URL(response.url()).pathname)) refused.push(`${response.status()} ${new URL(response.url()).pathname}`) })
  const seen = {}
  for (const path of paths) {
    await page.goto(UI + path)
    await page.getByRole('heading', { level: 1 }).first().waitFor({ timeout: 20000 })
    await page.waitForLoadState('networkidle')
    await page.waitForTimeout(700)
    seen[path] = await page.locator('main').innerText()
    await page.setViewportSize({ ...viewport, height: viewport.width < 500 ? 2300 : 1500 })
    await page.waitForTimeout(300)
    await page.screenshot({ path: `${SHOTS}${name}${path.replaceAll('/', '-')}.png` })
    await page.setViewportSize(viewport)
  }
  const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  return { page, context, seen, refused, over, menu: await page.locator('nav').first().innerText().catch(() => '') }
}
/** The owner signing in afresh: a refresh token works once. */
const again = async () => must(await api('/api/auth/login', { method: 'POST', body: { clientIdentifier: slug, username: owner.user.username, password: PASSWORD } }), 'login')
const LAPTOP = { width: 1280, height: 900 }
const PHONE = { width: 390, height: 844 }
const has = (text, ...wanted) => wanted.forEach((one) => assert(text.includes(one), `missing "${one}"`))
const hasNot = (text, ...unwanted) => unwanted.forEach((one) => assert(!text.includes(one), `shows "${one}"`))
const calm = (refused) => assert(refused.length === 0, `refused: ${refused.join(', ')}`)
const MONEY_CARDS = ['Profit', 'profit', 'Top sellers', 'What your stock cost you', 'Spent', '₦']

await check('the owner sees everything: sales against last week, profit, top sellers, what stock cost', async () => {
  const { page, context, seen, refused, over } = await visit(owner, 'owner-laptop', LAPTOP, ['/app', '/app/sales', '/app/expenses', '/app/stock-movements'])
  calm(refused); assert(over <= 0, `${over}px too wide`)
  has(seen['/app'], 'Record a sale', 'Today', 'Best so far', 'Profit this month', 'Out of every ₦100 you sold', 'Top sellers', 'Needs you today', 'What your stock cost you', 'Open inventory')
  hasNot(seen['/app'], 'Top products')
  has(seen['/app/sales'], 'How they paid', 'Cash', 'Transfer', 'Card', 'By product', 'By day', 'By person', 'By category', 'Sold below usual price', 'Sold below cost', 'Cancelled', 'Export')
  has(seen['/app/expenses'], 'How your profit is worked out', 'What those goods cost you', 'Stock used or written off', 'Where it went', 'Spent each month', 'Diesel', 'Export', 'Added by')
  has(seen['/app/stock-movements'], 'Stock in value', 'Stock out value', 'Units in', 'Units out', 'What moved most', 'Came in and went out', 'Download', 'each')
  for (const path of ['/app', '/app/sales', '/app/expenses', '/app/stock-movements']) hasNot(seen[path], 'See the breakdown')
  await page.goto(UI + '/app')
  for (const period of ['This week', 'This month']) {
    await page.getByRole('button', { name: period }).click()
    await page.getByRole('region', { name: 'Sales', exact: true }).getByText(/on last week|nothing last week|by this date/).first().waitFor()
  }
  await context.close()
})

await check('any dates: Custom moves sales, profit and top sellers together, and their links open on those dates', async () => {
  // Nine to six days ago: the two sales of a week ago, ₦108,000, and nothing of today's.
  const ago = (days) => { const at = new Date(); at.setDate(at.getDate() - days); return `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, '0')}-${String(at.getDate()).padStart(2, '0')}` }
  for (const [name, size] of [['dates-laptop', LAPTOP], ['dates-phone', PHONE]]) {
    const { page, context, refused } = await visit(await again(), name, size)
    const sales = page.getByRole('region', { name: 'Sales', exact: true })
    await sales.getByRole('button', { name: 'Custom' }).click()
    const from = sales.getByLabel('From')
    const box = await from.boundingBox()
    const inside = async (part, whole, what) => { const [a, b] = [await part.boundingBox(), await whole.boundingBox()]; assert(a.x >= b.x && a.x + a.width <= b.x + b.width, `${what} sticks out`) }
    const panel = sales.getByRole('button', { name: 'Apply' }).locator('..')
    await inside(sales.getByLabel('To', { exact: true }), panel, 'the To date')
    const to = await sales.getByLabel('To', { exact: true }).boundingBox()
    assert(box.x >= 0 && to.x + to.width <= size.width, `the dates run off the screen: ${box.x} to ${to.x + to.width}`)
    await page.screenshot({ path: `${SHOTS}${name}-open.png` })
    await from.fill(ago(9))
    await sales.getByLabel('To', { exact: true }).fill(ago(6))
    await sales.getByRole('button', { name: 'Apply' }).click()
    await sales.locator('[data-sales-so-far]').getByText('₦108,000').waitFor()
    await sales.getByText('nothing in the 4 days before').waitFor()
    await inside(sales.getByRole('group', { name: 'Sales for' }), sales, 'the row of dates')
    const profit = page.getByRole('region', { name: 'Profit', exact: true })
    await profit.locator('[data-dashboard-profit]').waitFor()
    const top = page.getByRole('region', { name: 'Top sellers' })
    await top.getByText('Cooking oil 5 L').waitFor()
    await top.getByText('Notebook').waitFor({ state: 'detached' })
    await page.waitForTimeout(700)
    assert((await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)) <= 0, 'too wide')
    await page.screenshot({ path: `${SHOTS}${name}-picked.png`, fullPage: true })
    await profit.getByRole('link', { name: 'See expenses' }).click()
    await page.getByRole('heading', { name: 'Expenses', level: 1 }).waitFor()
    await page.waitForLoadState('networkidle')
    assert(!(await page.locator('main').innerText()).includes('Diesel'), "Expenses opened on this month's")
    await page.goBack()
    await page.getByRole('region', { name: 'Sales', exact: true }).getByRole('link', { name: 'Open Sales' }).click()
    await page.getByRole('heading', { name: 'Sales', level: 1 }).waitFor()
    await page.locator('[data-sales-total]').waitFor()
    await page.goBack()
    // One tap back to today, and every card with it.
    await page.getByRole('region', { name: 'Sales', exact: true }).getByRole('button', { name: 'Today', exact: true }).click()
    await page.getByRole('region', { name: 'Profit this month' }).waitFor()
    await page.goto(`${UI}/app/sales?${new URLSearchParams({ from: new Date(`${ago(9)}T00:00`).toISOString(), to: new Date(`${ago(6)}T23:59:59.999`).toISOString() })}`)
    await page.locator('[data-sales-total]').getByText('₦108,000').waitFor()
    await page.screenshot({ path: `${SHOTS}${name}-sales.png` })
    calm(refused)
    await context.close()
  }
})

await check('on a phone: the breakdown is folded, opens in place and closes; nothing is cut off', async () => {
  const { page, context, refused } = await visit(await again(), 'owner-phone', PHONE)
  for (const [path, card] of [['/app/expenses', 'How your profit is worked out'], ['/app/stock-movements', 'What moved most']]) {
    await page.goto(UI + path)
    await page.getByRole('button', { name: 'See the breakdown' }).waitFor()
    await page.waitForTimeout(600)
    assert((await page.getByText(card).count()) === 0, `${path}: open to start`)
    await page.screenshot({ path: `${SHOTS}phone-closed${path.replaceAll('/', '-')}.png` })
    await page.getByRole('button', { name: 'See the breakdown' }).click()
    await page.getByText(card).waitFor()
    await page.waitForTimeout(700)
    await page.setViewportSize({ width: 390, height: 1900 })
    await page.screenshot({ path: `${SHOTS}phone-open${path.replaceAll('/', '-')}.png` })
    await page.setViewportSize(PHONE)
    await page.getByRole('button', { name: 'Hide the breakdown' }).click()
    assert((await page.getByText(card).count()) === 0, `${path}: did not close`)
  }
  for (const path of ['/app', '/app/sales', '/app/expenses', '/app/stock-movements']) {
    await page.goto(UI + path)
    await page.waitForLoadState('networkidle')
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    assert(wide <= 0, `${path}: ${wide}px too wide`)
  }
  await page.goto(UI + '/app/sales'); await page.locator('[data-payment-total="CASH"]').waitFor()
  await page.screenshot({ path: SHOTS + 'phone-sales.png' })
  await page.getByLabel('View').selectOption('product')
  await page.getByRole('list', { name: 'Sales by product' }).waitFor()
  calm(refused)
  await context.close()
})

await check('finance (figures, no stock ledger): every figure, and keeps the stock charts here with no link to a page it can’t open', async () => {
  const { page, context, seen, refused } = await visit(await staff('finance', 'VIEW_ANALYTICS', 'VIEW_PRODUCTS', 'RECORD_EXPENSES'), 'finance', LAPTOP)
  calm(refused)
  has(seen['/app'], 'Profit this month', 'Top products')
  hasNot(seen['/app'], 'See what came in and went out')
  assert((await page.locator('main a[href*="stock-movements"]').count()) === 0, 'a link to a page that refuses them')
  assert((await page.locator('main a[href="/app/sell"]').count()) === 0, 'Record a sale offered')
  await context.close()
})

await check('storekeeper (stock ledger, no figures): counts only; Stock movements has no charts', async () => {
  const first = await staff('store', 'MANAGE_INVENTORY', 'VIEW_PRODUCTS', 'STOCK_IN')
  const session = async (name) => (name === 'store-laptop' ? first : must(await api('/api/auth/login', { method: 'POST', body: { clientIdentifier: slug, username: `store-${owner.unique}`, password: PASSWORD } }), 'login'))
  for (const [name, size] of [['store-laptop', LAPTOP], ['store-phone', PHONE]]) {
    const { context, seen, refused } = await visit(await session(name), name, size, ['/app', '/app/stock-movements'])
    calm(refused)
    has(seen['/app'], 'Needs you today', 'Stock', 'Well stocked', 'See what came in and went out')
    hasNot(seen['/app'], ...MONEY_CARDS, 'Record a sale', 'analytics permission')
    has(seen['/app/stock-movements'], 'Everything')
    has(seen['/app/stock-movements'], 'Units in', 'Units out', 'Rice 50 kg')
    hasNot(seen['/app/stock-movements'], '₦', 'Stock in value', 'Stock out value', 'what it cost', 'no price', 'What moved most', 'See the breakdown', 'Came in and went out')
    await context.close()
  }
})

await check('cashier: Record a sale and what needs them, no money anywhere, and the figures pages refuse them', async () => {
  const { page, context, seen, refused } = await visit(await staff('cashier', 'STOCK_OUT', 'VIEW_PRODUCTS'), 'cashier', PHONE)
  calm(refused)
  has(seen['/app'], 'Record a sale', 'Well stocked')
  hasNot(seen['/app'], ...MONEY_CARDS, 'See what came in')
  for (const path of ['/app/sales', '/app/expenses', '/app/stock-movements']) {
    await page.goto(UI + path)
    await page.waitForTimeout(800)
    assert((await page.locator('[data-sales-total],[data-expenses-total],[data-movement-filters]').count()) === 0, `${path} opened`)
  }
  await context.close()
})

await check('someone who only adds expenses sees only their own, and no profit', async () => {
  const session = await staff('clerk', 'RECORD_EXPENSES')
  must(await api('/api/expenses', { token: session.tokens.accessToken, method: 'POST', body: { amount: 700, kind: 'TRANSPORT', covers: 'ONCE', paidOn: day(), note: 'Bike' } }), 'theirs')
  const { context, seen, refused } = await visit(session, 'clerk', LAPTOP, ['/app', '/app/expenses'])
  calm(refused)
  hasNot(seen['/app'], ...MONEY_CARDS, 'Well stocked', 'Inventory')
  has(seen['/app/expenses'], 'Added by you', '₦700', 'Bike')
  hasNot(seen['/app/expenses'], 'profit', 'Profit', 'Diesel', '9,000')
  await context.close()
})

await check('someone with no permission here gets a quiet page, not figures or an error', async () => {
  const { context, seen, refused } = await visit(await staff('none', 'VIEW_ORDERS'), 'none', PHONE)
  calm(refused)
  has(seen['/app'], 'What you can do is in the menu.')
  hasNot(seen['/app'], ...MONEY_CARDS, 'Needs you today')
  await context.close()
})

await browser.close()
const failed = results.filter(([state]) => state === 'FAIL')
console.log(`\n${results.length - failed.length}/${results.length} passed`)
process.exit(failed.length > 0 ? 1 : 0)
