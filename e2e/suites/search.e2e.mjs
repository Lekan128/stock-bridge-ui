// Search (SEARCH_PLAN.md, mock-up Fso4s6Qb5wobTnVsYnoXhL), against the production preview (4173) and the real API
// (8081): the first item in the menu and /, the Search page, records from the API with each person's rules, pages and
// settings by the words people use, nothing found, and every list page's own box offering to look everywhere.
import { chromium } from 'playwright'
import { execSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { createRequire } from 'node:module'
import { API, UI, launchOptions, psqlCommand, shotsPrefix } from '../config.mjs'

const psql = (sql) => execSync(psqlCommand, { input: sql }).toString().trim()
const SHOTS = shotsPrefix('search')
const PASSWORD = 'correct-horse-battery-staple'
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }
const LAPTOP = { viewport: { width: 1280, height: 900 } }

const results = []
const browser = await chromium.launch(launchOptions)
async function check(name, fn) {
  try {
    await fn()
    results.push(['PASS', name])
    console.log('PASS', name)
  } catch (err) {
    results.push(['FAIL', name, err.message])
    console.log('FAIL', name, '\n   ', err.message.split('\n').slice(0, 3).join(' | '))
    let i = 0
    for (const ctx of browser.contexts()) for (const pg of ctx.pages()) {
      console.log('    page:', pg.url())
      await pg.screenshot({ path: SHOTS + `fail-${results.length}-${i++}.png`, fullPage: true }).catch(() => {})
    }
  }
}
function assert(cond, msg) {
  if (!cond) throw new Error(msg)
}
async function api(path, { token, method = 'GET', body } = {}) {
  const response = await fetch(`${API}${path}`, {
    method,
    headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  })
  const text = await response.text()
  return { status: response.status, json: text ? JSON.parse(text) : null }
}
const AXE = createRequire(import.meta.url).resolve('axe-core/axe.min.js')
/** axe (WCAG 2.2 A/AA) on what is on screen now. */
async function axeClean(pg, label) {
  await pg.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => {}))))
  await pg.addScriptTag({ path: AXE })
  const violations = await pg.evaluate(async () =>
    (await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } }))
      .violations.map((v) => `${v.id} ×${v.nodes.length} ${v.nodes[0]?.target}`))
  if (violations.length) throw new Error(`axe on ${label}: ${violations.join(', ')}`)
}
async function signIn(view, refreshToken, companyId) {
  const context = await browser.newContext(view)
  await context.addInitScript(
    ([rt, id]) => {
      if (!sessionStorage.getItem('__seeded')) {
        localStorage.setItem('sb.refreshToken', rt)
        localStorage.setItem('sb.lastClientIdentifier', id)
        sessionStorage.setItem('__seeded', '1')
      }
    },
    [refreshToken, companyId],
  )
  return { context, page: await context.newPage() }
}

/** A company signed up and set up through the API, as the set-up screen would. */
async function company(label, { kind = 'RESTAURANT', branches = ['Head Office'], features = {} } = {}) {
  const unique = randomUUID().slice(0, 6)
  const owner = (
    await api('/api/clients/signup', {
      method: 'POST',
      body: { name: `E2E Search ${label} ${unique}`, adminEmail: `search-${unique}@example.com`, password: PASSWORD },
    })
  ).json
  const token = owner.tokens.accessToken
  const state = (await api('/api/setup', { token })).json
  const done = await api('/api/setup/finish', { token, method: 'POST', body: { kind, branches, features: { ...state.suggested[kind], ...features } } })
  assert(done.status === 200, `set-up refused: ${JSON.stringify(done.json)}`)
  const companyId = owner.user.clientIdentifier
  const list = (await api('/api/branches', { token })).json.branches
  return { unique, token, companyId, refresh: owner.tokens.refreshToken, username: owner.user.username, branches: list }
}
/** A fresh sign-in for one more browser: a refresh token is swapped for a new one when used, so two can't share one. */
async function freshRefresh(who) {
  const login = await api('/api/auth/login', { method: 'POST', body: { clientIdentifier: who.companyId, username: who.username, password: PASSWORD } })
  assert(login.status === 200, `sign-in refused: ${JSON.stringify(login.json)}`)
  return login.json.tokens.refreshToken
}
async function product(token, name, sku, extra = {}) {
  const form = new FormData()
  form.append('product', new Blob([JSON.stringify({ name, sku, unitOfMeasure: 'KG', ...extra })], { type: 'application/json' }))
  const made = await fetch(`${API}/api/products`, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: form })
  const json = await made.json()
  assert(made.status < 300, `product ${name}: ${JSON.stringify(json)}`)
  return json
}

// ---------------------------------------------------------------------------------- a restaurant with two branches
const ivy = await company('Ivy', { branches: ['Head Office', 'Yaba'] })
const head = ivy.branches.find((b) => b.name === 'Head Office')
const u = ivy.unique
const water = await product(ivy.token, `Table water 75cl ${u}`, `TW-${u}`)
await product(ivy.token, `Tabasco sauce ${u}`, `TB-${u}`)
for (const kind of ['Mama Gold', 'ofada', 'brown', 'basmati']) await product(ivy.token, `Rice ${kind} ${u}`, `R${kind.slice(0, 2).toUpperCase()}-${u}`)
const mama = (await api('/api/company-vendors', { token: ivy.token, method: 'POST', body: { name: `Mama Gold Foods ${u}`, contactPhone: '08031110000' } })).json
const order = await api('/api/expected-deliveries', {
  token: ivy.token,
  method: 'POST',
  body: { vendorId: mama.id, branchId: head.id, purchaseOrder: true, lines: [{ productId: water.id, unit: 'KG', quantity: 10 }] },
})
assert(order.status < 300 && order.json.poNumber, `order: ${JSON.stringify(order.json)}`)
const poNumber = order.json.poNumber
const yaba = ivy.branches.find((b) => b.name === 'Yaba')
// Only for Yaba: never found at Head Office (the product-branches rule).
await product(ivy.token, `Yaba zobo ${u}`, `YZ-${u}`, { branchIds: [yaba.id] })
// Priced and in stock at Head Office, to sell from the till.
const chapman = await product(ivy.token, `Chapman ${u}`, `CH-${u}`, { unitPrice: 1500 })
const stocked = await api(`/api/products/${chapman.id}/stock/stock-in`, {
  token: ivy.token,
  method: 'POST',
  body: { quantity: 20, unitPrice: 500, branchId: head.id },
})
assert(stocked.status < 300, `stock-in refused: ${JSON.stringify(stocked.json)}`)

/** Two branches: a new phone asks where it is, once. All branches unless told. */
async function answerWhere(pg, where = /All branches/) {
  await pg.goto(`${UI}/app`)
  const question = pg.locator('form').filter({ has: pg.getByRole('heading', { name: 'Which branch are you at?' }) })
  // Asked once per person: a second phone signed in as them may already know.
  const asked = await question.waitFor({ timeout: 15000 }).then(() => true, () => false)
  if (!asked) return
  await question.getByRole('radio', { name: where }).check()
  await question.getByRole('button', { name: 'Continue' }).click()
  await question.waitFor({ state: 'detached' })
}
const box = (pg) => pg.getByRole('searchbox', { name: 'Search everything' })
const groupNames = (pg) => pg.locator('main section h2').allInnerTexts()
async function searchFor(pg, text) {
  await box(pg).fill(text)
  await pg.waitForURL((url) => url.searchParams.get('q') === text, { timeout: 10000 })
}

const laptop = await signIn(LAPTOP, ivy.refresh, ivy.companyId)
const lp = laptop.page
lp.on('pageerror', (e) => console.log('    pageerror:', e.message.slice(0, 300)))
lp.on('console', (m) => m.type() === 'error' && console.log('    console:', m.text().slice(0, 300)))
await answerWhere(lp)

await check('the menu starts with Search, with its key; ⌘K / Ctrl K anywhere opens the Search page, ready to type; / stays Inventory’s own', async () => {
  const menu = lp.getByRole('navigation').first()
  const first = menu.getByRole('link').first()
  assert((await first.innerText()).startsWith('Search'), `the menu starts with ${await first.innerText()}`)
  await menu.getByRole('link', { name: /^Search/ }).locator('kbd', { hasText: /⌘K|Ctrl K/ }).waitFor()
  await lp.goto(`${UI}/app/products`)
  await lp.getByRole('heading', { name: 'Inventory', level: 1 }).waitFor({ timeout: 20000 })
  // Inventory's / still means its own box.
  await lp.evaluate(() => document.activeElement?.blur())
  await lp.keyboard.press('/')
  assert(await lp.getByRole('searchbox').first().evaluate((el) => el === document.activeElement), '/ no longer goes to Inventory’s box')
  await lp.keyboard.press('ControlOrMeta+k')
  await lp.waitForURL(/\/app\/search$/)
  await lp.getByRole('heading', { name: 'Search', level: 1 }).waitFor()
  assert(await box(lp).evaluate((el) => el === document.activeElement), 'the box is not ready to type in')
  await lp.getByText('Type a name, a code or a number. You can find:').waitFor()
  await lp.screenshot({ path: SHOTS + '1-empty-laptop.png' })
})

await check('typing "tab": products and settings come in, names marked, Tabs says On or Off; Back returns to the results', async () => {
  await searchFor(lp, 'tab')
  await lp.locator(`[data-search-hit="Table water 75cl ${u}"]`).waitFor({ timeout: 20000 })
  await lp.locator(`[data-search-hit="Tabasco sauce ${u}"]`).waitFor()
  const tabs = lp.locator('[data-search-hit="Tabs (pay later)"]')
  await tabs.waitFor()
  assert(/\b(On|Off)\b/.test(await tabs.innerText()), `Tabs has no state: ${await tabs.innerText()}`)
  assert((await lp.locator('mark').first().innerText()).toLowerCase() === 'tab', 'what was typed is not marked')
  const groups = await groupNames(lp)
  assert(groups[0] === 'PRODUCTS' || groups[0] === 'Products', `groups ${groups}`)
  await lp.screenshot({ path: SHOTS + '2-tab-laptop.png', fullPage: true })
  await lp.locator(`[data-search-hit="Table water 75cl ${u}"]`).click()
  await lp.waitForURL(new RegExp(`/app/products/${water.id}$`))
  await lp.goBack()
  await lp.waitForURL(/\/app\/search\?q=tab$/)
  await lp.locator(`[data-search-hit="Table water 75cl ${u}"]`).waitFor({ timeout: 20000 })
})

await check('a supplier and its orders; typing the order number puts orders first', async () => {
  await searchFor(lp, `mama gold foods ${u}`)
  await lp.locator(`[data-search-hit="Mama Gold Foods ${u}"]`).waitFor({ timeout: 20000 })
  await lp.locator(`[data-search-hit="${poNumber} · Mama Gold Foods ${u}"]`).waitFor()
  await searchFor(lp, poNumber)
  // Until the new results arrive, the last search's stay on screen: wait for the order to lead.
  let groups = []
  for (let i = 0; i < 40 && groups[0] !== 'purchase orders'; i++) {
    groups = (await groupNames(lp)).map((g) => g.toLowerCase())
    if (groups[0] !== 'purchase orders') await lp.waitForTimeout(250)
  }
  assert(groups[0] === 'purchase orders', `first group ${groups[0]}`)
  await lp.locator(`[data-search-hit^="${poNumber}"]`).click()
  await lp.waitForURL(new RegExp(`/app/purchase-orders/${order.json.id}$`))
})

await check('more than 3 products: "All 4 products" opens Inventory already searched', async () => {
  await lp.goto(`${UI}/app/search?q=${encodeURIComponent(`rice`)}`)
  await box(lp).waitFor()
  const all = lp.getByRole('link', { name: /^All \d+ products called “rice”/ })
  await all.waitFor({ timeout: 20000 })
  assert((await lp.locator('[data-search-hit^="Rice"]').count()) === 3, 'not 3 products shown')
  await all.click()
  await lp.waitForURL(/\/app\/products\?q=rice/)
  await lp.locator(`text=Rice basmati ${u}`).first().waitFor({ timeout: 20000 })
})

await check('pages and settings by the words people use: VAT, staff, price sheet; a setting opens Settings at its line', async () => {
  await lp.goto(`${UI}/app/search?q=staff`)
  await lp.locator('[data-search-hit="Users"]').waitFor({ timeout: 20000 })
  await searchFor(lp, 'price sheet')
  await lp.locator('[data-search-hit="Price sheet"]').waitFor()
  await searchFor(lp, 'vat')
  await lp.locator('[data-search-hit="Charges and taxes"]').click()
  await lp.waitForURL(/\/app\/settings#charges$/)
  await lp.locator('[data-setting="charges"]').waitFor({ timeout: 20000 })
  await lp.waitForTimeout(1000)
  const top = await lp.locator('[data-setting="charges"]').evaluate((el) => el.getBoundingClientRect().top)
  assert(top >= 0 && top < 300, `Settings didn't land on Charges and taxes (top ${top})`)
})

await check('nothing found: a spelling hint, and Add a product with the name filled in', async () => {
  await lp.goto(`${UI}/app/search?q=plantian${u}`)
  await lp.getByText(`Nothing called “plantian${u}”`).waitFor({ timeout: 20000 })
  await lp.getByText('Check the spelling, or type less of it, like “plan”.').waitFor()
  await lp.getByRole('link', { name: `Add a product called “plantian${u}”` }).click()
  await lp.waitForURL(/\/app\/products\/new\?name=/)
  assert((await lp.getByLabel('Name', { exact: true }).inputValue()) === `plantian${u}`, 'the name is not filled in')
})

await check('a page’s own box that finds nothing offers to look everywhere: Inventory, Suppliers, Purchase orders', async () => {
  await lp.goto(`${UI}/app/products?q=${encodeURIComponent(`mama gold foods ${u}`)}`)
  await lp.getByText('No products match your search.').waitFor({ timeout: 20000 })
  await lp.getByRole('link', { name: `Look everywhere for “mama gold foods ${u}”` }).click()
  await lp.waitForURL(/\/app\/search\?q=/)
  await lp.locator(`[data-search-hit="Mama Gold Foods ${u}"]`).waitFor({ timeout: 20000 })
  await lp.goto(`${UI}/app/vendors?q=tabasco`)
  await lp.getByRole('link', { name: 'Look everywhere for “tabasco”' }).waitFor({ timeout: 20000 })
  await lp.goto(`${UI}/app/purchase-orders?q=tabasco`)
  await lp.getByRole('link', { name: 'Look everywhere for “tabasco”' }).waitFor({ timeout: 20000 })
})
await laptop.context.close()

await check('the till: an item it can’t find offers to look everywhere, and coming back keeps the sale', async () => {
  const { context, page: till } = await signIn(LAPTOP, await freshRefresh(ivy), ivy.companyId)
  await answerWhere(till, /Head Office/)
  await till.goto(`${UI}/app/sell`)
  // This company keeps tabs, so the till opens on Tabs: the counter is one tap away.
  await till.getByRole('tab', { name: 'Counter' }).click()
  const scan = till.getByLabel('Scan or search a product')
  await scan.waitFor({ timeout: 30000 })
  await scan.fill(`CH-${u}`)
  await scan.press('Enter')
  const sale = till.getByRole('list', { name: 'This sale' })
  await sale.locator('li').filter({ hasText: `Chapman ${u}` }).waitFor({ timeout: 20000 })
  await scan.fill(`mama gold foods ${u}`)
  await till.getByText(`Nothing matches “mama gold foods ${u}”.`).waitFor({ timeout: 20000 })
  await till.screenshot({ path: SHOTS + '4-till-look-everywhere-laptop.png' })
  await till.getByRole('link', { name: `Look everywhere for “mama gold foods ${u}”` }).click()
  await till.locator(`[data-search-hit="Mama Gold Foods ${u}"]`).waitFor({ timeout: 20000 })
  await till.goBack()
  await till.waitForURL(/\/app\/sell/)
  await sale.locator('li').filter({ hasText: `Chapman ${u}` }).waitFor({ timeout: 20000 })
  await context.close()
})

const phone = await signIn(PHONE, await freshRefresh(ivy), ivy.companyId)
const page = phone.page
await answerWhere(page)

await check('on a phone: Search is first in the menu, no sideways scroll, and the page passes axe', async () => {
  await page.goto(`${UI}/app/products`)
  await page.getByRole('button', { name: 'Open menu' }).click()
  const menuSearch = page.getByRole('link', { name: /^Search/ }).first()
  await menuSearch.waitFor()
  await menuSearch.click()
  await page.waitForURL(/\/app\/search$/)
  await axeClean(page, 'Search, nothing typed (phone)')
  await searchFor(page, 'tab')
  await page.locator(`[data-search-hit="Table water 75cl ${u}"]`).waitFor({ timeout: 20000 })
  const wide = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)
  assert(!wide, 'the page scrolls sideways')
  await axeClean(page, 'Search results (phone)')
  await page.screenshot({ path: SHOTS + '3-tab-phone.png', fullPage: true })
})
await phone.context.close()

// ---------------------------------------------------------------------------------------- staff
const roles = (await api('/api/roles', { token: ivy.token })).json
await check('a storekeeper at Head Office: no suppliers if they may not see them, no Yaba-only product, no Add a product if they may not add', async () => {
  const role = roles.find((r) => r.name === 'STOREKEEPER')
  const username = `sk-${u}`
  const made = await api('/api/users', { token: ivy.token, method: 'POST', body: { username, password: PASSWORD, roleId: role.id, branchIds: [head.id] } })
  assert(made.status < 300, `couldn't add the storekeeper: ${JSON.stringify(made.json)}`)
  const login = (await api('/api/auth/login', { method: 'POST', body: { clientIdentifier: ivy.companyId, username, password: PASSWORD } })).json
  const perms = (role.permissions ?? login.user?.permissions ?? []).map((p) => (typeof p === 'string' ? p : p.code ?? p.name))
  const { context, page: sk } = await signIn(PHONE, login.tokens.refreshToken, ivy.companyId)
  await sk.goto(`${UI}/app/search?q=${encodeURIComponent(`mama gold foods ${u}`)}`)
  await box(sk).waitFor({ timeout: 30000 })
  await sk.waitForTimeout(2500)
  const groups = (await groupNames(sk)).map((g) => g.toLowerCase())
  if (!perms.includes('VIEW_VENDORS')) assert(!groups.includes('suppliers'), `a storekeeper sees suppliers: ${groups}`)
  // At Head Office: a product for every branch is found; one only for Yaba isn't.
  await sk.goto(`${UI}/app/search?q=${encodeURIComponent(`table water 75cl ${u}`)}`)
  await sk.locator(`[data-search-hit="Table water 75cl ${u}"]`).waitFor({ timeout: 20000 })
  await sk.goto(`${UI}/app/search?q=${encodeURIComponent(`yaba zobo ${u}`)}`)
  await sk.getByText(`Nothing called “yaba zobo ${u}”`).waitFor({ timeout: 20000 })
  await sk.goto(`${UI}/app/search?q=zzz${u}`)
  await sk.getByText(`Nothing called “zzz${u}”`).waitFor({ timeout: 20000 })
  const canAdd = perms.includes('MANAGE_PRODUCTS')
  assert((await sk.getByRole('link', { name: /Add a product called/ }).count()) === (canAdd ? 1 : 0), 'Add a product shown to the wrong person')
  await context.close()
})

await browser.close()
const failed = results.filter(([s]) => s === 'FAIL')
console.log(`\n${results.length - failed.length}/${results.length} passed`)
for (const [, name, message] of failed) console.log('  FAIL', name, '-', message.split('\n')[0])
process.exit(failed.length ? 1 : 0)
