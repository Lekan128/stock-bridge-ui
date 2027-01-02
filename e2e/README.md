# End-to-end suites

Plain Node scripts that drive a real Chromium against a **production build** of this app and the
**real API**. They exist to prove the offline-first promises (`INVENTORY_OFFLINE_AND_CHARACTER_PLAN.md`,
Phase H): nothing recorded on a phone is ever lost, the app opens with no signal, and the numbers
the plan sets are met. Each suite signs up its own company, so they can run against a shared
database and in any order.

## Running them

You need three things running:

1. **Postgres**, from the API repo: `docker compose up -d` (container `stock-bridge-postgres`).
2. **The API on 8081**, from `stock-bridge-api`, with JDK 25:

   ```sh
   FRONTEND_ORIGIN='http://localhost:4173' ./mvnw spring-boot:run \
     -Dspring-boot.run.profiles=local -Dspring-boot.run.arguments=--server.port=8081
   ```

3. **A production build on 4173**, from this repo. Not `npm run dev`: the service worker, the
   precache and code splitting only exist in a build.

   ```sh
   VITE_API_BASE_URL=http://localhost:8081 VITE_MARKETPLACE_OPEN=true npm run build
   npx vite preview --port 4173
   ```

Then:

```sh
npm run e2e                     # every suite, in order, with a summary
npm run e2e -- chaos metrics    # just these
node e2e/suites/chaos.e2e.mjs   # one suite on its own
```

A browser: `npx playwright install chromium`. If that download is blocked, any headless Chromium
already in the Playwright cache is used, or point `E2E_CHROMIUM` at one.

Screenshots — the ones suites take on purpose, and one per page whenever a check fails — land in
`e2e/shots/` (git-ignored).

## Settings

| Variable | Default | |
|---|---|---|
| `E2E_API` | `http://localhost:8081` | the API |
| `E2E_UI` | `http://localhost:4173` | the preview build |
| `E2E_CHROMIUM` | Playwright's own | a Chromium binary |
| `E2E_PSQL` | `docker exec -i stock-bridge-postgres psql …` | used to seed large catalogues fast |
| `E2E_SCALE=1` | off | adds the 100,000-product run to `catalog` (a few minutes) |
| `NET=3g` | off | `metrics` on Chrome's Fast 3G as well as a 4× slower CPU |
| `A11Y_REPORT=1` | off | `a11y` prints axe findings without failing |

## The suites

| Suite | What it proves |
|---|---|
| `urgent-fixes` | The session survives an unreachable server at startup; only a refused refresh logs out. |
| `pwa-shell` | Installable; opens offline straight into the workspace; updates wait for the user. |
| `landing` | Builds the page both ways. Founding offer: real HTML with FAQ markup and working links, under 70 KB of JavaScript, live counts, the stamp, the two-field form booking a setup (cleaned up after), the sticky phone button, axe clean. Early access: title, canonical and JSON-LD, hydrates cleanly, old marketplace addresses keep their query strings, an installed app still gets the real page. Leaves the early-access build in place. |
| `lost-refresh` | A token refresh whose reply is lost doesn't log the user out (D7). |
| `two-tabs` | Two companies in two tabs of one browser: a tab whose session changes underneath it (another tab signed in) starts again as the new account instead of syncing its products into the old company's list and cache. |
| `data-layer` | Screens open from the saved copy, marked as such, and refresh behind it. |
| `catalog` | The on-device catalogue: search and filters offline, deletes, logout wipes it; at 100k, sync time, search latency, rows rendered, memory. |
| `outbox` | Stock writes offline are kept, ordered, sent once (Idempotency-Key), and reconciled. |
| `drafts` | Half-filled forms survive a closed tab, and are cleared when finished. |
| `sync-centre` | The pill and the centre: what is waiting, what was sent, what needs you. |
| `foundation` | Buttons, sheets, stock figures, stamps, toasts with Undo. |
| `inventory` | The list: one bar, quick +/−, keys, phone selection. |
| `product` | The product page, its ledger, pending rows. |
| `sheets` | Stock in / out / count sheets and the receipt. |
| `quick` | Quick mode: scan, keypad, stamp, offline, Undo. |
| `reasons` | The optional stock-out reason: no extra clicks when unused, the sheet chip and its open list (axe), offline, quick mode's sticky reason, the movements filter. |
| `selling` | The selling switch (and that "off" looks exactly as before), the first-week answer, the Sold offer, prices typed per carton through form, page, history and list, the price filter, the old-price review; axe on the new screens. |
| `sales` | Record a sale: a scanner running a basket, a price changed at the till, one sale id for every line, Undo sale, the unpriced confirm, the basket kept through a reload, a five-item offline sale landing whole, an oversold line refused (online) or in CHECK naming its sale (offline); product-page Sell, quick mode's Sell and till total (no cost in it), the one-time word to staff; axe throughout. |
| `price-sheets` | Selling prices on spreadsheets: a bare "Price" column is asked about and holds the file; a sheet's selling prices offered to an owner who doesn't sell yet; below cost as a grid warning; "Add prices in a sheet" downloads; a delivery that now costs more than the price says so on the receipt and the bulk result; axe on the question and the result. |
| `till-empty` | Record a sale with nothing to tap says why (stock in another area, no prices) with the way to fix each; "Only show products with a price" off shows the area's products and their categories; Top sellers follows the same rules. |
| `expenses` | Expenses and the profit after them (monthly, a year's rent, Other's note, stock sent to Stock in, change, remove, phone width); receipts printed on 58 mm, 80 mm and A4 and read back as PDFs; the device's own size; the setting; Search. |
| `branch-figures` | Sales, Expenses, Stock movements, the dashboard and Inventory show the chosen branch's figures: refreshed, on a device with nothing saved, and after switching branch. |
| `sales-report` | The Sales page against a hand-worked day: today's list, the one gaps sentence, a by-product footer equal to its rows, a leak filter, Fix these → Add price, Cancel sale (struck through, with who), export; the same figures on the dashboard's Sales today, the Movements split and the product page; no Sales nav when selling is off; axe throughout. |
| `dashboard` | Stock, Needs you today, a company that records no sales, offline. |
| `dashboard-access` | Who sees what on the dashboard, Sales, Expenses and Stock movements: owner, finance, storekeeper, cashier, expenses only, no permission; no request the API refuses; "See the breakdown" on a phone. |
| `areas` | Areas inside a branch (STOCK_AREAS_PART_1.md): adding Store/Kitchen/Bar/Housekeeping, the "Store 10 · Kitchen 3" line, sheets asking which area, a stock-out judged against its area, closing, and nothing changing for a company without areas. |
| `surfaces` | Every form that moved into a Sheet (SURFACES_AUDIT.md) opens as a side panel on a laptop and a bottom sheet on a phone, footer on screen, focus inside, Escape closes it; a screenshot of each. Uses the local super admin (`admin` / `changeme`) and the seeded ProcurePal tenant. |
| `chaos` | Zero lost writes with the tab killed; a lost reply recorded once; two phones counting and selling; a permission removed while offline. |
| `metrics` | Taps to record a stock-in, time to first product row cold and warm (targets in the plan). |
| `a11y` | axe on the key screens at phone and laptop size; sheet focus; announcements; 44 px targets in quick mode. |

## Writing one

Copy the shape of an existing suite: `check(name, fn)` records PASS/FAIL and screenshots every
page on failure; the last line prints `N/M passed` (the runner reads it) and the exit code is the
verdict. Seed through the API as the owner of a fresh company; reach for `psql` only for volume.

Wait for what the user would wait for — a heading, a row, a stamp — never a fixed sleep. And wait
for the thing you mean: a heading can be drawn from what the phone already holds before the
request behind it answers, so a check that goes offline next waits for that response and its save
(see `openProduct` in `chaos`).
