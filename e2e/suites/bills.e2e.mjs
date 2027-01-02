// Bills (SIGNUP_SETUP_PLAN.md step 3c, mock-up BcZVd4mV1XPasg81kDz89V row 5), against the production preview (4173)
// and the real API (8081): Tables, Bills and Counter side by side; New bill pinned to the bottom of a phone (above the
// list on a laptop), becoming "Who is the bill for?"; a name already open offers that bill instead (capitals and spaces
// ignored); a search box from 8 open bills; Bills its own quick-mode button; the Company page's "Bills (pay later)".
import { chromium } from 'playwright'
import { execSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { API, UI, launchOptions, psqlCommand, shotsPrefix } from '../config.mjs'

const psql = (sql) => execSync(psqlCommand, { input: sql }).toString().trim()
const SHOTS = shotsPrefix('bills')
const PASSWORD = 'correct-horse-battery-staple'
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }
const LAPTOP = { viewport: { width: 1280, height: 860 } }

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

/** A shop signed up and set up through the API (selling on, Bills as asked), and a phone or laptop signed in. */
async function shop(label, { bills, view = PHONE }) {
  const unique = randomUUID().slice(0, 6)
  const owner = (
    await api('/api/clients/signup', {
      method: 'POST',
      body: { name: `E2E Bills ${label} ${unique}`, adminEmail: `bills-${unique}@example.com`, password: PASSWORD },
    })
  ).json
  const token = owner.tokens.accessToken
  const state = (await api('/api/setup', { token })).json
  const features = { ...state.suggested.SHOP, recordSales: true, bills }
  const done = await api('/api/setup/finish', { token, method: 'POST', body: { kind: 'SHOP', branches: ['Main Shop'], features } })
  assert(done.status === 200, `set-up refused: ${JSON.stringify(done.json)}`)
  const companyId = owner.user.clientIdentifier
  const branchId = psql(`SELECT b.id FROM branches b JOIN clients c ON c.id = b.client_id WHERE c.slug = '${companyId}';`)
  const context = await browser.newContext(view)
  await context.addInitScript(
    ([rt, id]) => {
      if (!sessionStorage.getItem('__seeded')) {
        localStorage.setItem('sb.refreshToken', rt)
        localStorage.setItem('sb.lastClientIdentifier', id)
        sessionStorage.setItem('__seeded', '1')
      }
    },
    [owner.tokens.refreshToken, companyId],
  )
  return { companyId, email: `bills-${unique}@example.com`, token, branchId, context, page: await context.newPage() }
}

const bar = await shop('Bar', { bills: true })
const { page } = bar
const newBill = (on = page) => on.locator('[data-new-bill]').getByRole('button', { name: 'New tab' })
/** Another phone or laptop signed in as the same owner, with nothing kept from before. */
async function fresh(view) {
  // Its own sign-in: one refresh token used on two phones signs both out.
  const signedIn = await api('/api/auth/login', { method: 'POST', body: { clientIdentifier: bar.companyId, username: bar.email, password: PASSWORD } })
  assert(signedIn.status === 200, `sign-in: ${signedIn.status} ${JSON.stringify(signedIn.json)}`)
  const refresh = signedIn.json.tokens.refreshToken
  const context = await browser.newContext(view)
  await context.addInitScript(
    ([rt, id]) => {
      if (!sessionStorage.getItem('__seeded')) {
        localStorage.setItem('sb.refreshToken', rt)
        localStorage.setItem('sb.lastClientIdentifier', id)
        sessionStorage.setItem('__seeded', '1')
      }
    },
    [refresh, bar.companyId],
  )
  return { context, page: await context.newPage() }
}
const openBill = (name) => api('/api/bills', { token: bar.token, method: 'POST', body: { branchId: bar.branchId, name } })

await check('set-up with Bills on turns the switch on', async () => {
  const on = psql(`SELECT keeps_bills FROM clients WHERE slug = '${bar.companyId}';`)
  assert(on === 't' || on === 'true', `keeps_bills is ${on}`)
})

await check('a branch with no tables: Bills | Counter; none open says what a bill is for; New bill at the bottom', async () => {
  await page.goto(`${UI}/app/sell`)
  await page.getByRole('tablist', { name: 'Tabs or counter' }).waitFor({ timeout: 30000 })
  assert((await page.getByRole('tab', { name: 'Tabs' }).getAttribute('aria-selected')) === 'true', 'Bills not chosen')
  assert((await page.getByRole('tab', { name: /^Tables/ }).count()) === 0, 'Tables offered with no tables')
  await page.getByRole('heading', { name: 'No open tabs' }).waitFor()
  const box = await newBill().boundingBox()
  assert(box && box.y + box.height > 844 - 80, `New bill not at the bottom: ${JSON.stringify(box)}`)
  assert(box.height <= 46, `New bill ${box.height}px tall`)
  await page.screenshot({ path: SHOTS + '1-none-phone.png' })
})

await check('New bill becomes the name box; Start a bill opens it', async () => {
  await newBill().click()
  const name = page.getByLabel('Who is the tab for?')
  await name.waitFor()
  assert(await name.evaluate((el) => el === document.activeElement), 'name box not focused')
  assert((await page.getByRole('button', { name: /^Start a tab/ }).count()) === 0, 'Start shown with no name')
  await name.fill('  Room   12 ')
  await page.screenshot({ path: SHOTS + '2-naming-phone.png' })
  await page.getByRole('button', { name: 'Start a tab for “Room 12”' }).click()
  await page.waitForURL(/\/app\/sell\/bill\?name=Room%2012$/)
  const trail = page.getByRole('navigation', { name: 'Where you are' })
  await trail.getByRole('heading', { name: 'Room 12' }).waitFor()
  await page.screenshot({ path: SHOTS + '2b-bill-phone.png' })
  await trail.getByRole('button', { name: 'Tabs' }).click()
  await page.getByRole('tablist', { name: 'Tabs or counter' }).waitFor()
})

let tunde = ''
await check('open bills are rows, the oldest first, with what is to come above New bill', async () => {
  for (const name of ['Mr Tunde', 'Takeaway 3']) {
    const made = await openBill(name)
    assert(made.status === 200, `bill for ${name}: ${JSON.stringify(made.json)}`)
    if (name === 'Mr Tunde') tunde = made.json.id
  }
  await page.goto(`${UI}/app/sell`)
  await page.getByRole('tab', { name: 'Tabs · 2' }).waitFor({ timeout: 30000 })
  const rows = page.getByRole('list', { name: 'Open tabs' }).locator('[data-bill]')
  await rows.first().waitFor()
  const order = await rows.evaluateAll((all) => all.map((row) => row.getAttribute('data-bill')))
  assert(order.join(',') === 'Mr Tunde,Takeaway 3', `order ${order}`)
  await page.locator('[data-new-bill]').getByText('2 open ·').waitFor()
  assert((await page.getByLabel('Find a tab').count()) === 0, 'a search box for two bills')
  await page.screenshot({ path: SHOTS + '3-open-phone.png' })
})

await check('typing shows bills already open; a name already open offers only that bill', async () => {
  await newBill().click()
  const name = page.getByLabel('Who is the tab for?')
  await name.fill('tak')
  await page.getByText('Already open').waitFor()
  await page.getByRole('list', { name: 'Open tabs like it' }).getByText('Takeaway 3').waitFor()
  await page.getByRole('button', { name: 'Start a tab for “tak”' }).waitFor()
  await name.fill('mr  TUNDE')
  await page.getByText('already has an open tab. Tap it to add to it.').waitFor()
  assert((await page.getByRole('button', { name: /^Start a tab/ }).count()) === 0, 'Start offered for a name already open')
  await page.screenshot({ path: SHOTS + '4-name-taken-phone.png' })
  await page.getByRole('list', { name: 'Open tabs like it' }).getByRole('button', { name: /Mr Tunde/ }).click()
  await page.waitForURL(new RegExp(`/app/sell/bill\\?id=${tunde}$`))
  await page.getByRole('heading', { name: 'Mr Tunde' }).waitFor()
  await page.getByRole('button', { name: 'Back to the tabs' }).click()
  await newBill().click()
  await page.getByRole('button', { name: 'Cancel' }).click()
  assert((await page.getByLabel('Who is the tab for?').count()) === 0, 'Cancel left the name box open')
})

await check('the API refuses a second open bill for one name', async () => {
  const again = await openBill(' takeaway 3')
  assert(again.status === 400, `status ${again.status}`)
  assert(again.json.message === 'takeaway 3 already has an open tab. Open it, or use another name.', again.json.message)
})

await check('from 8 open bills a search box finds one', async () => {
  for (const name of ['Bola’s party', 'Chief Okafor', 'Room 3', 'Aunty Ngozi', 'Takeaway 4', 'Kemi']) await openBill(name)
  await page.reload()
  const find = page.getByLabel('Find a tab')
  await find.waitFor({ timeout: 30000 })
  await find.fill('chief')
  const rows = page.getByRole('list', { name: 'Open tabs' }).locator('[data-bill]')
  await page.waitForFunction(() => document.querySelectorAll('[aria-label="Open tabs"] [data-bill]').length === 1)
  assert((await rows.first().getAttribute('data-bill')) === 'Chief Okafor', 'wrong bill found')
  await find.fill('nobody')
  await page.getByText('No open tab matches “nobody”.').waitFor()
  await find.fill('')
  await page.screenshot({ path: SHOTS + '5-many-phone.png', fullPage: true })
})

await check('each bill shows how it is going in the colours a table uses', async () => {
  // The kitchen's states, as the API would give them once tickets are on: ready to go and get, all served, part paid.
  await page.route(/\/api\/bills\?/, async (route) => {
    const response = await route.fetch()
    const bills = await response.json()
    const byName = Object.fromEntries(bills.map((bill) => [bill.label, bill]))
    Object.assign(byName['Mr Tunde'], { ready: ['Kitchen'] })
    Object.assign(byName['Takeaway 3'], { allServed: true })
    Object.assign(byName['Room 3'], { paid: 1000, left: 2500, toPay: 3500 })
    await route.fulfill({ response, json: bills })
  })
  await page.reload()
  const state = async (name) => page.locator(`[data-bill="${name}"]`).getAttribute('data-bill-state')
  await page.locator('[data-bill="Mr Tunde"]').getByText('Kitchen ready').waitFor({ timeout: 30000 })
  assert((await state('Mr Tunde')) === 'ready', 'Mr Tunde not ready')
  assert((await state('Takeaway 3')) === 'served', 'Takeaway 3 not served')
  await page.locator('[data-bill="Takeaway 3"]').getByText('All served').waitFor()
  assert((await state('Kemi')) === 'open', 'Kemi not open')
  await page.locator('[data-bill="Room 3"]').getByText('left').waitFor()
  const edge = await page.locator('[data-bill="Room 3"]').evaluate((el) => getComputedStyle(el).borderTopStyle)
  assert(edge === 'dashed', `part paid edge is ${edge}`)
  const green = await page.locator('[data-bill="Takeaway 3"]').evaluate((el) => getComputedStyle(el).backgroundColor)
  const amber = await page.locator('[data-bill="Kemi"]').evaluate((el) => getComputedStyle(el).backgroundColor)
  assert(green !== amber, 'served and open look the same')
  await page.screenshot({ path: SHOTS + '5b-states-phone.png' })
  await page.unroute(/\/api\/bills\?/)
  await page.reload()
})

await check('Counter is still a tap away', async () => {
  await page.getByRole('tab', { name: 'Counter' }).click()
  assert((await page.getByRole('list', { name: 'Open tabs' }).count()) === 0, 'bills still showing on Counter')
  await page.getByRole('tab', { name: /^Tabs/ }).click()
  await page.getByRole('list', { name: 'Open tabs' }).waitFor()
})

await check('on a laptop, New bill sits above the list', async () => {
  const { context: laptop, page: wide } = await fresh(LAPTOP)
  await wide.goto(`${UI}/app/sell?till=bills`)
  const list = wide.getByRole('list', { name: 'Open tabs' })
  await list.waitFor({ timeout: 30000 })
  const button = await newBill(wide).boundingBox()
  const first = await list.boundingBox()
  assert(button.y < first.y, 'New bill is not above the list')
  await wide.screenshot({ path: SHOTS + '6-open-laptop.png' })
  await laptop.close()
})

await check('quick mode: Bills is its own button, with the same screen', async () => {
  await page.goto(`${UI}/app/quick?mode=bills`)
  await page.locator('[data-quick-selling="bills"]').waitFor({ timeout: 30000 })
  await page.getByRole('list', { name: 'Open tabs' }).waitFor()
  await newBill().waitFor()
  assert((await page.getByRole('button', { name: 'Tables', exact: true }).count()) === 0, 'a Tables button with no tables')
  await page.screenshot({ path: SHOTS + '7-quick-phone.png' })
  await page.locator('[data-bill="Kemi"]').click()
  await page.waitForURL(/mode=bills&id=/)
  await page.getByRole('heading', { name: 'Kemi' }).waitFor()
})

await check('in quick mode the last products clear the bottom of the phone', async () => {
  const names = ['Apple', 'Mango', 'Onion', 'Rice plate', 'Zobo', 'Chapman', 'Suya', 'Puff puff', 'Moi moi', 'Agege bread', 'Fanta', 'Malt']
  for (const [i, name] of names.entries()) {
    const form = new FormData()
    form.append('product', new Blob([JSON.stringify({ name, sku: `BL-${i}-${bar.branchId.slice(0, 6)}`, unitOfMeasure: 'PIECE', unitPrice: 500 + i * 100 })], { type: 'application/json' }))
    const made = await fetch(`${API}/api/products`, { method: 'POST', headers: { Authorization: `Bearer ${bar.token}` }, body: form })
    assert(made.ok, `product ${name}: ${made.status} ${await made.text()}`)
  }
  // A phone that hasn't kept a product list from before these were added.
  const { context: other, page: phone } = await fresh(PHONE)
  await phone.goto(`${UI}/app/quick?mode=bills&id=${tunde}`)
  await phone.getByRole('button', { name: /Malt/ }).waitFor({ timeout: 30000 })
  // The trail keeps the whole name; the time goes on the line under it.
  const name = phone.getByRole('navigation', { name: 'Where you are' }).getByRole('heading', { name: 'Mr Tunde' })
  assert(await name.evaluate((el) => el.scrollWidth <= el.clientWidth), 'the name in the trail is cut short')
  await phone.getByText('Tap a product to start Mr Tunde’s tab.').or(phone.getByText("Tap a product to start Mr Tunde's tab.")).waitFor()
  // A tab with eight things on it, like a real one: long enough that the page scrolls.
  for (const product of ['Apple', 'Mango', 'Onion', 'Zobo', 'Suya', 'Fanta', 'Chapman', 'Puff puff']) {
    await phone.getByRole('list', { name: 'Tap to add' }).getByRole('button', { name: new RegExp(`^Add ${product}`) }).click()
  }
  const scroller = phone.locator('[data-quick-selling]')
  assert(await scroller.evaluate((el) => el.scrollHeight > el.clientHeight + 200), 'the tab is too short to scroll')
  await scroller.evaluate((el) => el.scrollTo(0, el.scrollHeight))
  await phone.waitForTimeout(300)
  const last = await phone.evaluate(() => {
    const cards = [...document.querySelectorAll('[data-quick-selling] [aria-label="Tap to add"] button')]
    return Math.max(...cards.map((b) => b.getBoundingClientRect().bottom))
  })
  const gap = 844 - last
  assert(gap >= 28, `the last product is ${gap}px from the bottom of the phone`)
  await phone.screenshot({ path: SHOTS + '7b-quick-bill-bottom-phone.png' })
  await phone.evaluate((el) => el && el.scrollTo(0, 0), await scroller.elementHandle())
  await phone.screenshot({ path: SHOTS + '7c-quick-bill-top-phone.png' })
  await other.close()
})

await check('paid first: the tab stays as "Paid · not served yet" until it is served; an old one still shows on Tickets', async () => {
  const on = await api(`/api/branches/${bar.branchId}/tickets`, { token: bar.token, method: 'PUT', body: { on: true } })
  assert(on.status < 300, `tickets: ${on.status}`)
  const floor = psql(`SELECT id FROM areas WHERE branch_id = '${bar.branchId}' AND name = 'Shop floor';`)
  for (const name of ['Apple', 'Mango']) {
    const product = psql(`SELECT p.id FROM products p JOIN clients c ON c.id = p.client_id WHERE c.slug = '${bar.companyId}' AND p.name = '${name}';`)
    const stocked = await api(`/api/products/${product}/stock/stock-in`, { token: bar.token, method: 'POST', body: { quantity: 50, unitPrice: 200, branchId: bar.branchId, areaId: floor } })
    assert(stocked.status === 200, `stock in ${name}: ${stocked.status} ${JSON.stringify(stocked.json)}`)
  }
  const { context: other, page: waiter } = await fresh(PHONE)
  await waiter.goto(`${UI}/app/sell?till=bills`)
  await newBill(waiter).click()
  await waiter.getByLabel('Who is the tab for?').fill('Ada pays first')
  await waiter.getByRole('button', { name: /Start a tab/ }).click()
  await waiter.getByRole('list', { name: 'Tap to add' }).getByRole('button', { name: /^Add Mango/ }).click()
  await waiter.getByRole('button', { name: /^Send 1 item/ }).click()
  await waiter.getByText('sent, not ready yet').waitFor()
  const id = psql(`SELECT id FROM bills WHERE name = 'Ada pays first' AND branch_id = '${bar.branchId}';`)
  psql(`UPDATE tickets SET created_at = now() - interval '25 days' WHERE bill_id = '${id}';`)
  await waiter.goto(`${UI}/app/tickets`)
  const card = waiter.getByRole('listitem', { name: 'Ada pays first' })
  await card.waitFor({ timeout: 30000 })
  await card.getByText('25 days').waitFor()
  await waiter.screenshot({ path: SHOTS + '10-old-ticket-phone.png' })

  await waiter.goto(`${UI}/app/sell/bill?id=${id}`)
  await waiter.getByRole('button', { name: /^Cash/ }).click()
  await waiter.getByText('Ada pays first paid. It stays on Tabs until it’s served.').waitFor()
  // The receipt says what's next: what's still to serve, then the next sale.
  const next = waiter.locator('[data-after-paying]')
  const toServe = next.getByRole('button', { name: /Ada pays first is not served yet.*not ready yet/ })
  await toServe.waitFor()
  await waiter.screenshot({ path: SHOTS + '10b-receipt-next-phone.png', fullPage: true })
  // On a laptop it's laid out as a counter sale's receipt: the buttons beside it, not a narrow column in the middle.
  await waiter.setViewportSize(LAPTOP.viewport)
  const printed = await waiter.getByRole('button', { name: 'Print', exact: true }).boundingBox()
  const heading = await waiter.getByRole('heading', { name: 'Receipt', exact: true }).boundingBox()
  assert(printed.x > heading.x + 300, 'the buttons are not beside the receipt on a laptop')
  await waiter.screenshot({ path: SHOTS + '10d-receipt-laptop.png' })
  // Opened afresh on another phone, as from the Sales page: it still says what's next.
  const { context: second, page: again } = await fresh(PHONE)
  await again.goto(waiter.url())
  await again.locator('[data-after-paying]').getByRole('button', { name: /is not served yet/ }).waitFor()
  await second.close()
  await waiter.setViewportSize(PHONE.viewport)
  // The kitchen marks it ready: the receipt says so, and it's still there after a refresh.
  psql(`UPDATE tickets SET ready_at = now() WHERE bill_id = '${id}';`)
  await waiter.reload()
  const toTake = next.getByRole('button', { name: /Ada pays first is not served yet.*ready to take/ })
  await toTake.waitFor()
  await waiter.screenshot({ path: SHOTS + '10c-receipt-ready-phone.png', fullPage: true })
  await toTake.click()
  psql(`UPDATE tickets SET ready_at = NULL WHERE bill_id = '${id}';`)
  await waiter.locator('[data-paid-to-serve]').waitFor()
  await waiter.goBack()
  await next.getByRole('button', { name: 'Next sale' }).click()
  await waiter.waitForURL(/till=bills/)
  const row = waiter.locator('[data-bill="Ada pays first"]')
  await row.getByText('Paid · not served yet').waitFor({ timeout: 30000 })
  await row.scrollIntoViewIfNeeded()
  await waiter.screenshot({ path: SHOTS + '11-paid-tab-phone.png' })
  await row.click()
  await waiter.locator('[data-paid-to-serve]').waitFor()
  assert((await waiter.getByRole('button', { name: 'Take Mango off' }).count()) === 0, 'a paid item can be taken off')
  assert((await waiter.getByRole('button', { name: /^Cash/ }).count()) === 0, 'a paid tab asks for payment')
  await waiter.screenshot({ path: SHOTS + '12-paid-bill-phone.png' })
  // They order one more: a new tab, and the paid one is a tap away from it.
  await waiter.getByRole('list', { name: 'Tap to add' }).getByRole('button', { name: /^Add Apple/ }).click()
  await waiter.getByRole('button', { name: /^Send 1 item/ }).click()
  await waiter.getByRole('button', { name: 'An earlier tab is paid, not served yet' }).click()
  await waiter.getByRole('button', { name: 'All served', exact: true }).click()
  // A mistaken tap: Undo puts it back, paid and not served; the same inside quick mode, which covers the toasts.
  await waiter.getByText('Ada pays first served.').waitFor()
  await waiter.screenshot({ path: SHOTS + '12b-served-undo-phone.png' })
  await waiter.getByRole('button', { name: 'Undo' }).click()
  await waiter.getByText('Undone · Ada pays first is not served yet').waitFor()
  const paidRow = row.filter({ hasText: 'Paid · not served yet' })
  await paidRow.waitFor()
  await waiter.goto(`${UI}/app/quick?mode=bills&id=${id}`)
  await waiter.getByRole('button', { name: 'All served', exact: true }).click()
  await waiter.locator('[data-just-served]').getByText('Ada pays first served.').waitFor()
  await waiter.screenshot({ path: SHOTS + '12c-served-undo-quick.png' })
  await waiter.locator('[data-just-served]').getByRole('button', { name: 'Undo' }).click()
  await paidRow.waitFor()
  await waiter.goto(`${UI}/app/sell/bill?id=${id}`)
  await waiter.getByRole('button', { name: 'All served', exact: true }).click()
  await waiter.getByText('Ada pays first served.').waitFor()
  await waiter.getByRole('list', { name: 'Open tabs' }).waitFor()
  assert((await row.count()) === 1, 'only the new tab should be left')
  assert((await row.getByText('Paid').count()) === 0, 'the served tab is still listed')
  await other.close()
})

await check('a table paid first stays taken until it is served, and new guests can still have a bill', async () => {
  await api(`/api/branches/${bar.branchId}/tables`, { token: bar.token, method: 'POST', body: { count: 2 } })
  const { context: other, page: waiter } = await fresh(PHONE)
  await waiter.goto(`${UI}/app/sell?till=tables`)
  const first = waiter.locator('[data-table-state]').first()
  await first.click()
  await waiter.getByRole('list', { name: 'Tap to add' }).getByRole('button', { name: /^Add Mango/ }).click()
  await waiter.getByRole('button', { name: /^Send 1 item/ }).click()
  await waiter.getByRole('button', { name: /^Cash/ }).click()
  await waiter.getByText('Table 1 paid. It stays on Tables until it’s served.').waitFor()
  await waiter.goto(`${UI}/app/sell?till=tables`)
  await first.getByText('Not served yet').waitFor({ timeout: 30000 })
  await waiter.screenshot({ path: SHOTS + '13-paid-table-phone.png' })
  await first.click()
  await waiter.getByText('Anything you add now starts a new bill.').waitFor()
  await waiter.getByRole('button', { name: 'All served', exact: true }).click()
  await waiter.getByRole('list', { name: 'Tables' }).waitFor()
  await waiter.locator('[data-table-state="free"]').nth(1).waitFor()
  await other.close()
  psql(`DELETE FROM bills WHERE table_id IN (SELECT id FROM branch_tables WHERE branch_id = '${bar.branchId}'); DELETE FROM branch_tables WHERE branch_id = '${bar.branchId}';`)
})

await check('a branch with tables: Tables, Bills and Counter side by side; Tables is only the tables', async () => {
  const added = await api(`/api/branches/${bar.branchId}/tables`, { token: bar.token, method: 'POST', body: { count: 4 } })
  assert(added.status === 201, `tables: ${added.status} ${JSON.stringify(added.json)}`)
  // A phone that hasn't seen the branch yet: the app keeps its branch list for a minute.
  const { context: other, page: waiter } = await fresh(PHONE)
  await waiter.goto(`${UI}/app/sell?till=tables`)
  await waiter.getByRole('tablist', { name: 'Tables, tabs or counter' }).waitFor({ timeout: 30000 })
  await waiter.getByRole('list', { name: 'Tables' }).waitFor()
  assert((await waiter.getByText('Bills for a name').count()) === 0, 'bills for a name still under the tables')
  assert((await waiter.getByRole('list', { name: 'Open tabs' }).count()) === 0, 'name bills on Tables')
  await waiter.screenshot({ path: SHOTS + '8-tables-phone.png' })
  // In a table's bill, the trail says where you are, and its first part goes back.
  await waiter.locator('[data-table-state]').first().click()
  const trail = waiter.getByRole('navigation', { name: 'Where you are' })
  await trail.getByRole('heading', { name: '1' }).waitFor()
  await waiter.screenshot({ path: SHOTS + '8b-table-bill-phone.png' })
  await trail.getByRole('button', { name: 'Tables' }).click()
  await waiter.getByRole('list', { name: 'Tables' }).waitFor()
  await waiter.getByRole('tab', { name: /^Tabs · / }).click()
  await waiter.getByRole('list', { name: 'Open tabs' }).waitFor()
  assert((await waiter.getByRole('list', { name: 'Tables' }).count()) === 0, 'tables on Bills')
  await other.close()
})

await check('Settings has the Tabs (pay later) switch; off, a branch with no tables is the counter', async () => {
  // Back to no tables, so the switch decides.
  psql(`DELETE FROM branch_tables WHERE branch_id = '${bar.branchId}';`)
  await page.goto(`${UI}/app/settings`)
  const toggle = page.getByRole('switch', { name: 'Tabs (pay later)' })
  await toggle.waitFor({ timeout: 30000 })
  assert((await toggle.getAttribute('aria-checked')) === 'true', 'switch not on')
  await toggle.scrollIntoViewIfNeeded()
  await page.screenshot({ path: SHOTS + '9-switch-phone.png' })
  await toggle.click()
  for (let i = 0; i < 40; i++) {
    if (['f', 'false'].includes(psql(`SELECT keeps_bills FROM clients WHERE slug = '${bar.companyId}';`))) break
    await page.waitForTimeout(250)
  }
  assert(['f', 'false'].includes(psql(`SELECT keeps_bills FROM clients WHERE slug = '${bar.companyId}';`)), 'still on')
  await page.goto(`${UI}/app/sell`)
  await page.getByRole('heading', { name: 'Record a sale' }).first().waitFor({ timeout: 30000 })
  await page.waitForTimeout(1000)
  assert((await page.getByRole('tablist').count()) === 0, 'Tabs still offered with the switch off')
})

await check('a shop that never turned Bills on has the counter only', async () => {
  const corner = await shop('Corner', { bills: false })
  await corner.page.goto(`${UI}/app/sell`)
  await corner.page.getByRole('heading', { name: 'Record a sale' }).first().waitFor({ timeout: 30000 })
  await corner.page.waitForTimeout(1000)
  assert((await corner.page.getByRole('tablist').count()) === 0, 'Tabs offered with the switch off')
  await corner.context.close()
})

await browser.close()
const failed = results.filter((r) => r[0] === 'FAIL')
console.log(`\n${results.length - failed.length}/${results.length} passed`)
process.exit(failed.length ? 1 : 0)
