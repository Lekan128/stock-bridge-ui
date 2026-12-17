// Record a sale with nothing to tap says why, and "Only show products with a price" (owner, 2026-12-17). Against the
// production preview and the real API.
import { chromium } from 'playwright'
import { API, UI, launchOptions, shotsPrefix } from '../config.mjs'
import { randomUUID } from 'node:crypto'

const SHOTS = shotsPrefix('till-empty')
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

browser = await chromium.launch(launchOptions)
const owner = await signup('tillempty')
const token = owner.tokens.accessToken
await api('/api/company/selling', { token, method: 'PUT', body: { sellsStock: true, source: 'OWNER' } })
const categories = {}
for (const name of ['Iphone', 'Macbook']) categories[name] = (await api('/api/company-categories', { token, method: 'POST', body: { name } })).json

async function createProduct(name, category, quantity) {
  const form = new FormData()
  form.append('product', new Blob([JSON.stringify({ name, sku: `TE-${randomUUID().slice(0, 6)}`, unitOfMeasure: 'PIECE', categoryId: categories[category].id })], { type: 'application/json' }))
  const product = (await api('/api/products', { token, method: 'POST', body: form })).json
  if (quantity) await api(`/api/products/${product.id}/stock/stock-in`, { token, method: 'POST', body: { quantity } })
  return product
}
const black = await createProduct('Iphone 13 black', 'Iphone', 12)
await createProduct('Iphone 13 blue', 'Iphone', 40)
await createProduct('Macbook pro M1', 'Macbook', 3)
await createProduct('Macbook air M1', 'Macbook', 0)

// The store room keeps the stock and isn't sold from; the shop floor is, and has nothing yet.
const branch = (await api('/api/branches', { token })).json.branches[0]
const added = await api(`/api/branches/${branch.id}/areas`, { token, method: 'POST', body: { areas: [{ name: 'Shop floor', keepsStock: true }] } })
assert(added.status < 300, JSON.stringify(added))
const areas = async () => (await api('/api/branches', { token })).json.branches[0].areas
const store = (await areas()).find((area) => area.name !== 'Shop floor')
await api(`/api/areas/${store.id}`, { token, method: 'PATCH', body: { name: 'Store', sells: false } })

const login = async () =>
  (await api('/api/auth/login', { method: 'POST', body: { clientIdentifier: owner.user.clientIdentifier, username: `tillempty-${owner.unique}@example.com`, password: PASSWORD } })).json
let context = await contextFor(owner)
let page = await context.newPage()
page.on('pageerror', (error) => console.log('   page error:', error.message))
let why, grid, chips
const look = () => {
  why = page.locator('[data-nothing-to-sell]')
  grid = page.getByRole('list', { name: 'Tap to add' })
  chips = page.getByRole('group', { name: 'Show' })
}
look()
const pickArea = (name, on = page) => on.getByRole('radio', { name }).click({ timeout: 20000 })
const till = async () => {
  await page.goto(`${UI}/app/sell`)
  await chips.waitFor({ timeout: 20000 })
}

await check('an empty till says why: another area has the stock, and there are no prices', async () => {
  await till()
  await why.waitFor({ timeout: 20000 })
  await why.getByText("4 products aren't in Shop floor yet. There is stock in Store.").waitFor({ timeout: 20000 })
  await why.getByText('4 products have no selling price.').waitFor()
  await page.screenshot({ path: SHOTS + '1-why.png' })
})

await check('Top sellers follows the same rules: nothing unpriced, nothing from another area', async () => {
  await chips.getByRole('button', { name: 'Top sellers' }).click()
  await page.getByText("What you sell most shows here once you've made some sales.").waitFor()
  assert((await grid.count()) === 0, 'Top sellers has products')
  await chips.getByRole('button', { name: 'All', exact: true }).click()
})

await check('Move stock opens over the till', async () => {
  await why.getByRole('button', { name: 'Move stock' }).click()
  await page.getByRole('dialog', { name: /Move stock/ }).waitFor()
  await page.screenshot({ path: SHOTS + '2-move.png' })
  await page.keyboard.press('Escape')
  await page.getByRole('dialog', { name: /Move stock/ }).waitFor({ state: 'detached' })
})

await check('once the Store is sold from, the only reason left is the price', async () => {
  await api(`/api/areas/${store.id}`, { token, method: 'PATCH', body: { sells: true } })
  // The branch list is kept for a minute on the phone, so this is someone opening the app afresh.
  await context.close()
  context = await contextFor(await login())
  page = await context.newPage()
  look()
  await till()
  await pickArea('Store')
  await why.getByText('have no selling price.').waitFor({ timeout: 20000 })
  console.log('   ', (await why.innerText()).replace(/\n/g, ' | '))
  await page.screenshot({ path: SHOTS + '3-price-only.png' })
})

await check('the setting is on to start, reached from there; off, every product of the area shows with its categories', async () => {
  await why.getByRole('link', { name: 'Show products without a price' }).click()
  const toggle = page.getByRole('switch', { name: 'Only show products with a price' })
  await toggle.waitFor({ timeout: 20000 })
  assert((await toggle.getAttribute('aria-checked')) === 'true', 'not on to start')
  // The line the link meant is lit, only that one, and it goes back to plain by itself.
  const lit = () =>
    page.locator('[data-setting]').evaluateAll((lines) =>
      lines.filter((line) => getComputedStyle(line).backgroundColor !== 'rgba(0, 0, 0, 0)').map((line) => line.id),
    )
  await page.waitForTimeout(1200)
  assert(JSON.stringify(await lit()) === '["only-priced"]', `lit: ${JSON.stringify(await lit())}`)
  await page.screenshot({ path: SHOTS + '4-setting.png' })
  await page.waitForTimeout(3500)
  assert((await lit()).length === 0, 'still lit after a few seconds')
  await toggle.click()
  await page.getByText('Record a sale shows products without a price too.').waitFor()
  await till()
  await pickArea('Store')
  await grid.getByRole('button', { name: 'Add Iphone 13 black' }).waitFor({ timeout: 20000 })
  assert((await grid.getByRole('button').count()) === 3, `${await grid.getByRole('button').count()} products in the Store, not 3`)
  await chips.getByRole('button', { name: 'Macbook' }).waitFor()
  await chips.getByRole('button', { name: 'Iphone' }).waitFor()
  await page.screenshot({ path: SHOTS + '5-all-shown.png' })
  await chips.getByRole('button', { name: 'Top sellers' }).click()
  await grid.getByRole('button', { name: 'Add Iphone 13 black' }).waitFor()
  assert((await grid.getByRole('button').count()) === 3, 'Top sellers has another area\'s product')
})

await check('the area chosen in the top bar is the one Record a sale opens on; another is one tap', async () => {
  for (const name of ['Shop floor', 'Store']) {
    await page.goto(`${UI}/app`)
    await page.getByRole('button', { name: /area/i }).first().click()
    await page.getByRole('menuitemradio', { name }).or(page.getByRole('option', { name })).or(page.getByRole('menuitem', { name })).or(page.getByRole('button', { name, exact: true })).first().click()
    await page.getByRole('link', { name: 'Record a sale' }).first().click()
    const chosen = page.getByRole('radio', { name })
    await chosen.waitFor({ timeout: 20000 })
    assert((await chosen.getAttribute('aria-checked')) === 'true', `opened on another area than ${name}`)
  }
  await pickArea('Shop floor')
  await why.getByText("aren't in Shop floor yet").waitFor()
  await pickArea('Store')
  await grid.getByRole('button', { name: 'Add Iphone 13 black' }).waitFor()
})

await check('a product with no price sells at the price typed', async () => {
  await grid.getByRole('button', { name: 'Add Iphone 13 black' }).click()
  await page.getByRole('button', { name: 'Add Iphone 13 black, 1 in the sale' }).waitFor()
  await page.screenshot({ path: SHOTS + '6-in-the-sale.png' })
})

await check('on again with one priced: it shows alone, and the rest are said under it', async () => {
  await api('/api/company/selling/only-priced', { token, method: 'PUT', body: { on: true } })
  const form = new FormData()
  form.append('product', new Blob([JSON.stringify({ unitPrice: 650000 })], { type: 'application/json' }))
  const put = await api(`/api/products/${black.id}`, { token, method: 'PUT', body: form })
  assert(put.status < 300, JSON.stringify(put))
  const again = await contextFor(await login(), { width: 390, height: 844 })
  const phone = await again.newPage()
  await phone.goto(`${UI}/app/sell`)
  await pickArea('Store', phone)
  await phone.getByText("2 products with no selling price aren't shown.").waitFor({ timeout: 20000 })
  await phone.screenshot({ path: SHOTS + '7-phone.png' })
})

await browser.close()
const failed = results.filter(([state]) => state === 'FAIL')
console.log(`\n${results.length - failed.length}/${results.length} passed`)
process.exit(failed.length ? 1 : 0)
