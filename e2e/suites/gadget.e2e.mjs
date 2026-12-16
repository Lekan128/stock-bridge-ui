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

// ------------------------------------------------------------------------------------------ 8
// Share products (§9): a selling company, its main branch's catalogue link.
await api('/api/company/selling', { token, method: 'PUT', body: { sellsStock: true } })
// It was added before the company recorded sales, so it has no selling price yet.
await api('/api/prices', { token, method: 'PUT', body: { cells: [{ productId: phone.id, price: 650000 }] } })
const hidden = await createProduct('Spare screen', { unitPrice: 40000 })
await api(`/api/products/${hidden.id}/stock/stock-in`, { token, method: 'POST', body: { quantity: 3 } })
let linkName = ''

await check('share: off for a new company; Settings turns it on; the link name refuses the Business ID, then takes a new one', async () => {
  assert((await api('/api/share/settings', { token })).json.on === false, 'sharing started on')
  await page.goto(`${UI}/app/settings`)
  await page.locator('#share-products').scrollIntoViewIfNeeded()
  await page.getByRole('switch', { name: /Share products/ }).click()
  await page.getByText('Share products on:').waitFor()
  await page.getByRole('button', { name: /catalogue link$/ }).first().click()
  const sheet = page.getByRole('dialog', { name: /catalogue link/ })
  await sheet.waitFor()
  const businessId = (await api('/api/me', { token })).json.clientIdentifier
  await sheet.getByLabel('Link name').fill(businessId.replace(/-/g, ''))
  await sheet.getByRole('button', { name: 'Save name' }).click()
  await sheet.getByText('Not available').waitFor()
  linkName = `shop-${owner.unique}`
  await sheet.getByLabel('Link name').fill(linkName)
  await sheet.getByRole('button', { name: 'Save name' }).click()
  await page.getByText('Link name changed.').waitFor()
  await sheet.getByLabel('WhatsApp number customers message').fill('0803 123 4567')
  await sheet.getByRole('button', { name: 'Save number' }).click()
  await page.getByText('WhatsApp number saved.').waitFor()
  await page.screenshot({ path: SHOTS + '8-link-sheet.png' })
  const link = (await api('/api/share/settings', { token })).json.links[0]
  assert(link.name === linkName, `name ${link.name}`)
})

// ------------------------------------------------------------------------------------------ 9
await check('share: "Show on shared catalogue" off on a product keeps it off the link', async () => {
  await page.goto(`${UI}/app/products/${hidden.id}/edit`)
  const toggle = page.getByRole('switch', { name: 'Show on shared catalogue' })
  await toggle.waitFor()
  assert((await toggle.getAttribute('aria-checked')) === 'true', 'not on to start')
  await toggle.click()
  await page.getByRole('button', { name: /^Save/ }).first().click()
  await page.waitForURL(new RegExp(`/app/products/${hidden.id}$`))
  assert((await api(`/api/products/${hidden.id}`, { token })).json.onCatalogue === false, 'still on')
})

// ------------------------------------------------------------------------------------------ 10
await check('share: Inventory ⋯ › Shared links shares the catalogue; Search finds it', async () => {
  await page.goto(`${UI}/app/products`)
  await page.getByRole('button', { name: 'More inventory actions' }).first().click()
  await page.getByRole('menuitem', { name: 'Shared links' }).click()
  const sheet = page.getByRole('dialog', { name: 'Shared links' })
  await sheet.getByText(`/s/${linkName}`).waitFor()
  await page.screenshot({ path: SHOTS + '10-shared-links.png' })
  await sheet.getByRole('button', { name: 'Close' }).click()
  await page.goto(`${UI}/app/search?q=shared%20links`)
  await page.locator('[data-search-hit="Shared links"]').click()
  await page.getByRole('dialog', { name: 'Shared links' }).waitFor()
})

// ------------------------------------------------------------------------------------------ 11
await check('share: a customer (no account, on a phone) sees prices and In stock, ticks, and asks in one WhatsApp message', async () => {
  const customer = await browser.newContext({ viewport: { width: 390, height: 844 } })
  const shop = await customer.newPage()
  await shop.goto(`${UI}/s/${linkName}`)
  const card = shop.getByRole('article', { name: 'Phone 13 128GB Black' })
  await card.waitFor()
  await card.getByText('In stock').waitFor()
  await card.getByText('₦650,000').waitFor()
  assert((await shop.getByRole('article', { name: 'Spare screen' }).count()) === 0, 'hidden product shown')
  await card.getByRole('checkbox').check()
  const ask = shop.getByRole('link', { name: 'Ask about 1 on WhatsApp' })
  const href = decodeURIComponent((await ask.getAttribute('href')) ?? '')
  assert(href.startsWith('https://wa.me/2348031234567?text='), href)
  assert(href.includes('Phone 13 128GB Black (₦650,000)') && href.includes(`/s/${linkName}`), href)
  await shop.screenshot({ path: SHOTS + '11-customer.png' })
  // A name that isn't a link.
  await shop.goto(`${UI}/s/nobody-${owner.unique}`)
  await shop.getByText("This link isn't working").waitFor()
  await customer.close()
})

// ------------------------------------------------------------------------------------------ 12
await check('share: a group shows on one card, each option by what differs ("128GB Black", "256GB Blue")', async () => {
  const group = (await api('/api/product-groups', { token, method: 'POST', body: { name: 'Phone 13' } })).json
  const form = new FormData()
  form.append('product', new Blob([JSON.stringify({ groupId: group.id })], { type: 'application/json' }))
  await api(`/api/products/${phone.id}`, { token, method: 'PUT', body: form })
  const blue = await createProduct('Phone 13 256GB Blue', { unitPrice: 720000, groupId: group.id })
  await api(`/api/products/${blue.id}/stock/stock-in`, { token, method: 'POST', body: { quantity: 1 } })
  const customer = await browser.newContext({ viewport: { width: 390, height: 844 } })
  const shop = await customer.newPage()
  await shop.goto(`${UI}/s/${linkName}`)
  const card = shop.getByRole('article', { name: 'Phone 13' })
  await card.getByText('128GB Black', { exact: true }).waitFor()
  await card.getByText('256GB Blue', { exact: true }).waitFor()
  await card.getByText('₦720,000').waitFor()
  await shop.screenshot({ path: SHOTS + '12-group-card.png' })
  await customer.close()
})

// ------------------------------------------------------------------------------------------ 13
await check('picked: tick, Share, a price for this link only; the customer sees "Picked for you"; edit shows "Updated"; Search finds it by name; End ends it', async () => {
  await page.goto(`${UI}/app/products`)
  await page.getByRole('checkbox', { name: 'Select Phone 13 128GB Black' }).check()
  await page.getByRole('button', { name: 'Share', exact: true }).click()
  const sheet = page.getByRole('dialog', { name: 'Share 1 product' })
  await sheet.getByLabel('Who is it for? (optional)').fill('Tunde')
  const priceBox = sheet.getByLabel('Price of Phone 13 128GB Black on this link')
  assert((await priceBox.inputValue()) === '650,000', `starts at ${await priceBox.inputValue()}`)
  await priceBox.fill('630000')
  await sheet.getByLabel('Who is it for? (optional)').click()
  assert((await priceBox.inputValue()) === '630,000', `tidied to ${await priceBox.inputValue()}`)
  await sheet.getByRole('button', { name: 'Make the link' }).click()
  const ready = page.getByRole('dialog', { name: 'Your link is ready' })
  const address = (await ready.locator('[data-picked-address]').textContent()) ?? ''
  assert(address.includes(`/s/${linkName}/`), address)
  await page.screenshot({ path: SHOTS + '13-picked-ready.png' })
  assert((await api(`/api/products/${phone.id}`, { token })).json.unitPrice === 650000, 'the selling price changed')
  await ready.getByRole('button', { name: 'Done' }).click()

  const customer = await browser.newContext({ viewport: { width: 390, height: 844 } })
  const shop = await customer.newPage()
  const url = `${UI}${address.slice(address.indexOf('/s/'))}`
  await shop.goto(url)
  await shop.locator('[data-picked-banner]').getByText('Picked for you').waitFor()
  await shop.getByText('₦630,000').waitFor()

  // Edit in place: add the spare screen (kept off the catalogue, but picked on purpose).
  await page.getByRole('button', { name: 'More inventory actions' }).first().click()
  await page.getByRole('menuitem', { name: 'Shared links' }).click()
  await page.locator('[data-shared-link="Tunde"]').click()
  const editor = page.getByRole('dialog', { name: 'Tunde' })
  await editor.getByRole('button', { name: 'Add products' }).click()
  await editor.getByLabel('Search products to add').fill('Spare')
  await editor.getByRole('button', { name: 'Spare screen' }).click()
  // An added product comes with today's price, like the ones picked at the start.
  const addedPrice = editor.getByLabel('Price of Spare screen on this link')
  await addedPrice.waitFor()
  for (let i = 0; i < 20 && (await addedPrice.inputValue()) === ''; i++) await page.waitForTimeout(100)
  assert((await addedPrice.inputValue()) === '40,000', `added at ${await addedPrice.inputValue()}`)
  await editor.getByRole('button', { name: 'Save' }).click()
  await page.getByText('Saved. The customer sees the change').waitFor()
  await page.screenshot({ path: SHOTS + '13-picked-edit.png' })
  await shop.reload()
  await shop.getByRole('article', { name: 'Spare screen' }).waitFor()
  await shop.locator('[data-picked-banner]').getByText(/Updated/).waitFor()
  await shop.screenshot({ path: SHOTS + '13-picked-customer.png' })

  await page.goto(`${UI}/app/search?q=tunde`)
  await page.locator('[data-search-hit="Tunde"]').click()
  const found = page.getByRole('dialog', { name: 'Tunde' })
  await found.getByRole('button', { name: 'End this link now' }).click()
  await page.getByText('Link ended.').waitFor()
  await shop.reload()
  await shop.getByText('This link has ended').waitFor()
  await shop.getByRole('link', { name: 'See the full catalogue' }).waitFor()
  await customer.close()
})

// ------------------------------------------------------------------------------------------ 14
await check('the top box ticks every product in the long list, not only the rows drawn; with any ticked it clears them all', async () => {
  // A list long enough that only part of it is drawn at a time (the owner's report: it ticked 13).
  const many = await signup('ticks')
  for (let i = 0; i < 70; i++) {
    const form = new FormData()
    form.append('product', new Blob([JSON.stringify({ name: `Item ${String(i).padStart(2, '0')}`, sku: `T-${i}`, unitOfMeasure: 'PIECE' })], { type: 'application/json' }))
    await api('/api/products', { token: many.tokens.accessToken, method: 'POST', body: form })
  }
  const ctx = await contextFor(many)
  const list = await ctx.newPage()
  await list.goto(`${UI}/app/products`)
  await list.getByText('Item 00').first().waitFor()
  const rows = await list.locator('table tbody tr').count()
  const selectedText = list.getByText(/\d+ products? selected/)

  await list.getByRole('checkbox', { name: 'Select all 70 products in this list' }).click()
  await list.getByText('70 products selected').waitFor()
  // Scroll to the end: the last product is ticked too.
  await list.mouse.wheel(0, 20000)
  await list.getByRole('checkbox', { name: 'Select Item 69' }).waitFor()
  assert(await list.getByRole('checkbox', { name: 'Select Item 69' }).isChecked(), 'Item 69 is not ticked')

  // Untick one, then the top box clears every tick, wherever they are.
  await list.getByRole('checkbox', { name: 'Select Item 69' }).uncheck()
  await list.getByText('69 products selected').waitFor()
  await list.mouse.wheel(0, -20000)
  await list.getByRole('checkbox', { name: 'Clear all 69 ticked' }).click()
  await selectedText.waitFor({ state: 'detached' })
  await list.mouse.wheel(0, 20000)
  await list.getByRole('checkbox', { name: 'Select Item 68' }).waitFor()
  assert(!(await list.getByRole('checkbox', { name: 'Select Item 68' }).isChecked()), 'Item 68 still ticked after clearing')
  console.log(`    (${rows} of 70 rows were drawn at first)`)
  await ctx.close()

  // ---- A phone (§9.9): the one-time tip, ⋯ › Select products, Select all, Clear all.
  const phoneCtx = await contextFor(many, { width: 390, height: 844 })
  const phoneList = await phoneCtx.newPage()
  await phoneList.goto(`${UI}/app/products`)
  const tip = phoneList.getByRole('note').filter({ hasText: 'press and hold a product' })
  await tip.waitFor()
  await phoneList.screenshot({ path: SHOTS + '14-phone-tip.png' })
  const bar = phoneList.getByRole('region', { name: 'Inventory actions' })
  await bar.getByRole('button', { name: 'More inventory actions' }).click()
  await phoneList.getByRole('menuitem', { name: 'Select products' }).click()
  await tip.waitFor({ state: 'detached' })
  const selected = phoneList.getByRole('region', { name: 'Selected products' })
  await selected.getByText('Tap products to tick them').waitFor()
  assert(!(await phoneList.getByRole('button', { name: /^Stock in Item/ }).first().isVisible().catch(() => false)), 'quick + shows while selecting')
  await phoneList.screenshot({ path: SHOTS + '14-phone-selecting.png' })
  await phoneList.getByLabel('Select all 70').click()
  await selected.getByText('70 selected').waitFor()
  await phoneList.getByText('All 70 ticked · Clear all').waitFor()
  const stockIn = selected.getByRole('button', { name: 'Stock in' })
  assert(await stockIn.isEnabled(), 'Stock in is off with 70 ticked')
  await phoneList.screenshot({ path: SHOTS + '14-phone-all.png' })
  await phoneList.getByLabel('All 70 ticked · Clear all').click()
  // Cleared, and still selecting: it was chosen from ⋯.
  await selected.getByText('Tap products to tick them').waitFor()
  await selected.getByRole('button', { name: 'Clear' }).click()
  await bar.waitFor()
  // The tip doesn't come back.
  await phoneList.reload()
  await bar.waitFor()
  assert(!(await tip.isVisible()), 'the tip came back')
  await phoneCtx.close()
})

// ------------------------------------------------------------------------------------------ 15
await check('start from another product: small, fills the form, Start blank empties it, gone after Next', async () => {
  await page.goto(`${UI}/app/products/new`)
  const start = page.getByRole('button', { name: 'Start from another product' })
  await start.click()
  const picker = page.getByRole('dialog', { name: 'Start from another product' })
  await picker.getByText('Starts empty:').waitFor()
  await picker.getByRole('list', { name: 'Products to start from' }).waitFor()
  await page.waitForTimeout(400)
  await page.screenshot({ path: SHOTS + '15-start-sheet.png' })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.waitForTimeout(400)
  await page.screenshot({ path: SHOTS + '15-start-sheet-phone.png' })
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.getByLabel('Search the product to start from').fill('Spare')
  await page.getByRole('list', { name: 'Products to start from' }).getByRole('button', { name: /Spare screen/ }).click()
  await page.getByText('Copied from').waitFor()
  await page.waitForFunction(() => [...document.querySelectorAll('input')].some((i) => i.value === 'Spare screen'))
  await page.screenshot({ path: SHOTS + '15-start-from.png' })
  // Spare screen is kept off the shared catalogue (check 9): its copy starts off too.
  const onCat = page.getByRole('switch', { name: 'Show on shared catalogue' })
  assert((await onCat.getAttribute('aria-checked')) === 'false', 'the copy is on the catalogue though its source is not')
  await page.getByRole('button', { name: 'Start blank' }).click()
  await start.waitFor()
  assert(!(await page.getByText('Copied from').isVisible()), 'still copied after Start blank')
  // Pick again, then Next: the link is gone for good.
  await start.click()
  await page.getByLabel('Search the product to start from').fill('Spare')
  await page.getByRole('list', { name: 'Products to start from' }).getByRole('button', { name: /Spare screen/ }).click()
  await page.getByText('Copied from').waitFor()
  const sku = page.getByLabel('SKU', { exact: false }).first()
  if (await sku.isVisible()) await sku.fill(`GD-START-${owner.unique}`)
  await page.getByRole('button', { name: /^Next: / }).click()
  await page.waitForTimeout(300)
  assert(!(await start.isVisible()), 'Start from another product still shows after Next')
  assert(!(await page.getByRole('button', { name: 'Start blank' }).isVisible()), 'Start blank still shows after Next')
})

// ------------------------------------------------------------------------------------------ 16
await check('put in a group: ticked products, the ones in another group are named first; with Groups off none of it shows', async () => {
  const spares = (await api('/api/product-groups', { token, method: 'POST', body: { name: 'Spares' } })).json
  await page.goto(`${UI}/app/products`)
  await page.getByRole('button', { name: 'Clear', exact: true }).click().catch(() => {})
  await page.getByRole('checkbox', { name: 'Select Spare screen' }).check()
  await page.getByRole('checkbox', { name: 'Select Phone 13 128GB Black' }).check()
  await page.getByRole('button', { name: 'Put in a group' }).click()
  const sheet = page.getByRole('dialog', { name: 'Put 2 products in a group' })
  await sheet.locator('#groupId').click()
  await page.getByRole('option', { name: /^Spares/ }).click()
  await sheet.locator('[data-moving]').getByText('Phone 13 128GB Black').waitFor()
  await sheet.locator('[data-moving]').getByText('It’ll move to Spares').waitFor()
  await page.screenshot({ path: SHOTS + '16-put-in-group.png' })
  await sheet.getByRole('button', { name: 'Put in Spares' }).click()
  await page.getByText('2 products put in Spares.').waitFor()
  assert((await api(`/api/products/${hidden.id}`, { token })).json.groupId === spares.id, 'Spare screen not in Spares')
  assert((await api(`/api/products/${phone.id}`, { token })).json.groupId === spares.id, 'the phone did not move')

  // The product form says where it leaves.
  await page.goto(`${UI}/app/products/${phone.id}/edit`)
  await page.locator('#groupId').click()
  await page.getByRole('option', { name: /^Phone 13/ }).click()
  await page.getByText('Moves it out of').waitFor()

  // Groups off: no Put in a group, no Group field, no tools on the Groups page, no Groups page in Search.
  await api('/api/product-groups/settings', { token, method: 'PUT', body: { on: false } })
  await page.goto(`${UI}/app/products`)
  await page.getByRole('checkbox', { name: 'Select Spare screen' }).check()
  await page.getByText('1 product selected').waitFor()
  assert(!(await page.getByRole('button', { name: 'Put in a group' }).isVisible()), 'Put in a group shows while Groups is off')
  await page.getByRole('button', { name: 'Clear', exact: true }).first().click()
  await page.goto(`${UI}/app/products/${phone.id}/edit`)
  await page.getByLabel('Name', { exact: false }).first().waitFor()
  assert((await page.locator('#groupId').count()) === 0, 'Group field shows while off')
  await page.goto(`${UI}/app/products/groups`)
  await page.getByText('Groups is off').waitFor()
  assert((await page.getByLabel('Add a group').count()) === 0, 'Add a group shows while off')
  assert(!(await page.getByText('Spares').isVisible()), 'groups listed while off')
  await page.goto(`${UI}/app/search?q=variants`)
  await page.waitForTimeout(800)
  assert((await page.locator('a[href="/app/products/groups"]').count()) === 0, 'Search offers the Groups page while off')
  // Back on: the products are together again.
  await api('/api/product-groups/settings', { token, method: 'PUT', body: { on: true } })
  assert((await api(`/api/products/${hidden.id}`, { token })).json.groupId === spares.id, 'lost its group while off')

  // Tapping a group on Settings › Groups shows what's in it; each opens its product.
  await page.goto(`${UI}/app/products/groups`)
  await page.locator('[data-group-row="Spares"]').getByRole('button', { name: /^Spares/ }).click()
  const members = page.getByRole('list', { name: 'Products in Spares' })
  await members.getByText('Spare screen').waitFor()
  await members.getByText('Phone 13 128GB Black').waitFor()
  await page.screenshot({ path: SHOTS + '16-group-products.png' })
  await members.getByRole('link', { name: /Spare screen/ }).click()
  await page.waitForURL(new RegExp(`/app/products/${hidden.id}$`))
})

// ------------------------------------------------------------------------------------------ 17
await check('switched off, still found where it is used: Share products · Off in ⋯ turns on in place; Groups hint when copying', async () => {
  // Share products off: the line stays in ⋯, marked Off; Turn on switches it on and goes straight to Shared links.
  await api('/api/share/settings', { token, method: 'PUT', body: { on: false } })
  await page.goto(`${UI}/app/products`)
  // The saved copy of the switch is checked again on load.
  await page.waitForResponse((response) => response.url().includes('/api/share/settings'))
  await page.waitForTimeout(300)
  await page.getByRole('button', { name: 'More inventory actions' }).first().click()
  const offLine = page.getByRole('menuitem', { name: /^Share products/ })
  await offLine.getByText('Off', { exact: true }).waitFor()
  assert((await page.getByRole('menuitem', { name: 'Shared links' }).count()) === 0, 'Shared links shows while off')
  await page.screenshot({ path: SHOTS + '17-share-off-menu.png' })
  await offLine.click()
  const turnOn = page.getByRole('dialog', { name: 'Share products' })
  await turnOn.getByText('Turning it on changes nothing until you share a link.').waitFor()
  await page.screenshot({ path: SHOTS + '17-share-turn-on.png' })
  await turnOn.getByRole('button', { name: 'Turn on' }).click()
  await page.getByRole('dialog', { name: 'Shared links' }).waitFor()
  assert((await api('/api/share/settings', { token })).json.on === true, 'Share products still off')
  await page.getByRole('dialog', { name: 'Shared links' }).getByRole('button', { name: 'Close' }).click()

  // Groups off: copying a product offers it, where it makes sense; Turn on brings the Group field.
  await api('/api/product-groups/settings', { token, method: 'PUT', body: { on: false } })
  await page.goto(`${UI}/app/products/new?like=${phone.id}`)
  const hint = page.locator('[data-groups-hint]')
  await hint.waitFor()
  await page.screenshot({ path: SHOTS + '17-groups-hint.png' })
  assert((await page.locator('#groupId').count()) === 0, 'Group field shows while off')
  await hint.getByRole('button', { name: 'Turn on' }).click()
  await page.locator('#groupId').waitFor()
  assert((await hint.count()) === 0, 'hint still shown once on')
  assert((await api('/api/product-groups/settings', { token })).json.on === true, 'Groups still off')
  // Never on a plain Add product, and ✕ hides it for good.
  await api('/api/product-groups/settings', { token, method: 'PUT', body: { on: false } })
  await page.goto(`${UI}/app/products/new`)
  await page.getByRole('heading', { name: 'Add product' }).waitFor()
  await page.waitForTimeout(600)
  assert((await hint.count()) === 0, 'hint on a plain Add product')
  await page.goto(`${UI}/app/products/new?like=${phone.id}`)
  await hint.getByRole('button', { name: 'Hide this tip' }).click()
  await page.reload()
  await page.getByRole('heading', { name: 'Add another like this' }).waitFor()
  await page.waitForTimeout(600)
  assert((await hint.count()) === 0, 'hint back after ✕')
  await api('/api/product-groups/settings', { token, method: 'PUT', body: { on: true } })
})

await browser.close()
const failed = results.filter((r) => r[0] === 'FAIL')
console.log(`\n${results.length - failed.length}/${results.length} passed`)
process.exit(failed.length ? 1 : 0)
