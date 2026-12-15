// End-to-end checks for GADGET_SELLERS_PLAN.md: the searchable picker (Category first), "Add another like this",
// and, as later steps land, groups and sharing. Against the production preview and the real API.
import { chromium } from 'playwright'
import { API, UI, launchOptions, shotsPrefix } from '../config.mjs'
import { randomUUID } from 'node:crypto'

const SHOTS = shotsPrefix('gadget')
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
const owner = await signup('gadget')
const token = owner.tokens.accessToken

// Nine categories: past seven, so the picker has its search box.
const categories = {}
for (const name of ['Phones', 'Phone cases', 'Chargers', 'Laptops', 'Tablets', 'Watches', 'Earphones', 'Cables', 'Speakers']) {
  categories[name] = (await api('/api/company-categories', { token, method: 'POST', body: { name } })).json
}
const supplier = (await api('/api/company-vendors', { token, method: 'POST', body: { name: `Ikeja Phones ${owner.unique}`, contactPhone: '08031234567' } })).json

async function createProduct(name, extra) {
  const form = new FormData()
  form.append('product', new Blob([JSON.stringify({ name, sku: `GD-${randomUUID().slice(0, 6)}`, unitOfMeasure: 'PIECE', ...extra })], { type: 'application/json' }))
  return (await api('/api/products', { token, method: 'POST', body: form })).json
}
const phone = await createProduct('Phone 13 128GB Black', {
  categoryId: categories.Phones.id,
  unitPrice: 650000,
  lowStockThreshold: 2,
  brand: 'Acme',
  suppliers: [{ companyVendorId: supplier.id, cost: 600000 }],
})
await api(`/api/products/${phone.id}/stock/stock-in`, { token, method: 'POST', body: { quantity: 4 } })

const context = await contextFor(owner)
const page = await context.newPage()
const heading = (name) => page.getByRole('heading', { name, level: 2, exact: true })

async function nextUntil(name) {
  for (let i = 0; i < 6 && !(await heading(name).isVisible()); i++) {
    await page.getByRole('button', { name: /^Next: / }).click()
    await page.waitForTimeout(150)
  }
  await heading(name).waitFor()
}

// ------------------------------------------------------------------------------------------ 1
await check('picker: past seven it has a search that ignores capitals, spaces and dashes', async () => {
  await page.goto(`${UI}/app/products/new`)
  await heading('Basics').waitFor()
  const trigger = page.locator('#categoryId')
  assert((await trigger.innerText()).includes('No category'), `starts at ${await trigger.innerText()}`)
  await trigger.click()
  const search = page.getByRole('combobox', { name: 'Search categories' })
  await search.waitFor()
  await search.fill('PHONE-CASES')
  const options = page.getByRole('option')
  await options.filter({ hasText: 'Phone cases' }).waitFor()
  assert((await options.filter({ hasText: /^Phones$/ }).count()) === 0, 'Phones still listed for "phone-cases"')
  await page.screenshot({ path: SHOTS + '1-search.png' })
  await page.keyboard.press('Enter')
  await page.waitForFunction(() => document.querySelector('#categoryId')?.textContent?.includes('Phone cases'))
  assert((await page.getByRole('listbox').count()) === 0, 'the list stayed open')
})

// ------------------------------------------------------------------------------------------ 2
await check('picker: a "new" one with the same name is offered as "Use it?", not made twice', async () => {
  await page.locator('#categoryId').click()
  await page.getByRole('combobox', { name: 'Search categories' }).fill('charger')
  await page.getByRole('option', { name: /^Chargers$/ }).waitFor()
  await page.getByRole('option', { name: '+ New category “charger”' }).click()
  await page.getByLabel('New category').fill('CHARGERS')
  await page.getByRole('button', { name: 'Add', exact: true }).click()
  await page.getByText('is already a category. Use it?').waitFor()
  await page.screenshot({ path: SHOTS + '2-same-name.png' })
  await page.getByRole('button', { name: 'Use Chargers' }).click()
  await page.waitForFunction(() => document.querySelector('#categoryId')?.textContent?.includes('Chargers'))
  const list = (await api('/api/company-categories', { token })).json
  assert(list.filter((c) => c.name.toLowerCase() === 'chargers').length === 1, 'a second Chargers was made')
})

// ------------------------------------------------------------------------------------------ 3
await check('picker: a really new one is made in place and chosen', async () => {
  await page.locator('#categoryId').click()
  await page.getByRole('combobox', { name: 'Search categories' }).fill('Power banks')
  await page.getByRole('option', { name: '+ New category “Power banks”' }).click()
  assert((await page.getByLabel('New category').inputValue()) === 'Power banks', 'the typed name was not carried over')
  await page.keyboard.press('Enter')
  await page.waitForFunction(() => document.querySelector('#categoryId')?.textContent?.includes('Power banks'))
})

// ------------------------------------------------------------------------------------------ 4
await check('add another like this: from the product\'s ⋯, everything copied but its SKU and stock', async () => {
  await page.goto(`${UI}/app/products/${phone.id}`)
  await page.getByRole('heading', { name: phone.name, level: 1 }).waitFor()
  await page.getByRole('button', { name: /^More actions for / }).click()
  await page.getByRole('menuitem', { name: 'Add another like this' }).click()
  await page.waitForURL(new RegExp(`/app/products/new\\?like=${phone.id}`))
  await page.getByRole('heading', { name: 'Add another like this', level: 1 }).waitFor()
  await page.getByText('Copied from').waitFor()
  const name = page.getByLabel('Name', { exact: true })
  assert((await name.inputValue()) === phone.name, `name ${await name.inputValue()}`)
  assert((await page.locator('#categoryId').innerText()).includes('Phones'), 'category not copied')
  await page.screenshot({ path: SHOTS + '4-copy.png', fullPage: true })
  await name.fill('Phone 13 256GB Blue')
  const sku = page.getByLabel('SKU', { exact: true })
  if (await sku.isVisible()) await sku.fill(`GD-COPY-${owner.unique}`)
  await nextUntil('Review')
  // Its supplier came across, with its last price.
  await page.locator('[data-review-line="suppliers"]').getByText(supplier.name).waitFor()
  await page.screenshot({ path: SHOTS + '4b-copy-review.png', fullPage: true })
  await page.getByRole('button', { name: 'Create product' }).click()
  await page.waitForURL(/\/app\/products\/[0-9a-f-]{36}$/)
  const id = page.url().split('/').pop()
  assert(id !== phone.id, 'landed on the original')
  const copy = (await api(`/api/products/${id}`, { token })).json
  assert(copy.name === 'Phone 13 256GB Blue', `name ${copy.name}`)
  assert(copy.categoryId === categories.Phones.id, `category ${copy.categoryId}`)
  // A company that doesn't sell keeps no selling price, so the copy matches the original either way.
  assert(copy.unitPrice === phone.unitPrice, `price ${copy.unitPrice}, original ${phone.unitPrice}`)
  assert(Number(copy.lowStockThreshold) === 2, `low stock ${copy.lowStockThreshold}`)
  assert(copy.brand === phone.brand, `brand ${copy.brand}`)
  assert(Number(copy.quantityOnHand ?? 0) === 0, `stock ${copy.quantityOnHand}`)
  assert(copy.sku !== phone.sku, 'same SKU')
  const vendors = (await api(`/api/products/${id}/vendors`, { token })).json
  assert(vendors.length === 1 && vendors[0].companyVendorId === supplier.id, `${vendors.length} suppliers`)
})

// ------------------------------------------------------------------------------------------ 5
await check('groups: off for a new company, so the form has no Group; Settings turns it on', async () => {
  const before = (await api('/api/product-groups/settings', { token })).json
  assert(before.on === false, 'Groups started on')
  await page.goto(`${UI}/app/products/new`)
  await heading('Basics').waitFor()
  assert((await page.locator('#groupId').count()) === 0, 'Group shown while Groups is off')
  await page.goto(`${UI}/app/settings`)
  const line = page.locator('#groups')
  await line.scrollIntoViewIfNeeded()
  await page.getByRole('switch', { name: /Groups/ }).click()
  await page.getByText('Groups on: products now have a Group to choose.').waitFor()
  assert((await api('/api/product-groups/settings', { token })).json.on === true, 'not on in the API')
  await page.screenshot({ path: SHOTS + '5-settings-groups.png' })
})

// ------------------------------------------------------------------------------------------ 6
await check('groups: picked on the product, never made twice ("IPhone-13" is "iPhone 13")', async () => {
  await page.goto(`${UI}/app/products/${phone.id}/edit`)
  await page.locator('#groupId').click()
  await page.getByRole('option', { name: /^\+ New group/ }).click()
  await page.getByLabel('New group').fill('iPhone 13')
  await page.keyboard.press('Enter')
  await page.waitForFunction(() => document.querySelector('#groupId')?.textContent?.includes('iPhone 13'))
  await page.getByRole('button', { name: /^Save/ }).first().click()
  await page.waitForURL(new RegExp(`/app/products/${phone.id}$`))
  const saved = (await api(`/api/products/${phone.id}`, { token })).json
  assert(saved.groupName === 'iPhone 13', `group ${saved.groupName}`)
  // A second spelling is offered as the one already there.
  await page.goto(`${UI}/app/products/new`)
  await page.locator('#groupId').click()
  await page.getByRole('option', { name: /^\+ New group/ }).click()
  await page.getByLabel('New group').fill('IPhone-13')
  await page.getByRole('button', { name: 'Add', exact: true }).click()
  await page.getByText('is already a group. Use it?').waitFor()
  await page.getByRole('button', { name: 'Use iPhone 13' }).click()
  const groups = (await api('/api/product-groups', { token })).json
  assert(groups.length === 1, `${groups.length} groups`)
})

// ------------------------------------------------------------------------------------------ 7
await check('groups page: rename, move to another group in a sheet (the old one goes), remove keeps the products', async () => {
  const apple = (await api('/api/product-groups', { token, method: 'POST', body: { name: 'Apple phones' } })).json
  await page.goto(`${UI}/app/products/groups`)
  const row = (name) => page.locator(`[data-group-row="${name}"]`)
  await row('iPhone 13').waitFor()
  await row('iPhone 13').getByRole('button', { name: 'More for iPhone 13' }).click()
  await page.getByRole('menuitem', { name: 'Rename' }).click()
  await page.getByLabel('New name for iPhone 13').fill('iPhone 13 series')
  await page.getByRole('button', { name: 'Save' }).click()
  await row('iPhone 13 series').waitFor()
  await row('iPhone 13 series').getByRole('button', { name: 'More for iPhone 13 series' }).click()
  await page.getByRole('menuitem', { name: 'Move to another group' }).click()
  const sheet = page.getByRole('dialog', { name: 'Move iPhone 13 series’s products' })
  await sheet.waitFor()
  await sheet.locator('#move-to-group').click()
  await sheet.getByRole('option', { name: /^Apple phones/ }).click()
  await page.screenshot({ path: SHOTS + '7-move-sheet.png' })
  await sheet.getByRole('button', { name: 'Move to Apple phones' }).click()
  await row('iPhone 13 series').waitFor({ state: 'detached' })
  assert((await api(`/api/products/${phone.id}`, { token })).json.groupId === apple.id, 'not moved')
  await row('Apple phones').getByRole('button', { name: 'More for Apple phones' }).click()
  await page.getByRole('menuitem', { name: 'Remove group' }).click()
  await page.getByRole('dialog', { name: 'Remove Apple phones?' }).getByRole('button', { name: 'Remove group' }).click()
  await page.getByText('No groups yet.').waitFor()
  const after = (await api(`/api/products/${phone.id}`, { token })).json
  assert(after.id === phone.id && after.groupId == null, 'product gone or still grouped')
})

await browser.close()
const failed = results.filter((r) => r[0] === 'FAIL')
console.log(`\n${results.length - failed.length}/${results.length} passed`)
process.exit(failed.length ? 1 : 0)
