// End-to-end checks for selling in other units (SELL_IN_UNITS_PLAN.md, V123), against the production preview and the API.
// A pot of stew kept in litres: 50 L in stock, a Keg of 10 L, and its own units Portion (0.2 L) and Big portion (0.35 L).
//   1. The Price step: a "Sell in" chip for each unit, a price box for each one sold; a blank box shows its worked-out
//      price. Turning the litre off moves the main price to the next unit, worked out. The till opens in Portion.
//   2. The product page says each unit's price.
//   3. Record a sale: Stew drops down only the units it sells in (no L), Portion first at ₦1,500; Big portion is
//      ₦2,500 at its own price and its own line; one cash sale takes 0.55 L off the 50 L. A line switched to a unit
//      another line is in joins it.
import { chromium } from 'playwright'
import { randomUUID } from 'node:crypto'
import { execSync } from 'node:child_process'
import { API, UI, launchOptions, psqlCommand as PSQL, shotsPrefix } from '../config.mjs'

const SHOTS = shotsPrefix('sell-in')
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
      await pg.screenshot({ path: SHOTS + `fail-${results.length}-${i++}.png` }).catch(() => {})
    }
  }
}
function assert(cond, msg) {
  if (!cond) throw new Error(msg)
}
async function waitFor(predicate, what, timeoutMs = 20_000) {
  const until = Date.now() + timeoutMs
  while (Date.now() < until) {
    if (await predicate()) return
    await new Promise((resolve) => setTimeout(resolve, 400))
  }
  throw new Error(`timed out waiting for ${what}`)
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

browser = await chromium.launch(launchOptions)
const unique = randomUUID().slice(0, 8)
const owner = (
  await api('/api/clients/signup', {
    method: 'POST',
    body: { name: `E2E Sell in ${unique}`, adminEmail: `sellin-${unique}@example.com`, password: PASSWORD, confirmPassword: PASSWORD },
  })
).json
const token = owner.tokens.accessToken
await api('/api/company/selling', { token, method: 'PUT', body: { sellsStock: true, source: 'OWNER' } })
const form = new FormData()
form.append(
  'product',
  new Blob(
    [
      JSON.stringify({
        name: 'Stew',
        sku: `SI-STEW-${unique}`,
        unitOfMeasure: 'LITER',
        packagingUnit: 'KEG',
        packagingSize: 10,
        measures: [
          { name: 'Portion', size: 0.2 },
          { name: 'Big portion', size: 0.35 },
        ],
      }),
    ],
    { type: 'application/json' },
  ),
)
const stew = (await api('/api/products', { token, method: 'POST', body: form })).json
assert(stew?.id, `stew not created: ${JSON.stringify(stew)}`)
const stocked = await api(`/api/products/${stew.id}/stock/stock-in`, { token, method: 'POST', body: { quantity: 50 } })
assert(stocked.status < 300, JSON.stringify(stocked))

const context = await browser.newContext({ viewport: { width: 1280, height: 900 } })
await context.addInitScript(
  ([rt]) => {
    if (!localStorage.getItem('__seeded')) {
      localStorage.setItem('sb.refreshToken', rt)
      localStorage.setItem('__seeded', '1')
    }
  },
  [owner.tokens.refreshToken],
)
const page = await context.newPage()
page.on('pageerror', (error) => console.log('   page error:', error.message))
const sellIn = page.locator('[data-sell-in]')
const chip = (name) => sellIn.getByRole('group', { name: 'Sell in' }).getByRole('button', { name, exact: true })
const box = (unit) => sellIn.getByLabel(new RegExp(`per ${unit}$`))

await check('the Price step: a chip for each unit, a box for each one sold, blank ones worked out', async () => {
  await page.goto(`${UI}/app/products/${stew.id}/edit#price`)
  await sellIn.waitFor({ timeout: 20000 })
  for (const name of ['L', 'Keg of 10 L', 'Portion', 'Big portion']) {
    assert((await chip(name).getAttribute('aria-pressed')) === 'true', `${name} chip not on`)
  }
  await box('L').fill('7500')
  await waitFor(async () => (await box('portion').getAttribute('placeholder')) === '1,500', 'portion worked out at 1,500')
  assert((await box('big portion').getAttribute('placeholder')) === '2,625', `big portion: ${await box('big portion').getAttribute('placeholder')}`)
  assert((await box('keg').getAttribute('placeholder')) === '75,000', `keg: ${await box('keg').getAttribute('placeholder')}`)
  await sellIn.getByText('Till opens in this').waitFor()
  await page.screenshot({ path: SHOTS + '1-price-step.png', fullPage: true })
})

await check('turning the litre off moves the main price to the keg, worked out; the till opens in Portion', async () => {
  await chip('L').click()
  assert((await chip('L').getAttribute('aria-pressed')) === 'false', 'L still on')
  assert((await box('L').count()) === 0, 'an L box is still there')
  await waitFor(async () => (await box('keg').inputValue()) === '75000', 'the keg box carrying 75000')
  await sellIn.getByRole('listitem').filter({ hasText: 'Portion' }).filter({ hasNotText: 'Big' }).getByRole('button', { name: 'Open till in this' }).click()
  await box('keg').fill('70000')
  await box('portion').fill('1500')
  await box('big portion').fill('2500')
  const first = sellIn.getByRole('listitem').first()
  await first.getByText('Portion', { exact: true }).waitFor()
  await first.getByText('Till opens in this').waitFor()
  await page.screenshot({ path: SHOTS + '2-price-step-set.png', fullPage: true })
  await page.getByRole('button', { name: 'Save changes' }).click()
  await page.waitForURL(new RegExp(`/app/products/${stew.id}$`), { timeout: 20000 })
  const saved = (await api(`/api/products/${stew.id}`, { token })).json
  assert(JSON.stringify(saved.sellIn) === JSON.stringify(['Portion', 'KEG:10', 'Big portion']), `sellIn ${JSON.stringify(saved.sellIn)}`)
  assert(saved.unitPriceEnteredUnit === 'KEG' && Number(saved.unitPriceEntered) === 70000, `main ${saved.unitPriceEntered} ${saved.unitPriceEnteredUnit}`)
  assert(Number(saved.unitPrices?.Portion) === 1500 && Number(saved.unitPrices?.['Big portion']) === 2500, `unitPrices ${JSON.stringify(saved.unitPrices)}`)
})

await check('the product page says each unit it sells in, at its price', async () => {
  await page.getByText('Sells in: Portion ₦1,500 · Keg of 10 L ₦70,000 · Big portion ₦2,500').waitFor({ timeout: 20000 })
  await page.screenshot({ path: SHOTS + '3-product-page.png', fullPage: true })
})

await check('Record a sale: Stew drops down only the units it sells in; a portion at ₦1,500, a big portion at its own ₦2,500', async () => {
  await page.goto(`${UI}/app/sell`)
  const grid = page.getByRole('list', { name: 'Tap to add' })
  // Sold in several units (Look 9, 2026-12-21): the product opens its unit list instead of adding.
  const opener = grid.getByRole('button', { name: /^Stew: pick a unit, 3 units/ })
  await opener.waitFor({ timeout: 20000 })
  await grid.getByText('₦1,500 a portion').waitFor()
  await opener.click({ position: { x: 12, y: 10 } })
  const menu = page.getByRole('group', { name: 'Stew units' })
  await menu.waitFor()
  const offered = (await menu.getByRole('button').evaluateAll((items) => items.map((item) => item.getAttribute('aria-label'))))
  assert(
    JSON.stringify(offered) === JSON.stringify(['Add Stew, Portion, ₦1,500', 'Add Stew, Keg of 10 L, ₦70,000', 'Add Stew, Big portion, ₦2,500']),
    `offered ${JSON.stringify(offered)}`,
  )
  await page.screenshot({ path: SHOTS + '4a-unit-list.png' })
  await menu.getByRole('button', { name: /^Add Stew, Portion/ }).click()
  await menu.waitFor({ state: 'detached' })
  const units = page.getByLabel(/^Unit for Stew/)
  await units.first().waitFor()
  assert((await units.first().inputValue()) === 'Portion', `added as ${await units.first().inputValue()}`)
  await page.getByRole('group', { name: 'Paid with, ₦1,500' }).waitFor()
  // The portion is now a card on Stew: tapping it is one more portion, not the list.
  await grid.getByRole('button', { name: 'One more Stew, Portion, 1 in the sale' }).waitFor()
  // A big portion is its own line, at its own price, and comes to the front.
  await opener.click({ position: { x: 12, y: 10 } })
  await menu.getByRole('button', { name: /^Add Stew, Big portion/ }).click()
  await page.getByRole('group', { name: 'Paid with, ₦4,000' }).waitFor()
  assert((await units.count()) === 2, `${await units.count()} Stew lines`)
  await grid.getByRole('button', { name: 'One more Stew, Big portion, 1 in the sale' }).waitFor()
  await grid.getByText('+ 1 portion').waitFor()
  // Escape closes the list without adding.
  await opener.click({ position: { x: 12, y: 10 } })
  await menu.waitFor()
  await page.keyboard.press('Escape')
  await menu.waitFor({ state: 'detached' })
  await page.getByRole('group', { name: 'Paid with, ₦4,000' }).waitFor()
  await page.screenshot({ path: SHOTS + '4-sale.png' })
})

await check('one cash sale takes 0.55 L off the 50 L, at no "below usual"', async () => {
  await page.getByRole('group', { name: 'Paid with, ₦4,000' }).getByRole('button', { name: 'Cash', exact: true }).click()
  await waitFor(async () => Number((await api(`/api/products/${stew.id}`, { token })).json.quantityOnHand) === 49.45, 'stock at 49.45 L')
  // Each line's usual price per litre follows its unit: 7,500 for the portion (1,500 / 0.2), 7,142.86 for the big one.
  const rows = execSync(
    PSQL,
    { input: `SELECT unit_price_at_time || '|' || usual_price_at_time FROM stock_movements WHERE product_id = '${stew.id}' AND movement_type = 'OUT' ORDER BY unit_price_at_time;` },
  )
    .toString()
    .trim()
    .split('\n')
  assert(JSON.stringify(rows) === JSON.stringify(['7142.86|7142.86', '7500.00|7500.00']), `lines ${JSON.stringify(rows)}`)
})

await check('a line switched to a unit another line is in joins it: two Stew portions, one line', async () => {
  await page.getByRole('button', { name: 'Next sale' }).click()
  const grid = page.getByRole('list', { name: 'Tap to add' })
  const opener = grid.getByRole('button', { name: /^Stew: pick a unit/ })
  const menu = page.getByRole('group', { name: 'Stew units' })
  await opener.click({ position: { x: 12, y: 10 } })
  await menu.getByRole('button', { name: /^Add Stew, Portion/ }).click()
  await menu.waitFor({ state: 'detached' })
  await opener.click({ position: { x: 12, y: 10 } })
  await menu.getByRole('button', { name: /^Add Stew, Big portion/ }).click()
  await page.getByRole('group', { name: 'Paid with, ₦4,000' }).waitFor()
  await page.getByLabel('Unit for Stew · Big portion').selectOption('Portion')
  await page.getByRole('group', { name: 'Paid with, ₦3,000' }).waitFor()
  const units = page.getByLabel(/^Unit for Stew/)
  assert((await units.count()) === 1, `${await units.count()} Stew lines`)
  assert((await page.getByLabel('How many Stew · Portion').inputValue()) === '2', 'not 2 portions')
})

await check('a second phone gets the units from the feed: stew opens as a portion there too', async () => {
  const other = await browser.newContext({ viewport: { width: 390, height: 844 } })
  const login = (
    await api('/api/auth/login', {
      method: 'POST',
      body: { clientIdentifier: owner.user.clientIdentifier, username: `sellin-${unique}@example.com`, password: PASSWORD },
    })
  ).json
  await other.addInitScript(([rt]) => localStorage.setItem('sb.refreshToken', rt), [login.tokens.refreshToken])
  const phone = await other.newPage()
  await phone.goto(`${UI}/app/sell`)
  const grid = phone.getByRole('list', { name: 'Tap to add' })
  await grid.getByRole('button', { name: /^Stew: pick a unit/ }).waitFor({ timeout: 30000 })
  await grid.getByText('₦1,500 a portion').waitFor()
  await phone.screenshot({ path: SHOTS + '5-other-phone.png' })
  await other.close()
})

// ------------------------------------------------------------------------- prices per branch (step 3)
await check('prices per branch: a grid of units × branches; Lekki prices its keg on its own', async () => {
  const shopUnique = randomUUID().slice(0, 8)
  const shop = (
    await api('/api/clients/signup', {
      method: 'POST',
      body: { name: `E2E Sell in branches ${shopUnique}`, adminEmail: `sellinb-${shopUnique}@example.com`, password: PASSWORD, confirmPassword: PASSWORD },
    })
  ).json
  const t = shop.tokens.accessToken
  await api('/api/company/selling', { token: t, method: 'PUT', body: { sellsStock: true, source: 'OWNER' } })
  execSync(PSQL, { input: `UPDATE clients SET branches_enabled = true WHERE name = 'E2E Sell in branches ${shopUnique}';` })
  const lekki = (await api('/api/branches', { token: t, method: 'POST', body: { name: 'Lekki' } })).json
  assert(lekki?.id, `no Lekki: ${JSON.stringify(lekki)}`)
  const body = new FormData()
  body.append(
    'product',
    new Blob(
      [
        JSON.stringify({
          name: 'Stew',
          sku: `SIB-STEW-${shopUnique}`,
          unitOfMeasure: 'LITER',
          packagingUnit: 'KEG',
          packagingSize: 10,
          measures: [{ name: 'Portion', size: 0.2 }],
          unitPrice: 1500,
          unitPriceUnit: 'Portion',
          unitPrices: { 'KEG:10': 70000 },
          allBranches: true,
        }),
      ],
      { type: 'application/json' },
    ),
  )
  const product = (await api('/api/products', { token: t, method: 'POST', body })).json
  await api('/api/company/selling/branch-prices', { token: t, method: 'PUT', body: { on: true } })
  const own = await api(`/api/branches/${lekki.id}/prices`, { token: t, method: 'PUT', body: { uses: 'OWN' } })
  assert(own.status < 300, JSON.stringify(own))

  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } })
  await ctx.addInitScript(([rt]) => localStorage.getItem('__seeded') || (localStorage.setItem('sb.refreshToken', rt), localStorage.setItem('__seeded', '1')), [shop.tokens.refreshToken])
  const pg = await ctx.newPage()
  // Two branches: the phone asks which it is at, once.
  await pg.goto(`${UI}/app`)
  await pg.getByRole('radio', { name: 'Head Office' }).click({ timeout: 20000 })
  await pg.getByRole('button', { name: 'Continue' }).click()
  await pg.goto(`${UI}/app/products/${product.id}/edit#price`)
  const grid = pg.locator('[data-sell-in] table')
  await grid.waitFor({ timeout: 20000 })
  const lekkiKeg = grid.getByLabel(/per keg at Lekki$/)
  assert((await lekkiKeg.inputValue()) === '70000', `Lekki keg starts at ${await lekkiKeg.inputValue()}`)
  await lekkiKeg.fill('85000')
  await grid.getByLabel(/per portion at Lekki$/).fill('1800')
  await pg.screenshot({ path: SHOTS + '6-branch-grid.png', fullPage: true })
  await pg.getByRole('button', { name: 'Save changes' }).click()
  await pg.waitForURL(new RegExp(`/app/products/${product.id}$`), { timeout: 20000 })
  const branches = (await api('/api/branches', { token: t })).json.branches
  const listOf = (id) => branches.find((branch) => branch.id === id).priceListId
  const saved = (await api(`/api/products/${product.id}`, { token: t })).json
  const at = (id) => saved.branchPrices.find((price) => price.priceListId === listOf(id))
  const main = branches.find((branch) => branch.id !== lekki.id)
  assert(Number(at(lekki.id).unitPriceEntered) === 1800 && Number(at(lekki.id).unitPrices['KEG:10']) === 85000, `Lekki ${JSON.stringify(at(lekki.id))}`)
  assert(Number(at(main.id).unitPriceEntered) === 1500 && Number(at(main.id).unitPrices['KEG:10']) === 70000, `main ${JSON.stringify(at(main.id))}`)
  await ctx.close()
})

await browser.close()
const failed = results.filter(([status]) => status === 'FAIL')
console.log(`\n${results.length - failed.length}/${results.length} passed`)
process.exit(failed.length > 0 ? 1 : 0)
