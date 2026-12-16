// Set-up after signup (SIGNUP_SETUP_PLAN.md step 3, mock-up BcZVd4mV1XPasg81kDz89V), against the production preview
// (4173) and the real API (8081): Create account lands on three steps you can skip; "Finish later" leaves
// "Finish setting up" on the checklist; "Start with these" makes the branches, their areas and the switches at once; a
// skipped last step leaves "Choose what you use"; a company from before set-up never sees it.
import { chromium } from 'playwright'
import { execSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { API, UI, launchOptions, psqlCommand, shotsPrefix } from '../config.mjs'

const psql = (sql) => execSync(psqlCommand, { input: sql }).toString().trim()
const SHOTS = shotsPrefix('setup')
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

/** A company signed up through the API, and a phone or laptop signed in as its owner. */
async function signedUp(label, view = PHONE) {
  const unique = randomUUID().slice(0, 6)
  const owner = (
    await api('/api/clients/signup', {
      method: 'POST',
      body: { name: `E2E Setup ${label} ${unique}`, adminEmail: `setup-${unique}@example.com`, password: PASSWORD },
    })
  ).json
  const companyId = owner.user.clientIdentifier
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
  return { companyId, context, page: await context.newPage() }
}

const areasOf = (companyId) =>
  psql(`SELECT string_agg(b.name || ': ' || (SELECT string_agg(a.name, ', ' ORDER BY a.sort_order) FROM areas a WHERE a.branch_id = b.id AND a.is_active), ' | ' ORDER BY b.is_default DESC, b.created_at)
        FROM branches b JOIN clients c ON c.id = b.client_id WHERE c.slug = '${companyId}';`)
const company = (companyId, columns) =>
  psql(`SELECT ${columns} FROM clients WHERE slug = '${companyId}';`)

// ------------------------------------------------------------------ a restaurant with two branches, from the signup form

const unique = randomUUID().slice(0, 6)
const RESTAURANT = `E2E Setup Kitchen ${unique}`
const phone = await browser.newContext(PHONE)
const page = await phone.newPage()
let restaurantId = ''

await check('Create account lands on step 1 of 3; Next waits for a kind', async () => {
  await page.goto(`${UI}/signup`)
  await page.getByLabel('Business name').fill(RESTAURANT)
  await page.getByLabel('Email').fill(`setup-kitchen-${unique}@example.com`)
  await page.getByLabel('WhatsApp number').fill(`0805${Math.floor(1_000_000 + Math.random() * 8_999_999)}`)
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD)
  await page.getByRole('button', { name: 'Create account' }).click()
  await page.waitForURL(`${UI}/app/setup`, { timeout: 30000 })
  await page.getByRole('heading', { name: 'What kind of business is it?' }).waitFor()
  await page.getByText('Step 1 of 3').waitFor()
  assert(await page.getByRole('button', { name: 'Next' }).isDisabled(), 'Next works with no kind picked')
  restaurantId = psql(`SELECT slug FROM clients WHERE name = '${RESTAURANT}';`)
  assert(company(restaurantId, 'setup_step') === '1', 'set-up not at step 1')
  await page.screenshot({ path: SHOTS + '1-step1-phone.png', fullPage: true })
  await page.getByRole('button', { name: /Restaurant, hotel or bar/ }).click()
  assert((await page.getByRole('button', { name: /Restaurant, hotel or bar/ }).getAttribute('aria-pressed')) === 'true', 'card not picked')
  await page.screenshot({ path: SHOTS + '2-step1-picked-phone.png', fullPage: true })
  await page.getByRole('button', { name: 'Next' }).click()
  await page.getByRole('heading', { name: 'How many branches do you have?' }).waitFor()
})

await check('step 2: More than one asks the names, Head Office first; a missing name is said in place', async () => {
  await page.getByText('Step 2 of 3').waitFor()
  await page.screenshot({ path: SHOTS + '3-step2-one-phone.png', fullPage: true })
  await page.getByRole('button', { name: 'More than one' }).click()
  assert((await page.getByLabel('Branch 1', { exact: true }).inputValue()) === 'Head Office', 'Branch 1 is not Head Office')
  await page.getByRole('button', { name: 'Next' }).click()
  await page.getByText('Give each branch a name, or pick One.').waitFor()
  await page.getByLabel('Branch 2', { exact: true }).fill('Yaba')
  await page.getByRole('button', { name: 'Add another branch' }).click()
  await page.getByLabel('Branch 3', { exact: true }).fill('Ikeja')
  await page.screenshot({ path: SHOTS + '4-step2-names-phone.png', fullPage: true })
  await page.getByRole('button', { name: 'Remove branch 3' }).click()
  assert((await page.getByLabel('Branch 3', { exact: true }).count()) === 0, 'branch 3 still there')
  await page.getByRole('button', { name: 'Next' }).click()
  await page.getByRole('heading', { name: 'You’re all set.' }).waitFor()
})

await check("step 3 starts with what restaurants use; Tables and Tabs side by side; branch prices only with two branches", async () => {
  await page.getByText(/Switched on, from what restaurants, hotels and bars usually use/).waitFor()
  // The summary: names of what's on, tags for the rest, Start (owner, 2026-12-16).
  const summary = (await page.getByRole('list', { name: 'Switched on' }).innerText()).split('\n').map((t) => t.trim()).filter(Boolean)
  for (const name of ['Record sales', 'Areas', 'Sell things you make', 'Tables', 'Tabs (pay later)', 'Kitchen and bar tickets', 'Charges and taxes']) {
    assert(summary.includes(name), `${name} not in the summary: ${summary}`)
  }
  assert(!summary.includes('Share products') && !summary.includes('Groups'), `restaurant summary: ${summary}`)
  const tags = page.getByRole('list', { name: 'Also in Procure Paddy' })
  await tags.getByText('Stock counts').waitFor()
  assert((await tags.getByText('Deliveries').count()) === 0, 'Deliveries is a tag')
  await page.screenshot({ path: SHOTS + '5-step3-restaurant-phone.png', fullPage: true })
  await tags.getByRole('button', { name: /^\+ \d+ more$/ }).click()
  await page.getByRole('dialog', { name: 'What’s on' }).waitFor()
  const on = async (name) => (await page.getByRole('switch', { name, exact: true }).getAttribute('aria-checked')) === 'true'
  for (const name of ['Areas', 'Record sales', 'Sell things you make', 'Tables', 'Tabs (pay later)', 'Kitchen and bar tickets', 'Charges and taxes']) {
    assert(await on(name), `${name} is off`)
  }
  assert(!(await on('Count cash at open and close')), 'Count cash is on')
  assert(!(await on('Different prices at each branch')), 'Different prices is on')
  assert(!(await on('Share products')) && !(await on('Groups')), 'Share products or Groups on for a restaurant')
  await page.getByText(/Store, Kitchen and Bar kept apart/).waitFor()
  await page.screenshot({ path: SHOTS + '5b-step3-change-phone.png', fullPage: true })
  // Tabs off leaves Tables as it was: neither sits under the other.
  await page.getByRole('switch', { name: 'Tabs (pay later)', exact: true }).click()
  assert(await on('Tables'), 'Tables went off with Tabs')
  await page.getByRole('switch', { name: 'Tabs (pay later)', exact: true }).click()
  await page.getByRole('switch', { name: 'Count cash at open and close', exact: true }).click()
  // Without Record sales, the things that come with it are off and can't be switched on.
  await page.getByRole('switch', { name: 'Record sales', exact: true }).click()
  assert(await page.getByRole('switch', { name: 'Sell things you make', exact: true }).isDisabled(), 'Sell things you make still on')
  await page.screenshot({ path: SHOTS + '6-step3-no-sales-phone.png', fullPage: true })
  await page.getByRole('switch', { name: 'Record sales', exact: true }).click()
  assert(await on('Count cash at open and close'), 'Count cash forgot it was switched on')
  await page.getByRole('button', { name: 'Done' }).click()
  await page.getByRole('dialog', { name: 'What’s on' }).waitFor({ state: 'detached' })
  await page.getByRole('list', { name: 'Switched on' }).getByText('Count cash at open and close').waitFor()
})

await check('Back keeps the names; Finish later keeps every answer and changes nothing yet', async () => {
  await page.getByRole('button', { name: 'Back' }).click()
  await page.getByRole('heading', { name: 'How many branches do you have?' }).waitFor()
  assert((await page.getByLabel('Branch 2', { exact: true }).inputValue()) === 'Yaba', 'Yaba forgotten')
  await page.getByRole('button', { name: 'Next' }).click()
  await page.getByRole('heading', { name: 'You’re all set.' }).waitFor()
  await page.getByRole('button', { name: 'Finish later' }).click()
  await page.waitForURL(`${UI}/app`)
  assert(psql(`SELECT count(*) FROM branches b JOIN clients c ON c.id = b.client_id WHERE c.slug = '${restaurantId}';`) === '1', 'a branch made before Finish')
  const checklist = page.getByRole('region', { name: 'Set up your company' })
  await checklist.getByRole('heading', { name: /^Finish setting up/ }).waitFor({ timeout: 20000 })
  await checklist.getByText("You stopped at step 3 of 3, what you'll use. It takes a minute.").waitFor()
  assert((await page.locator('[data-stock-use-question]').count()) === 0, 'the old stock question is still asked')
  await page.screenshot({ path: SHOTS + '7-checklist-finish-later-phone.png', fullPage: true })
})

await check('Continue reopens step 3 as it was left; Start with these makes the branches, areas and switches', async () => {
  await page.getByRole('link', { name: 'Continue' }).click()
  await page.getByRole('heading', { name: 'You’re all set.' }).waitFor()
  await page.getByRole('list', { name: 'Switched on' }).getByText('Count cash at open and close').waitFor()
  await page.getByRole('button', { name: 'Change what’s on' }).click()
  assert((await page.getByRole('switch', { name: 'Count cash at open and close', exact: true }).getAttribute('aria-checked')) === 'true', 'Count cash forgotten')
  await page.getByRole('switch', { name: 'Different prices at each branch', exact: true }).click()
  await page.getByRole('button', { name: 'Done' }).click()
  await page.getByRole('button', { name: 'Start', exact: true }).click()
  await page.waitForURL(`${UI}/app`, { timeout: 30000 })
  // Two branches now: the phone asks where it is, once, as for any company with branches.
  await page.getByRole('heading', { name: 'Which branch are you at?' }).waitFor({ timeout: 20000 })
  await page.screenshot({ path: SHOTS + '7b-which-branch-phone.png' })
  await page.getByRole('radio', { name: 'Head Office' }).check()
  await page.getByRole('button', { name: 'Continue' }).click()
  await page.getByRole('heading', { name: 'Which branch are you at?' }).waitFor({ state: 'detached' })
  const areas = areasOf(restaurantId)
  assert(areas === 'Head Office: Store, Kitchen, Bar | Yaba: Store, Kitchen, Bar', areas)
  const flags = company(restaurantId, "business_kind || ' ' || sells_stock || ' ' || sells_made_here || ' ' || counts_cash || ' ' || branch_prices || ' ' || charges_wanted || ' ' || setup_step")
  assert(flags === 'RESTAURANT true true true true true 4', flags)
  const checklist = page.getByRole('region', { name: 'Set up your company' })
  await checklist.getByRole('heading', { name: /^Set your charges and taxes/ }).waitFor({ timeout: 20000 })
  assert((await checklist.getByRole('heading', { name: /^Finish setting up/ }).count()) === 0, 'Finish setting up still shown')
  await page.screenshot({ path: SHOTS + '8-checklist-charges-phone.png', fullPage: true })
  await page.goto(`${UI}/app/setup`)
  await page.waitForURL(`${UI}/app`)
})

await check('Set rates opens the main branch, where its charges are set', async () => {
  await page.getByRole('link', { name: 'Set rates' }).click()
  await page.waitForURL(/\/app\/company\/branches\/[^/]+\?tab=selling/)
  await page.getByRole('heading', { name: 'Head Office', level: 1 }).waitFor()
  await page.screenshot({ path: SHOTS + '9-set-rates-phone.png', fullPage: true })
})
await phone.close()

// ------------------------------------------------------------------ on a laptop

await check('on a laptop: the same steps, as a narrow column', async () => {
  const { context, page: laptop } = await signedUp('Laptop', LAPTOP)
  await laptop.goto(`${UI}/app/setup`)
  await laptop.getByRole('heading', { name: 'What kind of business is it?' }).waitFor()
  await laptop.getByRole('button', { name: /Shop, supermarket or other business/ }).click()
  await laptop.screenshot({ path: SHOTS + '10-step1-laptop.png' })
  await laptop.getByRole('button', { name: 'Next' }).click()
  await laptop.getByRole('button', { name: 'More than one' }).click()
  await laptop.getByLabel('Branch 2', { exact: true }).fill('Warehouse')
  await laptop.screenshot({ path: SHOTS + '11-step2-laptop.png' })
  await laptop.getByRole('button', { name: 'Next' }).click()
  await laptop.getByText(/Switched on, from what shops and supermarkets usually use/).waitFor()
  // Shops start with Share products on; Groups stays off (owner, 2026-12-16).
  await laptop.getByRole('list', { name: 'Switched on' }).getByText('Share products').waitFor()
  assert((await laptop.getByRole('list', { name: 'Switched on' }).getByText('Groups').count()) === 0, 'Groups on for a shop')
  await laptop.screenshot({ path: SHOTS + '12-step3-shop-laptop.png', fullPage: true })
  await context.close()
})

// ------------------------------------------------------------------ a shop that skips; skipping everything; an older company

await check('a shop that skips its branches and the last step gets stock only, and "Choose what you use"', async () => {
  const { companyId, context, page: shop } = await signedUp('Shop')
  await shop.goto(`${UI}/app/setup`)
  await shop.getByRole('button', { name: /Shop, supermarket or other business/ }).click()
  await shop.getByRole('button', { name: 'Next' }).click()
  await shop.getByRole('button', { name: 'Skip this step' }).click()
  await shop.getByRole('heading', { name: 'You’re all set.' }).waitFor()
  await shop.getByRole('button', { name: 'Skip this step' }).click()
  await shop.waitForURL(`${UI}/app`, { timeout: 30000 })
  const areas = areasOf(companyId)
  assert(areas === 'Head Office: Store, Shop floor', areas)
  const flags = company(companyId, "business_kind || ' ' || sells_stock || ' ' || features_unchosen")
  assert(flags === 'SHOP false true', flags)
  const checklist = shop.getByRole('region', { name: 'Set up your company' })
  await checklist.getByRole('heading', { name: /^Choose what you use/ }).waitFor({ timeout: 20000 })
  await shop.screenshot({ path: SHOTS + '13-checklist-choose-phone.png', fullPage: true })
  await checklist.getByRole('button', { name: 'Choose' }).click()
  await shop.waitForURL(`${UI}/app/settings`)
  await shop.getByRole('heading', { name: 'What you use' }).waitFor()
  await shop.goto(`${UI}/app`)
  await shop.getByRole('region', { name: 'Set up your company' }).waitFor({ timeout: 20000 })
  assert((await shop.getByRole('heading', { name: /^Choose what you use/ }).count()) === 0, 'still asked to choose')
  await context.close()
})

await check('skipping every step leaves the company as signup made it, with Areas', async () => {
  const { companyId, context, page: skip } = await signedUp('Skip')
  await skip.goto(`${UI}/app/setup`)
  await skip.getByRole('button', { name: 'Skip this step' }).click()
  await skip.getByText('Step 2 of 3').waitFor()
  await skip.getByRole('button', { name: 'Skip this step' }).click()
  await skip.getByText('Step 3 of 3').waitFor()
  await skip.getByText('Switched on, the basics:', { exact: true }).waitFor()
  await skip.getByRole('button', { name: 'Skip this step' }).click()
  await skip.waitForURL(`${UI}/app`, { timeout: 30000 })
  const flags = company(companyId, "coalesce(business_kind, 'none') || ' ' || sells_stock || ' ' || setup_step")
  assert(flags === 'none false 4', flags)
  await context.close()
})

await check('a company from before set-up never sees it', async () => {
  const { companyId, context, page: old } = await signedUp('Old')
  psql(`UPDATE clients SET setup_step = NULL WHERE slug = '${companyId}';`)
  await old.goto(`${UI}/app/setup`)
  await old.waitForURL(`${UI}/app`)
  await old.getByRole('region', { name: 'Set up your company' }).waitFor({ timeout: 20000 })
  assert((await old.getByRole('heading', { name: /^Finish setting up/ }).count()) === 0, 'set-up offered')
  await context.close()
})

await browser.close()
const failed = results.filter((r) => r[0] === 'FAIL')
console.log(`\n${results.length - failed.length}/${results.length} passed`)
process.exit(failed.length ? 1 : 0)
