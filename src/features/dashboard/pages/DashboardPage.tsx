import { useState, type ReactNode } from 'react'
import { Plus, ShoppingCart } from 'lucide-react'
import { Link } from 'react-router-dom'
import { PERMISSIONS } from '@/auth/permissions'
import { useAuth } from '@/auth/useAuth'
import { buttonClassName } from '@/components/Button'
import { defaultDateRange, todayRange, type DateRange } from '@/components/analytics/dateRange'
import { BranchTable } from '@/features/branches/BranchTable'
import { useRecordsHere } from '@/features/branches/useRecordsHere'
import { useOptionalWorkingBranch } from '@/features/branches/useWorkingBranch'
import { useCatalogList, useCatalogState } from '@/features/catalog/useCatalog'
import { DashboardAnalytics } from '@/features/dashboard/components/DashboardAnalytics'
import { NeedsYouToday } from '@/features/dashboard/components/NeedsYouToday'
import { ProfitCard } from '@/features/dashboard/components/ProfitCard'
import { SalesCard } from '@/features/dashboard/components/SalesCard'
import { StockCard } from '@/features/dashboard/components/StockCard'
import { MostUsedCard, SpentCard, StockInOutCard, useStockUse } from '@/features/dashboard/components/StockUseCards'
import { TopSellersCard } from '@/features/dashboard/components/TopSellersCard'
import { useExpenseReport } from '@/features/expenses/useExpenseReport'
import { SetupChecklist } from '@/features/onboarding/SetupChecklist'
import { useSalesPace } from '@/features/selling/sales/useSalesPace'
import { useSellingPolicy } from '@/features/selling/useSellingPolicy'
import { VendorDashboardPage } from '@/features/vendor/pages/VendorDashboardPage'
import { useMediaQuery } from '@/hooks/useMediaQuery'

/**
 * `/app` — the workspace home, which is a different screen depending on what kind of account
 * is looking at it.
 *
 * A VENDOR gets the seller's dashboard: who is waiting on them, what they are owed, what has
 * run out, which listings are stuck in review. Everything below this branch is a BUYER's
 * dashboard — stock movements into their own store, what they spent — and none of those
 * questions have an answer for an account that cannot place an order. Showing a seller a
 * screen about buying is the clearest possible signal that the app has not noticed what they
 * are.
 *
 * `isVendor` and not `isSeller` on purpose. ProcurePal sells too, but it also buys and runs
 * its own inventory through this app, so the ordinary dashboard is genuinely its dashboard —
 * its selling figures live on `/app/selling/analytics`, which it also reaches. This is the one
 * place in the whole feature where the vendor/seller distinction goes the other way, which is
 * why it is stated here rather than left to the reader.
 *
 * Not a route swap in the router: `/app` is one route with one meaning ("home"), and giving it
 * two paths would mean every link, redirect and bookmark in the app having to know which one
 * the current account gets.
 */
export function DashboardPage() {
  const { isVendor } = useAuth()
  return isVendor ? <VendorDashboardPage /> : <CompanyDashboard />
}

/**
 * The company's home (owner, 2027-01-01): how the business is doing, what needs someone's hands, how the stock stands.
 * A company that records sales leads with them and its profit; one that doesn't, with what came in and was used.
 *
 * Every card is for the people who may see what is on it, and asks the server for nothing otherwise:
 * - money - sales, profit, spending, what stock cost, the branch table: VIEW_ANALYTICS;
 * - how the stock stands: VIEW_PRODUCTS, as counts with no money;
 * - Needs you today: each line by its own permission.
 * A card's link to another page only shows to someone that page opens for. The server refuses the rest on its own.
 */
function CompanyDashboard() {
  const { user } = useAuth()
  const has = (code: string) => user?.type === 'tenant' && user.permissions.includes(code)
  const seesMoney = has(PERMISSIONS.VIEW_ANALYTICS)
  const seesProducts = has(PERMISSIONS.VIEW_PRODUCTS)
  const seesMovements = has(PERMISSIONS.MANAGE_INVENTORY)
  const recordsExpenses = has(PERMISSIONS.RECORD_EXPENSES)
  const { recordsSales, loaded } = useSellingPolicy()
  const branch = useOptionalWorkingBranch()
  const recordsHere = useRecordsHere()
  const everyBranch = (branch?.isMultiBranch ?? false) && (branch?.isAll ?? false)
  const sells = recordsSales && has(PERMISSIONS.STOCK_OUT)
  const isWide = useMediaQuery('(min-width: 1280px)')

  // The leading card's dates. Today, this week and this month are its own; any other dates picked there are every money
  // card's, each saying so (owner, 2027-01-02). What needs someone and how the stock stands are always now.
  const [salesDates, setSalesDates] = useState<DateRange>(todayRange)
  const [stockDates, setStockDates] = useState<DateRange>(defaultDateRange)
  const picked = ['today', 'thisWeek', 'thisMonth'].includes(salesDates.preset) ? null : salesDates
  const moneyDates = recordsSales ? (picked ?? defaultDateRange()) : stockDates
  const pace = useSalesPace(salesDates, seesMoney && loaded && recordsSales)
  const use = useStockUse(stockDates, seesMoney && loaded && !recordsSales)
  const expenses = useExpenseReport(moneyDates, seesMoney && loaded)

  const catalog = useCatalogState()
  const onDevice = catalog.phase === 'ready'
  const list = useCatalogList(
    { search: '', status: 'active', categoryId: '', stockStatus: 'all', sort: { field: 'name', direction: 'asc' } },
    seesProducts && onDevice,
  )
  const counts = onDevice && list.ready ? list.counts : null

  const main = !seesMoney || !loaded ? null : recordsSales ? <SalesCard range={salesDates} onRange={setSalesDates} pace={pace} /> : <StockInOutCard use={use} seesMovements={seesMovements} range={stockDates} onRange={setStockDates} />
  const money = !seesMoney || !loaded ? null : recordsSales ? <ProfitCard report={expenses.data} error={expenses.error} range={moneyDates} /> : <SpentCard use={use} report={expenses.data} range={moneyDates} />
  const top = !seesMoney || !loaded ? null : recordsSales ? <TopSellersCard picked={picked} /> : <MostUsedCard use={use} seesMovements={seesMovements} range={stockDates} />
  const needs = (
    <NeedsYouToday
      canStockIn={recordsHere && has(PERMISSIONS.STOCK_IN)}
      canReceive={recordsHere && seesMovements}
      seesProducts={seesProducts}
      sells={sells}
      seesTills={seesMoney && recordsSales}
      recordsExpenses={recordsExpenses}
    />
  )
  const stock = seesProducts ? <StockCard counts={counts} seesMoney={seesMoney} seesMovements={seesMovements} /> : null

  // When the leading figures were true, and that they are the saved copy when there is no network.
  const leading = recordsSales ? pace : use
  const asOf =
    main && leading.updatedAt != null
      ? `${leading.showingSaved ? 'Offline · ' : ''}as of ${new Date(leading.updatedAt).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`
      : null
  const button = !loaded || everyBranch || !recordsHere ? null : recordsSales ? (
    sells && (
      <Link to="/app/sell" className={buttonClassName('action', 'min-h-11')}>
        <ShoppingCart className="h-4 w-4" aria-hidden="true" />
        Record a sale
      </Link>
    )
  ) : (
    has(PERMISSIONS.STOCK_IN) && (
      <Link to="/app/quick?mode=in" className={buttonClassName('action', 'min-h-11')}>
        <Plus className="h-4 w-4" aria-hidden="true" />
        Stock in
      </Link>
    )
  )

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold text-neutral-900 lg:text-2xl">Dashboard</h1>
          <p className="text-sm text-neutral-500">
            {new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}
            {asOf && <span data-as-of> · {asOf}</span>}
          </p>
        </div>
        {button}
      </div>

      <SetupChecklist />

      {everyBranch && seesMoney ? (
        <>
          <Columns wide={isWide} left={main} right={needs} />
          <BranchTable />
          <div className="grid items-start gap-5 md:grid-cols-2 xl:grid-cols-3">
            {money}
            {top}
            {stock}
          </div>
        </>
      ) : !isWide ? (
        <>
          {main}
          {needs}
          {(money || top) && (
            <div className="grid items-start gap-5 md:grid-cols-2">
              {money}
              {top}
            </div>
          )}
          {stock}
        </>
      ) : main ? (
        <Columns
          wide
          left={
            <>
              {main}
              <div className="grid items-start gap-5 lg:grid-cols-2">
                {money}
                {top}
              </div>
            </>
          }
          right={
            <>
              {needs}
              {stock}
            </>
          }
        />
      ) : (
        <Columns wide left={needs} right={stock} />
      )}

      {/* The stock charts live on Stock movements now. Someone who sees the figures but can't open that page (the
          Finance Officer) keeps them here. */}
      {seesMoney && !seesMovements && <DashboardAnalytics />}

      {!seesMoney && !seesProducts && !recordsExpenses && !sells && (
        <p className="text-sm text-neutral-600">What you can do is in the menu.</p>
      )}
    </div>
  )
}

function Columns({ wide, left, right }: { wide: boolean; left: ReactNode; right: ReactNode }) {
  return (
    <div className={wide ? 'grid grid-cols-[minmax(0,3fr)_minmax(0,2fr)] items-start gap-5' : 'flex flex-col gap-5'}>
      <div className="flex min-w-0 flex-col gap-5">{left}</div>
      <div className="flex min-w-0 flex-col gap-5">{right}</div>
    </div>
  )
}
