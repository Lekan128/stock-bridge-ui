// Expenses with the profit after them, and the paper receipts print on (V125, V126; owner, 2026-12-31). Against the
// production preview and the real API. Prints are read back as PDFs: their size, pages and that nothing is cut off.
import { chromium } from 'playwright'
import { API, UI, launchOptions, shotsPrefix } from '../config.mjs'
import { randomUUID } from 'node:crypto'

const SHOTS = shotsPrefix('expenses')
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

const money = (text) => Number(text.replace(/[^0-9.-]/g, ''))
const day = (offset = 0) => {
  const at = new Date()
  at.setDate(at.getDate() + offset)
  return `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, '0')}-${String(at.getDate()).padStart(2, '0')}`
}
const lastMonth = () => {
  const at = new Date()
  at.setDate(0)
  return day(Math.round((at.setHours(12) - new Date().setHours(12)) / 86_400_000))
}
const count = (pdf) => (pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) ?? []).length

browser = await chromium.launch(launchOptions)
const owner = await signup('expenses')
const token = owner.tokens.accessToken
await api('/api/company/selling', { token, method: 'PUT', body: { sellsStock: true, source: 'OWNER' } })
const form = new FormData()
form.append('product', new Blob([JSON.stringify({ name: 'Extra long grain parboiled rice, premium', sku: `R-${owner.unique}`, unitPrice: 200000, unitOfMeasure: 'PIECE' })], { type: 'application/json' }))
const rice = (await api('/api/products', { token, method: 'POST', body: form })).json
await api(`/api/products/${rice.id}/stock/stock-in`, { token, method: 'POST', body: { quantity: 20, unitPrice: 100000 } })
const saleId = randomUUID()
const sold = await api(`/api/products/${rice.id}/stock/stock-out`, { token, method: 'POST', body: { quantity: 5, reason: 'SALE', unitPrice: 200000, saleId } })
if (sold.status >= 300) throw new Error(`sale: ${sold.status} ${JSON.stringify(sold.json)}`)
await api('/api/expenses', { token, method: 'POST', body: { amount: 5000, kind: 'INTERNET', covers: 'MONTHLY', paidOn: lastMonth(), note: 'Router' } })

const context = await contextFor(owner)
// Keeps the page as it would be while printing, so it can be read back as a PDF.
await context.addInitScript(() => {
  window.print = () => {
    window.__prints = (window.__prints ?? 0) + 1
  }
})
const page = await context.newPage()
const endPrint = () => page.evaluate(() => window.dispatchEvent(new Event('afterprint')))
const profit = async () => money(await page.locator('[data-profit]').innerText())

await check('Expenses is in the menu and works out the profit from the sales', async () => {
  await page.goto(UI + '/app')
  await page.getByRole('link', { name: 'Expenses', exact: true }).first().click()
  await page.locator('[data-profit]').waitFor()
  assert((await profit()) === 500000, `profit ${await profit()}, not 500,000`)
})

await check('a monthly expense is asked for and added with one tap', async () => {
  await page.locator('[data-expense-due]').getByRole('button', { name: 'Add it' }).click()
  await page.locator('[data-expense="INTERNET"]').waitFor()
  assert((await page.locator('[data-expense-due]').count()) === 0, 'still asked for')
  assert((await profit()) === 495000, `profit ${await profit()}, not 495,000`)
})

await check('adding an expense takes it off the profit; Other needs a note; stock is sent to Stock in', async () => {
  await page.getByRole('button', { name: 'Add an expense' }).click()
  const sheet = page.getByRole('dialog')
  await sheet.getByLabel('How much').fill('15000')
  await sheet.getByRole('radio', { name: 'Stock', exact: true }).click()
  await sheet.getByRole('link', { name: 'Go to Stock in' }).waitFor()
  await sheet.getByRole('radio', { name: 'Other' }).click()
  assert(await sheet.getByRole('button', { name: 'Add ₦15,000' }).isDisabled(), 'Other saved with no note')
  await sheet.getByLabel('Note').fill('Signboard')
  await page.screenshot({ path: SHOTS + 'sheet.png' })
  await sheet.getByRole('button', { name: 'Add ₦15,000' }).click()
  await page.locator('[data-expense="OTHER"]').waitFor()
  assert((await profit()) === 480000, `profit ${await profit()}, not 480,000`)
})

await check("a year's rent says its monthly share and takes only that", async () => {
  await page.getByRole('button', { name: 'Add an expense' }).click()
  const sheet = page.getByRole('dialog')
  await sheet.getByLabel('How much').fill('1200000')
  await sheet.getByRole('radio', { name: 'Rent' }).click()
  await sheet.getByRole('radio', { name: 'A whole year' }).click()
  assert((await sheet.locator('[data-year-share]').innerText()).includes('₦100,000 a month'), 'no monthly share')
  await sheet.getByRole('button', { name: 'Add ₦1,200,000' }).click()
  await page.locator('[data-expense="RENT"]').waitFor()
  const now = new Date()
  const share = Math.round((100000 * now.getDate() * 100) / new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate()) / 100
  assert(Math.abs((await profit()) - (480000 - share)) < 1, `profit ${await profit()}, rent so far ${share}`)
  await page.screenshot({ path: SHOTS + 'page.png', fullPage: true })
})

await check('an expense can be changed and removed', async () => {
  const before = await profit()
  await page.locator('[data-expense="OTHER"] button').click()
  await page.getByRole('dialog').getByLabel('How much').fill('10000')
  await page.getByRole('button', { name: 'Save' }).click()
  await page.waitForFunction((was) => Number(document.querySelector('[data-profit]').textContent.replace(/[^0-9.-]/g, '')) !== was, before)
  assert(Math.abs((await profit()) - before - 5000) < 1, 'the change is not in the profit')
  await page.locator('[data-expense="OTHER"] button').click()
  await page.getByRole('button', { name: 'Remove this expense' }).click()
  await page.getByRole('button', { name: 'Remove', exact: true }).click()
  await page.locator('[data-expense="OTHER"]').waitFor({ state: 'detached' })
})

await check('on a phone the page fits, with nothing cut off', async () => {
  await page.setViewportSize({ width: 360, height: 740 })
  const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  await page.screenshot({ path: SHOTS + 'phone.png', fullPage: true })
  await page.getByRole('button', { name: 'Add an expense' }).click()
  await page.getByRole('dialog').waitFor()
  await page.waitForTimeout(400)
  await page.screenshot({ path: SHOTS + 'phone-sheet.png' })
  await page.getByRole('button', { name: 'Close' }).click()
  await page.setViewportSize({ width: 1280, height: 900 })
  assert(over <= 0, `${over}px wider than the phone`)
})

/** Prints the receipt on the page: one page, on that paper, no amount past its edge. */
async function printed(paper, width, height) {
  await page.waitForFunction((want) => document.documentElement.dataset.paper === want, paper)
  await page.emulateMedia({ media: 'print' })
  await page.setViewportSize({ width: Math.round((width / 25.4) * 96), height: 900 })
  const box = await page.evaluate(() => {
    const slip = document.querySelector('.sale-print')
    const edge = slip.getBoundingClientRect()
    return { width: (edge.width * 25.4) / 96, over: slip.scrollWidth - slip.clientWidth, others: [...document.body.children].filter((el) => el !== slip && el.getBoundingClientRect().height > 0).length }
  })
  const pdf = await page.pdf({ path: `${SHOTS}${paper}.pdf`, width: `${width}mm`, height: `${height}mm`, preferCSSPageSize: paper === 'A4' })
  await page.screenshot({ path: `${SHOTS}${paper}.png` })
  await page.emulateMedia({ media: 'screen' })
  await page.setViewportSize({ width: 1280, height: 900 })
  await endPrint()
  assert(box.over <= 0, `${paper}: ${box.over}px cut off`)
  assert(box.others === 0, `${paper}: something else prints too`)
  assert(count(pdf) === 1, `${paper}: ${count(pdf)} pages`)
  return box.width
}

await check('a receipt prints on the 80 mm roll to start, then on this device’s own 58 mm', async () => {
  await page.goto(`${UI}/app/sales/${saleId}`)
  await page.getByText('Prints on a wide roll').waitFor()
  await page.getByRole('button', { name: 'Print', exact: true }).click()
  assert(Math.abs((await printed('ROLL_80', 80, 150)) - 72) < 1, 'not 72 mm across')
  await page.getByRole('button', { name: 'Change', exact: true }).click()
  await page.locator('[data-receipt-size="ROLL_58"]').click()
  await page.getByText('Prints on a small roll').waitFor()
  await page.reload()
  await page.getByText('Prints on a small roll').waitFor()
  await page.getByRole('button', { name: 'Print', exact: true }).click()
  assert(Math.abs((await printed('ROLL_58', 58, 150)) - 48) < 1, 'not 48 mm across')
  assert((await page.evaluate(() => document.documentElement.dataset.page)) == null, 'the page still thinks it is printing')
})

await check('Settings sets the company size, and says this device has its own', async () => {
  await page.goto(`${UI}/app/settings#receipt-size`)
  const line = page.locator('[data-setting="receipt-size"]')
  await line.getByText('This device prints on a small roll instead').waitFor()
  await line.getByRole('radio', { name: /Full page/ }).click()
  await page.getByText('Receipts now print on a full page.').waitFor()
  assert((await api('/api/company/selling', { token })).json.receiptSize === 'A4', 'not saved')
  await line.getByRole('button', { name: "Use the company's size" }).click()
  await line.screenshot({ path: SHOTS + 'setting.png' })
  await line.getByRole('button', { name: 'Print a test receipt' }).click()
  await printed('A4', 210, 297)
})

await check('the full page shows the items in columns', async () => {
  await page.goto(`${UI}/app/sales/${saleId}`)
  await page.getByText('Prints on a full page').waitFor()
  const cells = await page.locator('.sale-print-table tbody td').allTextContents()
  assert(cells.join('|') === 'Extra long grain parboiled rice, premium|5|₦200,000|₦1,000,000', cells.join('|'))
})

await check('the full page prints the logo, waiting for it', async () => {
  const logo = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="200" height="80"><rect width="200" height="80" fill="#0a1f5c"/></svg>')
  await page.route('**/api/company', async (route) => {
    const response = await route.fetch()
    await route.fulfill({ response, json: { ...(await response.json()), logoUrl: logo, phone: '0800 000 0000' } })
  })
  // The letterhead is kept on the device for ten minutes: forget it, so the logo is asked for again.
  await page.evaluate(async () => { for (const db of await indexedDB.databases()) indexedDB.deleteDatabase(db.name) })
  await page.goto(`${UI}/app/sales/${saleId}`)
  await page.locator('.sale-print img').waitFor({ state: 'attached' })
  await page.getByRole('button', { name: 'Print', exact: true }).click()
  await printed('A4', 210, 297)
  await page.unroute('**/api/company')
})

await check('with branches: money out of the till shows by itself, and one branch leaves out the whole company’s', async () => {
  const branches = (await api('/api/branches', { token })).json.branches
  const added = await api('/api/branches', { token, method: 'POST', body: { name: 'Yaba' } })
  assert(added.status < 300, `branch: ${added.status}`)
  await api('/api/company/selling/counts-cash', { token, method: 'PUT', body: { on: true } })
  const drawer = (await api('/api/cash-days', { token, method: 'POST', body: { branchId: branches[0].id, floatAmount: 5000 } })).json
  await api(`/api/cash-days/${drawer.id}/money-out`, { token, method: 'POST', body: { amount: 800, kind: 'COST', note: 'Cleaning' } })
  await api('/api/expenses', { token, method: 'POST', body: { amount: 70000, kind: 'SALARIES', covers: 'ONCE', paidOn: day(), wholeCompany: true } })
  const other = await contextFor(owner)
  await other.addInitScript(([rt]) => { if (!localStorage.getItem('__again')) { localStorage.setItem('sb.refreshToken', rt); localStorage.setItem('__again', '1') } },
    [(await api('/api/auth/login', { method: 'POST', body: { clientIdentifier: owner.user.clientIdentifier, username: owner.user.username, password: PASSWORD } })).json.tokens.refreshToken])
  const wide = await other.newPage()
  await wide.goto(`${UI}/app/expenses`)
  await wide.getByRole('radio', { name: branches[0].name }).click()
  await wide.getByRole('button', { name: 'Continue' }).click()
  await wide.locator('[data-whole-company]').waitFor()
  // Only the salaries: what was added before there were branches is Head Office's.
  assert((await wide.locator('[data-whole-company]').innerText()).includes('₦70,000'), 'whole company figure')
  await wide.getByText('From the till').waitFor()
  await wide.screenshot({ path: SHOTS + 'branches.png', fullPage: true })
  await wide.getByRole('button', { name: /Cleaning/ }).click()
  await wide.getByRole('dialog').getByRole('radio', { name: 'Repairs' }).click()
  await wide.getByRole('button', { name: 'Save' }).click()
  await wide.locator('[data-expense="REPAIRS"]').waitFor()
  await wide.getByRole('button', { name: 'Add an expense' }).click()
  await wide.getByLabel('Branch', { exact: true }).waitFor()
  await wide.waitForTimeout(400)
  await wide.screenshot({ path: SHOTS + 'branches-sheet.png' })
  await other.close()
})

await check('Search finds both', async () => {
  for (const [typed, found] of [['profit', 'Expenses'], ['58mm', 'Receipt size']]) {
    await page.goto(`${UI}/app/search`)
    await page.getByLabel('Search everything').fill(typed)
    await page.locator('main').getByRole('link', { name: new RegExp(found) }).first().waitFor({ timeout: 8000 })
  }
})

await browser.close()
const failed = results.filter(([state]) => state === 'FAIL')
console.log(`\n${results.length - failed.length}/${results.length} passed`)
process.exit(failed.length > 0 ? 1 : 0)
