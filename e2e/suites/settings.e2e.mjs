// Settings: the map (SETTINGS_WAYFINDING_PLAN.md, mock-up BcZVd4mV1XPasg81kDz89V row 7), against the production preview
// (4173) and the real API (8081). Company and Settings in the menu; Settings' rows and What you use, each line saying
// what's true now and giving one way in; the trail on every settings page (two levels on a phone); automatic SKUs on
// for a new company; staff see On or Off and who sets them, with the way in to what they may change; a one-branch
// company sees no branch word.
import { chromium } from 'playwright'
import { execSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { createRequire } from 'node:module'
import { API, UI, launchOptions, psqlCommand, shotsPrefix } from '../config.mjs'

const psql = (sql) => execSync(psqlCommand, { input: sql }).toString().trim()
const SHOTS = shotsPrefix('settings')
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
      body: { name: `E2E Settings ${label} ${unique}`, adminEmail: `settings-${unique}@example.com`, password: PASSWORD },
    })
  ).json
  const token = owner.tokens.accessToken
  const state = (await api('/api/setup', { token })).json
  const done = await api('/api/setup/finish', { token, method: 'POST', body: { kind, branches, features: { ...state.suggested[kind], ...features } } })
  assert(done.status === 200, `set-up refused: ${JSON.stringify(done.json)}`)
  const companyId = owner.user.clientIdentifier
  const list = (await api('/api/branches', { token })).json.branches
  return { unique, token, companyId, refresh: owner.tokens.refreshToken, branches: list }
}

// ---------------------------------------------------------------------------------- a restaurant with two branches
const ivy = await company('Ivy', { branches: ['Head Office', 'Yaba'], features: { tickets: true } })
const head = ivy.branches.find((b) => b.name === 'Head Office')
const yaba = ivy.branches.find((b) => b.name === 'Yaba')
await api(`/api/branches/${head.id}/tables`, { token: ivy.token, method: 'POST', body: { count: 12 } })
// Set-up made a VAT, switched off: switch it on at Head Office.
const setUpVat = (await api(`/api/branches/${head.id}/charges`, { token: ivy.token })).json.find((c) => c.name === 'VAT')
const vat = await api(`/api/charges/${setUpVat.id}`, {
  token: ivy.token,
  method: 'PATCH',
  body: { name: 'VAT', kind: 'PERCENT', value: 7.5, included: false, applies: 'EVERY_SALE', active: true },
})
if (vat.status >= 300) console.log('charge refused', vat.status, JSON.stringify(vat.json))
await api(`/api/branches/${yaba.id}/tickets`, { token: ivy.token, method: 'PUT', body: { on: false } })
await api('/api/company-categories', { token: ivy.token, method: 'POST', body: { name: 'Soups' } })

/** Two branches: a new phone asks where it is, once. All branches, so Settings shows both. */
async function answerWhere(pg) {
  await pg.goto(`${UI}/app`)
  const question = pg.locator('form').filter({ has: pg.getByRole('heading', { name: 'Which branch are you at?' }) })
  await question.waitFor({ timeout: 30000 })
  await question.getByRole('radio', { name: /All branches/ }).check()
  await question.getByRole('button', { name: 'Continue' }).click()
  await question.waitFor({ state: 'detached' })
}
const phone = await signIn(PHONE, ivy.refresh, ivy.companyId)
const page = phone.page
await answerWhere(page)

await check('Automatic SKUs switched on from Settings start as the name and a number: Rice gets RICE-0001', async () => {
  // Production starts a new company with them on (AutomaticSkusAtSignupIntegrationTest); the local API, as the tests
  // run, starts it off, so this switches them on here, from an empty pattern.
  await page.goto(`${UI}/app/settings`)
  const sku = page.getByRole('switch', { name: 'Automatic SKUs' })
  await sku.waitFor({ timeout: 20000 })
  if ((await sku.getAttribute('aria-checked')) !== 'true') await sku.click()
  await page.locator('[data-setting="automatic-skus"]').getByRole('link', { name: /Like RICE-0001, for a product called Rice/ }).waitFor()
  const settings = (await api('/api/products/sku-settings', { token: ivy.token })).json
  assert(settings.enabled === true && settings.pattern === '{NAME:4}-{SEQ:4}', JSON.stringify(settings))
  const form = new FormData()
  form.append('product', new Blob([JSON.stringify({ name: 'Rice', unitOfMeasure: 'KG' })], { type: 'application/json' }))
  const made = await fetch(`${API}/api/products`, { method: 'POST', headers: { Authorization: `Bearer ${ivy.token}` }, body: form })
  const product = await made.json()
  assert(product.sku === 'RICE-0001', `sku ${product.sku}`)
})

await check('adding a product with automatic SKUs on: the SKU box is open, shows the one it would get, and keeps a typed one', async () => {
  await page.goto(`${UI}/app/products/new`)
  await page.getByLabel('Name', { exact: true }).fill('Beans')
  const sku = page.getByLabel('SKU', { exact: true })
  await sku.waitFor({ timeout: 20000 })
  assert(await sku.isEditable(), 'the SKU box is locked')
  await page.getByText(/^Leave it empty and it gets BEAN-\d{4}\. Or type your own\.$/).waitFor()
  assert(/^BEAN-\d{4}$/.test(await sku.getAttribute('placeholder')), `placeholder ${await sku.getAttribute('placeholder')}`)
  await page.screenshot({ path: SHOTS + '0-add-product-sku-phone.png' })
  await sku.fill('OWN-BEANS')
  for (let i = 0; i < 8 && !(await page.getByRole('button', { name: /^Create/ }).isVisible()); i++) {
    await page.getByRole('button', { name: /^Next: / }).click()
    await page.waitForTimeout(300)
  }
  await page.getByRole('button', { name: /^Create/ }).click()
  await page.waitForURL(/\/app\/products\/[0-9a-f-]{36}$/, { timeout: 30000 })
  const found = (await api('/api/products?search=Beans&size=5', { token: ivy.token })).json.content.find((p) => p.name === 'Beans')
  assert(found?.sku === 'OWN-BEANS', `saved as ${found?.sku}`)
})

await check('the menu has Company, then Settings under it; Settings opens the map', async () => {
  await page.goto(`${UI}/app`)
  await page.getByRole('button', { name: 'Open menu' }).click()
  const nav = page.getByRole('navigation').filter({ has: page.getByRole('link', { name: 'Settings' }) }).first()
  const labels = await nav.getByRole('link').allInnerTexts()
  const company = labels.findIndex((l) => l.trim() === 'Company')
  assert(company >= 0 && labels[company + 1]?.trim() === 'Settings', `menu: ${labels.join(' | ')}`)
  assert(labels.some((l) => l.trim() === 'Stock movements'), 'Stock movements not in sentence case')
  await nav.getByRole('link', { name: 'Settings' }).click()
  await page.waitForURL(`${UI}/app/settings`)
  await page.getByRole('heading', { name: 'Settings', level: 1 }).waitFor()
})

await check('the rows: Company (name, currency), Branches · 2, Your profile; then What you use in four groups', async () => {
  await page.getByRole('link', { name: /^Company/ }).getByText(/prices in Naira \(₦\)/).waitFor({ timeout: 20000 })
  await page.getByRole('link', { name: /^Branches · 2/ }).getByText('Head Office, Yaba').waitFor()
  await page.getByRole('link', { name: /^Your profile/ }).waitFor()
  await page.getByRole('heading', { name: 'What you use' }).waitFor()
  for (const group of ['Stock', 'Selling', 'Buying', 'People']) await page.getByRole('heading', { name: group, exact: true }).waitFor()
  assert((await page.locator('[data-settings-ask]').count()) === 0, 'the owner is told to ask someone')
  for (const id of ['units', 'stock-counts', 'stock-alerts', 'suppliers', 'purchase-orders', 'purchase-history', 'quick-mode', 'notifications']) {
    assert((await page.locator(`[data-setting="${id}"]`).getByText('Included').count()) === 1, `${id} isn't Included`)
  }
  await page.screenshot({ path: SHOTS + '1-settings-phone.png', fullPage: true })
})

await check('each line says what is true now, per branch, and the branch is the way in', async () => {
  const areas = page.locator('[data-setting="areas"]')
  await areas.getByRole('link', { name: /Head Office: Store, Kitchen, Bar/ }).waitFor()
  await areas.getByRole('link', { name: /Yaba:/ }).waitFor()
  const tables = page.locator('[data-setting="tables"]')
  await tables.getByRole('link', { name: 'Head Office: 12 tables' }).waitFor()
  await tables.getByRole('link', { name: 'Yaba: no tables' }).waitFor()
  await page.locator('[data-setting="charges"]').getByRole('link', { name: 'Head Office: VAT 7.5%' }).waitFor()
  await page.locator('[data-setting="charges"]').getByRole('link', { name: 'Yaba: none on' }).waitFor()
  const tickets = page.locator('[data-setting="tickets"]')
  await tickets.getByRole('link', { name: 'Head Office: on' }).waitFor()
  await tickets.getByRole('link', { name: 'Yaba: off' }).waitFor()
  await page.locator('[data-setting="categories"]').getByRole('link', { name: '1 category' }).waitFor()
  await page.locator('[data-setting="automatic-skus"]').getByRole('link', { name: /Like RICE-0001, for a product called Rice/ }).waitFor()
  await page.locator('[data-setting="record-sales"]').getByText('Every branch').waitFor()
  await tables.getByRole('link', { name: 'Yaba: no tables' }).click()
  await page.waitForURL(new RegExp(`/app/company/branches/${yaba.id}\\?tab=selling`))
  await page.getByRole('tab', { name: 'Selling', selected: true }).waitFor().catch(async () => {
    await page.getByRole('heading', { name: 'Yaba' }).waitFor()
  })
})

await check('the trail: Settings › Branches › Yaba, two levels on a phone, and each level goes back up', async () => {
  const trail = page.getByRole('navigation', { name: 'Where you are' })
  await trail.getByRole('heading', { name: 'Yaba', level: 1 }).waitFor()
  assert(await trail.getByRole('link', { name: 'Branches', exact: true }).isVisible(), 'Branches not shown on a phone')
  assert(!(await trail.getByRole('link', { name: 'Settings', exact: true }).isVisible()), 'three levels on a phone')
  const box = await trail.getByRole('link', { name: 'Back to Branches' }).boundingBox()
  assert(box && box.height >= 44, `back arrow ${box?.height}px tall`)
  await page.screenshot({ path: SHOTS + '2-branch-trail-phone.png' })
  await trail.getByRole('link', { name: 'Branches', exact: true }).click()
  await page.waitForURL(`${UI}/app/company/branches`)
  await page.getByRole('navigation', { name: 'Where you are' }).getByRole('link', { name: 'Settings', exact: true }).click()
  await page.waitForURL(`${UI}/app/settings`)
})

await check('Company, Your profile and Automatic SKUs say where they are; Company has no selling switches now', async () => {
  for (const [path, title] of [
    ['/app/company', 'Company'],
    ['/app/profile', 'Your profile'],
    ['/app/products/sku-settings', 'Automatic SKUs'],
  ]) {
    await page.goto(`${UI}${path}`)
    const trail = page.getByRole('navigation', { name: 'Where you are' })
    await trail.getByRole('heading', { name: title, level: 1 }).waitFor({ timeout: 20000 })
    await trail.getByRole('link', { name: 'Settings', exact: true }).waitFor()
  }
  await page.goto(`${UI}/app/company`)
  await page.getByRole('navigation', { name: 'Where you are' }).waitFor()
  await page.waitForTimeout(800)
  assert((await page.getByRole('switch').count()) === 0, 'a switch is still on the Company page')
  assert((await page.getByText('How you use your stock').count()) === 0, '"How you use your stock" still shown')
})

await check('the switches act at once from Settings: Tabs, and Automatic SKUs off and on', async () => {
  await page.goto(`${UI}/app/settings`)
  const tabs = page.getByRole('switch', { name: 'Tabs (pay later)' })
  await tabs.waitFor({ timeout: 20000 })
  const before = await tabs.getAttribute('aria-checked')
  await tabs.click()
  await page.waitForFunction((b) => document.querySelector('[aria-labelledby="tabs-label"]')?.getAttribute('aria-checked') !== b, before)
  await tabs.click()
  await page.waitForFunction((b) => document.querySelector('[aria-labelledby="tabs-label"]')?.getAttribute('aria-checked') === b, before)
  const sku = page.getByRole('switch', { name: 'Automatic SKUs' })
  assert((await sku.getAttribute('aria-checked')) === 'true', 'Automatic SKUs not on')
  await sku.click()
  await page.locator('[data-setting="automatic-skus"]').getByRole('link', { name: 'Off: each new SKU is typed in' }).waitFor()
  assert((await api('/api/products/sku-settings', { token: ivy.token })).json.enabled === false, 'still on in the API')
  await sku.click()
  await page.locator('[data-setting="automatic-skus"]').getByRole('link', { name: /Like RICE-0001/ }).waitFor()
})

await check('Categories opens the categories; a link to a line lands on it', async () => {
  await page.locator('[data-setting="categories"]').getByRole('link', { name: '1 category' }).click()
  await page.getByRole('dialog', { name: 'Categories' }).waitFor({ timeout: 20000 })
  await page.goto(`${UI}/app/settings#count-cash`)
  await page.getByRole('switch', { name: 'Count cash at open and close' }).waitFor()
  await page.waitForTimeout(500)
  const top = await page.locator('#count-cash').evaluate((el) => el.getBoundingClientRect().top)
  assert(top >= 0 && top < 300, `Count cash is at ${top}px`)
})

await check('with Record sales off, what comes with it stays in place, greyed, and says so; Undo puts it back', async () => {
  await page.goto(`${UI}/app/settings`)
  const sales = page.getByRole('switch', { name: 'Record sales' })
  await sales.waitFor({ timeout: 20000 })
  await sales.click()
  const undo = page.getByRole('status').filter({ hasText: 'Record sales is off' })
  await undo.waitFor()
  for (const id of ['sell-things-you-make', 'tables', 'tabs', 'tickets', 'charges', 'payment-accounts', 'count-cash', 'branch-prices']) {
    const line = page.locator(`[data-setting="${id}"]`)
    assert((await line.count()) === 1, `${id} disappeared`)
    await line.getByText('Comes with Record sales.').waitFor()
    assert((await line.getByRole('switch').count()) === 0, `${id} still has a switch`)
  }
  await page.screenshot({ path: SHOTS + '3-sales-off-phone.png', fullPage: true })
  await undo.getByRole('button', { name: 'Undo' }).click()
  await page.waitForFunction(() => document.querySelector('[aria-labelledby="record-sales-label"]')?.getAttribute('aria-checked') === 'true')
  await page.getByRole('switch', { name: 'Sell things you make' }).waitFor()
})

await check('Settings on a phone has no sideways scroll and passes axe', async () => {
  await page.goto(`${UI}/app/settings`)
  await page.getByRole('switch', { name: 'Record sales' }).waitFor({ timeout: 20000 })
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  assert(wide <= 0, `${wide}px sideways scroll`)
  await axeClean(page, 'Settings on a phone')
})

await check('on a laptop: two columns, Stock, Buying and People left, Selling right; the trail shows every level', async () => {
  const laptop = await signIn(LAPTOP, (await phone.context.storageState()).origins.flatMap((o) => o.localStorage).find((i) => i.name === 'sb.refreshToken').value, ivy.companyId)
  await answerWhere(laptop.page)
  await laptop.page.goto(`${UI}/app/settings`)
  await laptop.page.getByRole('switch', { name: 'Record sales' }).waitFor({ timeout: 20000 })
  const x = async (name) => (await laptop.page.getByRole('heading', { name, exact: true }).boundingBox()).x
  assert((await x('Stock')) < (await x('Selling')), 'Selling not on the right')
  assert((await x('Buying')) === (await x('Stock')), 'Buying not under Stock')
  await laptop.page.screenshot({ path: SHOTS + '4-settings-laptop.png', fullPage: true })
  await axeClean(laptop.page, 'Settings on a laptop')
  await laptop.page.goto(`${UI}/app/company/branches/${head.id}?tab=selling`)
  const trail = laptop.page.getByRole('navigation', { name: 'Where you are' })
  await trail.getByRole('heading', { name: /Head Office/, level: 1 }).waitFor({ timeout: 20000 })
  assert(await trail.getByRole('link', { name: 'Settings', exact: true }).isVisible(), 'Settings missing from the laptop trail')
  assert(await trail.getByRole('link', { name: 'Branches', exact: true }).isVisible(), 'Branches missing from the laptop trail')
  await laptop.context.close()
})

// ---------------------------------------------------------------------------------------- staff
const roles = (await api('/api/roles', { token: ivy.token })).json
async function staff(roleName, name) {
  const role = roles.find((r) => r.name === roleName)
  const username = `${name}-${ivy.unique}`
  const made = await api('/api/users', { token: ivy.token, method: 'POST', body: { username, password: PASSWORD, roleId: role.id, branchIds: [head.id] } })
  assert(made.status < 300, `couldn't add ${name}: ${JSON.stringify(made.json)}`)
  const login = (await api('/api/auth/login', { method: 'POST', body: { clientIdentifier: ivy.companyId, username, password: PASSWORD } })).json
  return signIn(PHONE, login.tokens.refreshToken, ivy.companyId)
}

await check('a storekeeper sees the same list, On or Off in place of switches, and who sets them; no Branches row', async () => {
  const { context, page: sk } = await staff('STOREKEEPER', 'sk')
  await sk.goto(`${UI}/app/settings`)
  await sk.getByText('Set by your company’s administrator. Here’s what’s on, so you know what you can use. To change something, ask them.').waitFor({ timeout: 20000 })
  await sk.locator('[data-setting="record-sales"]').getByText('On', { exact: true }).waitFor()
  assert((await sk.getByRole('switch').count()) === 0, 'a storekeeper has a switch')
  assert((await sk.getByRole('link', { name: /^Branches/ }).count()) === 0, 'a Branches row for someone who can’t manage branches')
  assert((await sk.getByText(/your owner/i).count()) === 0, '"your owner" shown')
  await sk.screenshot({ path: SHOTS + '5-staff-phone.png', fullPage: true })
  await axeClean(sk, 'Settings as a storekeeper')
  await context.close()
})

await check('someone who manages products gets the Automatic SKUs switch and its page, and nothing else', async () => {
  const { context, page: pm } = await staff('PROCUREMENT_MANAGER', 'pm')
  await pm.goto(`${UI}/app/settings`)
  await pm.locator('[data-settings-ask]').waitFor({ timeout: 20000 })
  await pm.getByRole('switch', { name: 'Automatic SKUs' }).waitFor()
  assert((await pm.getByRole('switch').count()) === 1, `${await pm.getByRole('switch').count()} switches`)
  await pm.locator('[data-setting="automatic-skus"]').getByRole('link', { name: /Like RICE-0001/ }).click()
  await pm.waitForURL(`${UI}/app/products/sku-settings`)
  await context.close()
})

// ------------------------------------------------------------------------------------ a one-branch shop
await check('a one-branch shop sees no branch word in What you use, and Tickets switches right here', async () => {
  const shop = await company('Shop', { kind: 'SHOP', branches: ['Main Shop'], features: { recordSales: true } })
  const { context, page: sp } = await signIn(PHONE, shop.refresh, shop.companyId)
  await sp.goto(`${UI}/app/settings`)
  const tickets = sp.getByRole('switch', { name: 'Kitchen and bar tickets' })
  await tickets.waitFor({ timeout: 20000 })
  const text = await sp.locator('main').innerText()
  assert(!text.includes('Every branch') && !text.includes('Main Shop'), 'a branch word on a one-branch Settings')
  assert((await sp.locator('[data-setting="branch-prices"]').count()) === 0, 'Different prices with one branch')
  await tickets.click()
  for (let i = 0; i < 40 && !(await api('/api/branches', { token: shop.token })).json.branches[0].ticketsOn; i++) await sp.waitForTimeout(250)
  assert((await api('/api/branches', { token: shop.token })).json.branches[0].ticketsOn === true, 'tickets not on')
  await sp.screenshot({ path: SHOTS + '6-one-branch-phone.png', fullPage: true })
  await context.close()
})

await phone.context.close()
await browser.close()
const failed = results.filter(([s]) => s === 'FAIL')
console.log(`\n${results.length - failed.length}/${results.length} passed`)
for (const [, name, message] of failed) console.log('  FAIL', name, '-', message.split('\n')[0])
process.exit(failed.length ? 1 : 0)
