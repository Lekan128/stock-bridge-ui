// Every page's figures are the chosen branch's, from its first request (found 2026-12-31: opened or refreshed at one
// branch, a page could ask before the branch was set, and show the whole company's). Each page is refreshed at a
// branch, then the branch is switched while it's open. Against the production preview and the real API.
import { chromium } from 'playwright'
import { API, UI, launchOptions, shotsPrefix } from '../config.mjs'
import { randomUUID } from 'node:crypto'

const SHOTS = shotsPrefix('branch-figures')
const PASSWORD = 'correct-horse-battery-staple'
const results = []
let page
async function check(name, fn) {
  try {
    await fn()
    results.push(['PASS', name])
    console.log('PASS', name)
  } catch (err) {
    results.push(['FAIL', name])
    console.log('FAIL', name, '\n   ', err.message.split('\n')[0])
    await page.screenshot({ path: SHOTS + `fail-${results.length}.png` }).catch(() => {})
  }
}
function assert(cond, msg) {
  if (!cond) throw new Error(msg)
}
async function api(path, { token, method = 'GET', body } = {}) {
  const res = await fetch(API + path, {
    method,
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body && !(body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}) },
    body: body instanceof FormData ? body : body ? JSON.stringify(body) : undefined,
  })
  const text = await res.text()
  if (res.status >= 300) throw new Error(`${method} ${path}: ${res.status} ${text.slice(0, 200)}`)
  return text ? JSON.parse(text) : null
}

const unique = randomUUID().slice(0, 8)
const owner = await api('/api/clients/signup', {
  method: 'POST',
  body: { name: `E2E figures ${unique}`, adminEmail: `figures-${unique}@example.com`, password: PASSWORD, confirmPassword: PASSWORD },
})
const token = owner.tokens.accessToken
await api('/api/company/selling', { token, method: 'PUT', body: { sellsStock: true, source: 'OWNER' } })
await api('/api/branches', { token, method: 'POST', body: { name: 'Yaba' } })
const branches = (await api('/api/branches', { token })).branches
const head = branches.find((branch) => branch.name !== 'Yaba')
const yaba = branches.find((branch) => branch.name === 'Yaba')
const form = new FormData()
form.append('product', new Blob([JSON.stringify({ name: 'Rice', sku: `R-${unique}`, unitPrice: 100, unitOfMeasure: 'PIECE', branchIds: branches.map((b) => b.id), forAllBranches: true })], { type: 'application/json' }))
const rice = await api('/api/products', { token, method: 'POST', body: form })
for (const [branch, sold] of [[head, 7], [yaba, 2]]) {
  await api(`/api/products/${rice.id}/stock/stock-in`, { token, method: 'POST', body: { quantity: 20, unitPrice: 50, branchId: branch.id } })
  await api(`/api/products/${rice.id}/stock/stock-out`, { token, method: 'POST', body: { quantity: sold, reason: 'SALE', unitPrice: 100, saleId: randomUUID(), branchId: branch.id } })
}

const browser = await chromium.launch(launchOptions)
const context = await browser.newContext({ viewport: { width: 1280, height: 900 } })
await context.addInitScript(
  ([refresh, user, branch]) => {
    if (localStorage.getItem('__seeded')) return
    localStorage.setItem('sb.refreshToken', refresh)
    localStorage.setItem(`pp.working-branch.${user}`, branch)
    localStorage.setItem('__seeded', '1')
  },
  [owner.tokens.refreshToken, owner.user.id, head.id],
)
page = await context.newPage()

/** The branch each report was last asked for, by its path and what it was grouped by. */
let asked = new Map()
const REPORTS = /\/api\/(analytics\/|stock\/movements|expenses|products\/low-stock|products$|purchase-orders)/
page.on('request', (request) => {
  const url = new URL(request.url())
  if (request.method() !== 'GET' || !url.href.startsWith(API) || !REPORTS.test(url.pathname)) return
  const branch = url.searchParams.get('branchId')
  asked.set(`${url.pathname} ${url.searchParams.get('groupBy') ?? ''}`.trim(), branch === head.id ? 'Head' : branch === yaba.id ? 'Yaba' : 'every branch')
})
const settle = async () => {
  await page.waitForLoadState('networkidle').catch(() => {})
  await page.waitForTimeout(500)
}
function wrong(want) {
  return [...asked].filter(([, branch]) => branch !== want).map(([report, branch]) => `${report} asked for ${branch}`)
}
async function switchTo(to) {
  await page.locator('[data-tour="branch-chip"]').click()
  await page.getByRole('menuitemradio', { name: new RegExp(`^${to.name}`) }).click()
}

const PAGES = [
  ['Sales', '/app/sales', '[data-sales-total]', '700', '200'],
  ['Expenses', '/app/expenses', '[data-profit]', '350', '100'],
  ['Stock movements', '/app/stock-movements'],
  ['Dashboard', '/app'],
  ['Inventory', '/app/products'],
]
const shown = async (selector) => (await page.locator(selector).innerText()).replace(/[^0-9.-]/g, '')

await page.goto(UI + '/app')
await settle()
for (const [name, path, figure, atHead, atYaba] of PAGES) {
  await check(`${name}, opened at Head Office, is Head Office's`, async () => {
    await page.evaluate(([user, branch]) => localStorage.setItem(`pp.working-branch.${user}`, branch), [owner.user.id, head.id])
    await page.goto(UI + path)
    await settle()
    asked = new Map()
    await page.reload()
    await settle()
    if (figure) assert((await shown(figure)) === atHead, `shows ${await shown(figure)}, not ${atHead}`)
    assert(asked.size > 0, 'asked for nothing')
    assert(wrong('Head').length === 0, wrong('Head').join('; '))
  })
  await check(`${name}, on a device with nothing saved yet, is Head Office's`, async () => {
    await page.evaluate(async () => {
      for (const db of await indexedDB.databases()) indexedDB.deleteDatabase(db.name)
    })
    asked = new Map()
    await page.reload()
    await settle()
    if (figure) assert((await shown(figure)) === atHead, `shows ${await shown(figure)}, not ${atHead}`)
    assert(wrong('Head').length === 0, wrong('Head').join('; '))
  })
  await check(`${name}, switched to Yaba, is Yaba's`, async () => {
    asked = new Map()
    await switchTo(yaba)
    await settle()
    if (figure) assert((await shown(figure)) === atYaba, `shows ${await shown(figure)}, not ${atYaba}`)
    assert(asked.size > 0, 'asked for nothing')
    assert(wrong('Yaba').length === 0, wrong('Yaba').join('; '))
  })
}

await browser.close()
const failed = results.filter(([state]) => state === 'FAIL')
console.log(`\n${results.length - failed.length}/${results.length} passed`)
process.exit(failed.length > 0 ? 1 : 0)
