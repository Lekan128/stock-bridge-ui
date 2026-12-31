import { PriceSheetPage } from '@/features/selling/PriceSheetPage'
import { BillPage } from '@/features/selling/bills/BillPage'
import { CloseDayPage } from '@/features/selling/sale/CloseDayPage'
import { TicketsPage } from '@/features/selling/tickets/TicketsPage'
import { MoneyOutPage } from '@/features/selling/sale/MoneyOutPage'
import { Suspense, lazy } from 'react'
import { BranchesPage } from '@/features/branches/BranchesPage'
import { BranchPage } from '@/features/branches/BranchPage'
import { RecordingBranchGate } from '@/features/branches/RecordingBranchGate'
import { Navigate, Route, Routes, useLocation, useParams } from 'react-router-dom'
import { PERMISSIONS } from '@/auth/permissions'
import { RedirectIfAuthenticated } from '@/auth/RedirectIfAuthenticated'
import { RedirectIfSuperAdminAuthenticated } from '@/auth/RedirectIfSuperAdminAuthenticated'
import { RequireAuth } from '@/auth/RequireAuth'
import { SETUP_PATH } from '@/utils/redirectTarget'
import { RequirePermission } from '@/auth/RequirePermission'
import { RequirePlatformOwner } from '@/auth/RequirePlatformOwner'
import { RequireSeller } from '@/auth/RequireSeller'
import { RequireSuperAdmin } from '@/auth/RequireSuperAdmin'
import { BootstrappingScreen } from '@/components/BootstrappingScreen'
import { AdminLayout } from '@/layouts/AdminLayout'
import { AppLayout } from '@/layouts/AppLayout'
import { StorefrontLayout } from '@/layouts/StorefrontLayout'
import { ScrollToTop } from '@/routes/ScrollToTop'
import { lazyPage } from '@/routes/lazyPage'
import { MARKETPLACE_BASE } from '@/routes/marketplacePaths'
import { MARKETPLACE_OPEN } from '@/features/storefront/marketplaceLaunch'

// Eager: log in and sign up, the landing page's two doors. They are the first paint for someone
// arriving from it, so they must not wait on a second network round trip.
import { ForgotPasswordPage } from '@/pages/ForgotPasswordPage'
import { LoginPage } from '@/pages/LoginPage'
import { ResetPasswordPage } from '@/pages/ResetPasswordPage'
import { NotFoundPage } from '@/pages/NotFoundPage'
import { SignupPage } from '@/pages/SignupPage'
// Eager for the same reason: `/verify-email` is an entry point clicked from an
// email, by someone with no warm cache and often no session, and making them wait on a second
// round trip for a chunk before anything appears is the wrong trade for a page this small.
import { VerifyEmailPage } from '@/pages/VerifyEmailPage'

/**
 * Everything else is code-split, the marketplace included.
 *
 * The whole app was one 1.2MB chunk, which the storefront paid for on first load even though a
 * browsing visitor touches none of it. The workspace, the ProcurePal admin screens and the super
 * admin panel are all behind a login, and the analytics pages drag in recharts — by far the
 * heaviest dependency — so keeping them out of the entry chunk is most of the win.
 *
 * `lazy()` wants a default export and this codebase exports components by name throughout, hence
 * the `.then(m => ({ default: m.X }))` unwrapping rather than changing every page's export style.
 */
// B1 spike page, only in dev and VITE_DESIGN_PREVIEW builds (see designPreviewConfig.ts).
const DesignSpikePage =
  import.meta.env.DEV || import.meta.env.VITE_DESIGN_PREVIEW === 'true'
    ? lazy(() => import('@/features/designPreview/DesignSpikePage').then((m) => ({ default: m.DesignSpikePage })))
    : null
// The ProcurePal marketplace (now under /marketplace). Lazy since / became the Procurepaddy landing
// page: a marketplace visitor waits for one extra chunk, and nobody else downloads the catalogue.
const StorefrontHomePage = lazy(() =>
  import('@/pages/StorefrontHomePage').then((m) => ({ default: m.StorefrontHomePage })),
)
const StorefrontProductDetailPage = lazy(() =>
  import('@/pages/StorefrontProductDetailPage').then((m) => ({ default: m.StorefrontProductDetailPage })),
)
const CartPage = lazy(() => import('@/pages/CartPage').then((m) => ({ default: m.CartPage })))
const SetupPage = lazy(() => import('@/features/setup/SetupPage').then((m) => ({ default: m.SetupPage })))
const MarketplaceComingSoonPage = lazy(() =>
  import('@/features/storefront/pages/MarketplaceComingSoonPage').then((m) => ({
    default: m.MarketplaceComingSoonPage,
  })),
)
const QuickModePage = lazyPage(() => import('@/features/quick/QuickModePage').then((m) => m.QuickModePage), <BootstrappingScreen />)
const CheckoutPage = lazy(() =>
  import('@/pages/CheckoutPage').then((m) => ({ default: m.CheckoutPage })),
)
const PaymentReturnPage = lazy(() =>
  import('@/pages/PaymentReturnPage').then((m) => ({
    default: m.PaymentReturnPage,
  })),
)
const OrderConfirmationPage = lazy(() =>
  import('@/pages/OrderConfirmationPage').then((m) => ({
    default: m.OrderConfirmationPage,
  })),
)

// The pages a phone opens the app onto, fetched at boot - see lazyPage and preloadRoute below.
const DashboardPage = lazyPage(() => import('@/pages/DashboardPage').then((m) => m.DashboardPage), <BootstrappingScreen />)
const ProductsPage = lazyPage(() => import('@/pages/ProductsPage').then((m) => m.ProductsPage), <BootstrappingScreen />)
const ProductDetailPage = lazyPage(
  () => import('@/pages/ProductDetailPage').then((m) => m.ProductDetailPage),
  <BootstrappingScreen />,
)
const ProductFormPage = lazy(() =>
  import('@/pages/ProductFormPage').then((m) => ({
    default: m.ProductFormPage,
  })),
)
const LowStockProductsPage = lazy(() =>
  import('@/pages/LowStockProductsPage').then((m) => ({
    default: m.LowStockProductsPage,
  })),
)
const StockMovementsPage = lazy(() =>
  import('@/pages/StockMovementsPage').then((m) => ({
    default: m.StockMovementsPage,
  })),
)
const FixProductDetailsPage = lazy(() =>
  import('@/pages/FixProductDetailsPage').then((m) => ({
    default: m.FixProductDetailsPage,
  })),
)
const GroupsPage = lazy(() =>
  import('@/pages/GroupsPage').then((m) => ({
    default: m.GroupsPage,
  })),
)
const ProductSkuSettingsPage = lazy(() =>
  import('@/pages/ProductSkuSettingsPage').then((m) => ({
    default: m.ProductSkuSettingsPage,
  })),
)
// The bulk import pipeline (chooser → upload → review → confirm → result). Five chunks of its
// own rather than one: the review screen carries the grid and is by far the heaviest, and the
// three screens either side of it are reached by users who may never open it.
const ImportChooserPage = lazy(() =>
  import('@/features/imports/pages/ImportChooserPage').then((m) => ({
    default: m.ImportChooserPage,
  })),
)
const ImportUploadPage = lazy(() =>
  import('@/features/imports/pages/ImportUploadPage').then((m) => ({
    default: m.ImportUploadPage,
  })),
)
const ImportReviewPage = lazy(() =>
  import('@/features/imports/pages/ImportReviewPage').then((m) => ({
    default: m.ImportReviewPage,
  })),
)
const ImportConfirmPage = lazy(() =>
  import('@/features/imports/pages/ImportConfirmPage').then((m) => ({
    default: m.ImportConfirmPage,
  })),
)
const ImportResultPage = lazy(() =>
  import('@/features/imports/pages/ImportResultPage').then((m) => ({
    default: m.ImportResultPage,
  })),
)
// The no-spreadsheet way into the same stock-in import (BULK_IMPORT_CX_PLAN.md task 2.1).
const RecordDeliveryPage = lazy(() =>
  import('@/features/imports/pages/RecordDeliveryPage').then((m) => ({
    default: m.RecordDeliveryPage,
  })),
)
// Count stock: the closing count on a laptop, from Inventory's "⋯" (2026-11-10).
const CountStockPage = lazy(() =>
  import('@/features/products/pages/CountStockPage').then((m) => ({
    default: m.CountStockPage,
  })),
)
// Record a sale: a basket of one item or twenty (SELLING_PRICE_PLAN.md §6.1).
const RecordSalePage = lazy(() =>
  import('@/features/selling/sale/RecordSalePage').then((m) => ({
    default: m.RecordSalePage,
  })),
)
const SaleRecordPage = lazy(() =>
  import('@/features/selling/sale/SaleRecordPage').then((m) => ({
    default: m.SaleRecordPage,
  })),
)
const MySalesTodayPage = lazy(() =>
  import('@/features/selling/sale/MySalesTodayPage').then((m) => ({
    default: m.MySalesTodayPage,
  })),
)
const SalesPage = lazy(() =>
  import('@/features/selling/sales/SalesPage').then((m) => ({
    default: m.SalesPage,
  })),
)
const ExpensesPage = lazy(() =>
  import('@/features/expenses/ExpensesPage').then((m) => ({
    default: m.ExpensesPage,
  })),
)
// Transfers between branches (MULTI_BRANCH_UX_PLAN.md §5.4-5.7): one chunk for the three screens,
// which only a company with two branches ever opens - one, so Send can move to the waybill offline.
const TransfersPage = lazy(() => import('@/features/transfers/screens').then((m) => ({ default: m.TransfersPage })))
const SendStockPage = lazy(() => import('@/features/transfers/screens').then((m) => ({ default: m.SendStockPage })))
const TransferDetailPage = lazy(() => import('@/features/transfers/screens').then((m) => ({ default: m.TransferDetailPage })))
// What has been ordered from a supplier off the platform and not received yet (task 3.1). Two
// chunks, like the import screens: the list is read by anyone who can see products, while the
// screen that writes one down is reached far less often and by fewer people.
const ExpectedDeliveriesPage = lazy(() =>
  import('@/features/expected/pages/ExpectedDeliveriesPage').then((m) => ({
    default: m.ExpectedDeliveriesPage,
  })),
)
/** products/expected/:id -> purchase-orders/:id, keeping the id. */
function OldPurchaseOrderRedirect() {
  const { id } = useParams()
  return <Navigate to={`/app/purchase-orders/${id ?? ''}`} replace />
}
const PurchaseOrderPage = lazy(() =>
  import('@/features/expected/pages/PurchaseOrderPage').then((m) => ({
    default: m.PurchaseOrderPage,
  })),
)
// The page a supplier opens from the link in an email or WhatsApp message - no account, no
// workspace. Lazy: nobody reaches it as a cold first paint of the app.
const PublicCataloguePage = lazy(() =>
  import('@/features/share/PublicCataloguePage').then((m) => ({
    default: m.PublicCataloguePage,
  })),
)
const PublicPurchaseOrderPage = lazy(() =>
  import('@/features/publicOrder/PublicPurchaseOrderPage').then((m) => ({
    default: m.PublicPurchaseOrderPage,
  })),
)
// Price requests (PURCHASE_ORDER_PLAN.md section 11.3): asking, the request page, and the supplier's own page.
const AskForPricesPage = lazy(() =>
  import('@/features/expected/pages/AskForPricesPage').then((m) => ({ default: m.AskForPricesPage })),
)
const PriceRequestPage = lazy(() =>
  import('@/features/expected/pages/PriceRequestPage').then((m) => ({ default: m.PriceRequestPage })),
)
const PublicPriceRequestPage = lazy(() =>
  import('@/features/publicOrder/PublicPriceRequestPage').then((m) => ({ default: m.PublicPriceRequestPage })),
)
const PurchaseOrderFormPage = lazy(() =>
  import('@/features/expected/pages/PurchaseOrderFormPage').then((m) => ({
    default: m.PurchaseOrderFormPage,
  })),
)

const OrderListPage = lazy(() =>
  import('@/pages/OrderListPage').then((m) => ({ default: m.OrderListPage })),
)
const OrderDetailPage = lazy(() =>
  import('@/pages/OrderDetailPage').then((m) => ({
    default: m.OrderDetailPage,
  })),
)
const AddressListPage = lazy(() =>
  import('@/pages/AddressListPage').then((m) => ({
    default: m.AddressListPage,
  })),
)
const VendorListPage = lazy(() =>
  import('@/pages/VendorListPage').then((m) => ({
    default: m.VendorListPage,
  })),
)
const VendorDetailPage = lazy(() =>
  import('@/pages/VendorDetailPage').then((m) => ({
    default: m.VendorDetailPage,
  })),
)
const VendorPurchaseHistoryPage = lazy(() =>
  import('@/pages/VendorPurchaseHistoryPage').then((m) => ({
    default: m.VendorPurchaseHistoryPage,
  })),
)
const PurchaseHistoryPage = lazy(() =>
  import('@/pages/PurchaseHistoryPage').then((m) => ({
    default: m.PurchaseHistoryPage,
  })),
)
const ProfilePage = lazy(() =>
  import('@/pages/ProfilePage').then((m) => ({ default: m.ProfilePage })),
)
const UsersPage = lazy(() => import('@/pages/UsersPage').then((m) => ({ default: m.UsersPage })))
const RolesPage = lazy(() => import('@/pages/RolesPage').then((m) => ({ default: m.RolesPage })))
const SettingsPage = lazy(() => import('@/features/settings/SettingsPage').then((m) => ({ default: m.SettingsPage })))
const SearchPage = lazy(() => import('@/features/search/SearchPage').then((m) => ({ default: m.SearchPage })))
const TalkToUsPage = lazy(() => import('@/features/talkToUs/TalkToUsPage').then((m) => ({ default: m.TalkToUsPage })))
const CompanySettingsPage = lazy(() =>
  import('@/pages/CompanySettingsPage').then((m) => ({
    default: m.CompanySettingsPage,
  })),
)

const MarketplaceProductsPage = lazy(() =>
  import('@/pages/MarketplaceProductsPage').then((m) => ({
    default: m.MarketplaceProductsPage,
  })),
)
const MarketplaceOrderQueuePage = lazy(() =>
  import('@/pages/MarketplaceOrderQueuePage').then((m) => ({
    default: m.MarketplaceOrderQueuePage,
  })),
)
const MarketplaceOrderDetailPage = lazy(() =>
  import('@/pages/MarketplaceOrderDetailPage').then((m) => ({
    default: m.MarketplaceOrderDetailPage,
  })),
)
const MarketplaceAnalyticsPage = lazy(() =>
  import('@/pages/MarketplaceAnalyticsPage').then((m) => ({
    default: m.MarketplaceAnalyticsPage,
  })),
)

const SuperAdminLoginPage = lazy(() =>
  import('@/pages/SuperAdminLoginPage').then((m) => ({
    default: m.SuperAdminLoginPage,
  })),
)
const AdminTenantsPage = lazy(() =>
  import('@/pages/AdminTenantsPage').then((m) => ({
    default: m.AdminTenantsPage,
  })),
)
const AdminTenantDetailPage = lazy(() =>
  import('@/pages/AdminTenantDetailPage').then((m) => ({
    default: m.AdminTenantDetailPage,
  })),
)
const AdminMarketplaceRevenuePage = lazy(() =>
  import('@/pages/AdminMarketplaceRevenuePage').then((m) => ({
    default: m.AdminMarketplaceRevenuePage,
  })),
)
const AdminAggregateAnalyticsPage = lazy(() =>
  import('@/pages/AdminAggregateAnalyticsPage').then((m) => ({
    default: m.AdminAggregateAnalyticsPage,
  })),
)
const AdminListingModerationPage = lazy(() =>
  import('@/pages/AdminListingModerationPage').then((m) => ({
    default: m.AdminListingModerationPage,
  })),
)
// A vendor's public storefront. Lazy rather than eager like the rest of the storefront: it is
// reached by clicking a seller name, never as a cold first paint, so it does not need to be in
// the entry chunk (the marketplace pages are lazy too, since / became the landing page).
const SellerStorefrontPage = lazy(() =>
  import('@/pages/SellerStorefrontPage').then((m) => ({
    default: m.SellerStorefrontPage,
  })),
)
const AdminPlatformOwnerUsersPage = lazy(() =>
  import('@/pages/AdminPlatformOwnerUsersPage').then((m) => ({
    default: m.AdminPlatformOwnerUsersPage,
  })),
)
// The public vendor application. Lazy rather than eager like `/signup` and `/login`: it is
// reached by clicking a link on the signup card, never as a cold first paint, so it does not
// need to be in the entry chunk.
const VendorApplicationPage = lazy(() =>
  import('@/pages/VendorApplicationPage').then((m) => ({
    default: m.VendorApplicationPage,
  })),
)
// The founding setup queue (LANDING_PAGE_PLAN.md, step 4): every landing-page setup request,
// answered on WhatsApp within 5 minutes.
const AdminMessagesPage = lazy(() =>
  import('@/features/admin/messages/AdminMessagesPage').then((m) => ({ default: m.AdminMessagesPage })),
)
const AdminSetupRequestsPage = lazy(() =>
  import('@/features/admin/setupRequests/AdminSetupRequestsPage').then((m) => ({
    default: m.AdminSetupRequestsPage,
  })),
)
// Every new shop's first week (step 5): activation, and the WhatsApp message that is due.
const AdminSellingHealthPage = lazy(() =>
  import('@/features/admin/selling/AdminSellingHealthPage').then((m) => ({
    default: m.AdminSellingHealthPage,
  })),
)
// Try the demo's companies: ready, in use, and how long one lasts unused (TRY_THE_DEMO_PLAN.md).
const AdminCurrenciesPage = lazy(() =>
  import('@/features/admin/currencies/AdminCurrenciesPage').then((m) => ({
    default: m.AdminCurrenciesPage,
  })),
)
const AdminVisitorDemosPage = lazy(() =>
  import('@/features/admin/visitorDemos/AdminVisitorDemosPage').then((m) => ({
    default: m.AdminVisitorDemosPage,
  })),
)
const TryDemoPage = lazy(() =>
  import('@/features/tryDemo/TryDemoPage').then((m) => ({
    default: m.TryDemoPage,
  })),
)
const AdminFirstWeekPage = lazy(() =>
  import('@/features/admin/firstWeek/AdminFirstWeekPage').then((m) => ({
    default: m.AdminFirstWeekPage,
  })),
)
const AdminVendorWaitlistPage = lazy(() =>
  import('@/pages/AdminVendorWaitlistPage').then((m) => ({
    default: m.AdminVendorWaitlistPage,
  })),
)
const AdminVendorsPage = lazy(() =>
  import('@/pages/AdminVendorsPage').then((m) => ({
    default: m.AdminVendorsPage,
  })),
)
// Settlement policy (M9): the escrow hold. Lazy like every other admin screen — it is reached
// deliberately, a handful of times a year, and never as a first paint.
const AdminSettlementSettingsPage = lazy(() =>
  import('@/pages/AdminSettlementSettingsPage').then((m) => ({
    default: m.AdminSettlementSettingsPage,
  })),
)

// The seller's own workspace. All four are behind a login and none is a first paint, so they
// are lazy like the rest of `/app`. The vendor DASHBOARD is deliberately absent from this
// list: it is not a route of its own — `/app` renders it in place of the buyer dashboard for
// a vendor account (see DashboardPage), so it rides in DashboardPage's chunk.
const VendorCataloguePage = lazy(() =>
  import('@/pages/VendorCataloguePage').then((m) => ({
    default: m.VendorCataloguePage,
  })),
)
const VendorSalesAnalyticsPage = lazy(() =>
  import('@/pages/VendorSalesAnalyticsPage').then((m) => ({
    default: m.VendorSalesAnalyticsPage,
  })),
)
const VendorPickupAddressesPage = lazy(() =>
  import('@/pages/VendorPickupAddressesPage').then((m) => ({
    default: m.VendorPickupAddressesPage,
  })),
)
const VendorStatementPage = lazy(() =>
  import('@/pages/VendorStatementPage').then((m) => ({
    default: m.VendorStatementPage,
  })),
)

/**
 * <Navigate> takes a literal path and cannot interpolate route params, so the legacy
 * `/products/:id` links need a component that reads them before redirecting.
 */
function LegacyProductRedirect({ suffix = '' }: { suffix?: string }) {
  const { id } = useParams<{ id: string }>()
  return <Navigate to={`/app/products/${id}${suffix}`} replace />
}

/**
 * The marketplace's old addresses (`/product/…`, `/cart`, `/checkout/return?paymentReference=…`),
 * moved under /marketplace with the query string and hash kept: Monnify's return carries the
 * payment reference in it. Netlify answers these with 301s before the app loads; this covers dev,
 * preview and links followed inside the app.
 */
function LegacyMarketplaceRedirect() {
  const { pathname, search, hash } = useLocation()
  return <Navigate to={`${MARKETPLACE_BASE}${pathname}${search}${hash}`} replace />
}

/** How recently this tab hopped to the landing page; a second hop inside this window is a loop. */
const LANDING_HOP_KEY = 'pp.landingHop'

/**
 * `/` is the prerendered Procurepaddy landing page (`landing.html`), served by Netlify and by the
 * dev and preview servers before this app loads. This app only sees `/` when it is reached from
 * inside the app, or when something served the app shell there by mistake. Old marketplace
 * searches (`/?q=…`, `/?categoryId=…`) go to the marketplace; anything else loads the real page,
 * once: if the server answers `/` with this app again, a link is shown instead of looping.
 */
function RootRoute() {
  const { search } = useLocation()
  const params = new URLSearchParams(search)
  if (params.has('q') || params.has('categoryId')) {
    return <Navigate to={`${MARKETPLACE_BASE}${search}`} replace />
  }
  let hoppedRecently = false
  try {
    hoppedRecently = Date.now() - Number(sessionStorage.getItem(LANDING_HOP_KEY) ?? 0) < 5000
    if (!hoppedRecently) sessionStorage.setItem(LANDING_HOP_KEY, String(Date.now()))
  } catch {
    // Storage blocked: hop anyway; the browser stops a true loop on its own.
  }
  if (!hoppedRecently) {
    window.location.replace(`/${search}`)
    return <BootstrappingScreen />
  }
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 px-4 text-center">
      <p className="text-sm text-neutral-600">The Procurepaddy home page didn't load.</p>
      <div className="flex gap-4 text-sm font-medium">
        <a href="/app" className="text-primary-600 hover:underline">Open your workspace</a>
        <a href={MARKETPLACE_BASE} className="text-primary-600 hover:underline">Go to the marketplace</a>
      </div>
    </div>
  )
}

/** Where a phone opens the app, and the page each lands on. */
const ENTRY_PAGES: [RegExp, { preload: () => Promise<void> }][] = [
  [/^\/app\/?$/, DashboardPage],
  [/^\/app\/products\/?$/, ProductsPage],
  [/^\/app\/products\/[0-9a-f-]{36}\/?$/, ProductDetailPage],
  [/^\/app\/quick\/?$/, QuickModePage],
]

/**
 * Called once at boot, before the first render: fetches the page this load is opening onto in
 * parallel with the session check, so the route renders it without suspending (see lazyPage).
 * Every other path loads as it always did.
 */
// eslint-disable-next-line react-refresh/only-export-components
export function preloadRoute(pathname: string): void {
  const page = ENTRY_PAGES.find(([path]) => path.test(pathname))?.[1]
  page?.preload().catch(() => {
    // Offline with nothing cached: the route's own lazy load shows the real error.
  })
}

/**
 * Every route in the app.
 *
 * Trees, split by path:
 *   `/`                the Procurepaddy landing page: prerendered `landing.html`, not this app
 *   `/marketplace/…`   the public ProcurePal marketplace (catalog, cart, checkout), StorefrontLayout
 *   `/app/…`           the authenticated tenant workspace under AppLayout
 *   `/admin/…`         super admin, unchanged
 *
 * This file is owned exclusively by M2. Feature modules fill in the components it points at; they
 * never add routes here, which is what keeps nine parallel workstreams out of each other's way.
 */
export function AppRoutes() {
  return (
    // One boundary around the whole tree rather than per route: the fallback only ever shows
    // while a lazy chunk is in flight, which on a warm cache is imperceptible, and a single
    // boundary keeps route definitions readable.
    <Suspense fallback={<BootstrappingScreen />}>
      <ScrollToTop />
      <Routes>
        {/* ---------------------------------------------------- ProcurePal marketplace (public) */}
        {/* Under /marketplace since the Procurepaddy landing page took / (LANDING_PAGE_PLAN.md,
            step 2). Paths come from marketplacePaths; the old ones redirect below. */}
        {MARKETPLACE_OPEN ? (
          <Route path={MARKETPLACE_BASE} element={<StorefrontLayout />}>
            <Route index element={<StorefrontHomePage />} />
            <Route path="product/:idOrSlug" element={<StorefrontProductDetailPage />} />
            {/* One seller's storefront. Public, like the rest of the catalog — a buyer deciding
                whether to order from a third party should not have to sign in to see who they are. */}
            <Route path="seller/:idOrSlug" element={<SellerStorefrontPage />} />
            {/* Anonymous carts are allowed — the cart lives in localStorage until login (contract §8). */}
            <Route path="cart" element={<CartPage />} />
            <Route
              path="checkout"
              element={
                <RequireAuth>
                  <CheckoutPage />
                </RequireAuth>
              }
            />
            {/* Both Monnify landing paths render the same verify-and-route screen: `checkout/return`
              is the configured redirect URL, `checkout/processing` the in-app waiting state. */}
            <Route
              path="checkout/processing"
              element={
                <RequireAuth>
                  <PaymentReturnPage />
                </RequireAuth>
              }
            />
            <Route
              path="checkout/return"
              element={
                <RequireAuth>
                  <PaymentReturnPage />
                </RequireAuth>
              }
            />
            <Route
              path="order-confirmation/:orderId"
              element={
                <RequireAuth>
                  <OrderConfirmationPage />
                </RequireAuth>
              }
            />
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        ) : (
          // Closed in production until launch (marketplaceLaunch.ts): every marketplace address,
          // old links and Monnify returns included, gets the "opens soon" page instead of a 404.
          <Route path={MARKETPLACE_BASE} element={<StorefrontLayout comingSoon />}>
            <Route index element={<MarketplaceComingSoonPage />} />
            <Route path="*" element={<MarketplaceComingSoonPage />} />
          </Route>
        )}

        {/* The landing page, and the marketplace's old addresses. */}
        <Route path="/" element={<RootRoute />} />
        <Route path="/product/:idOrSlug" element={<LegacyMarketplaceRedirect />} />
        <Route path="/seller/:idOrSlug" element={<LegacyMarketplaceRedirect />} />
        <Route path="/cart" element={<LegacyMarketplaceRedirect />} />
        <Route path="/checkout" element={<LegacyMarketplaceRedirect />} />
        <Route path="/checkout/processing" element={<LegacyMarketplaceRedirect />} />
        <Route path="/checkout/return" element={<LegacyMarketplaceRedirect />} />
        <Route path="/order-confirmation/:orderId" element={<LegacyMarketplaceRedirect />} />

        {/* Before launch, no search, cart or catalogue links here either (marketplaceLaunch.ts). */}
        <Route element={<StorefrontLayout comingSoon={!MARKETPLACE_OPEN} />}>
          {/* The target of the link in every confirmation email. Deliberately public and
            deliberately inside the storefront chrome: the person clicking may have no session on
            this device (phone vs. the laptop they signed up on), and whatever the outcome they
            should land somewhere with navigation rather than on an orphaned card. */}
          <Route path="/verify-email" element={<VerifyEmailPage />} />

          {/* Unmatched paths keep the storefront chrome, so a bad link is never a dead end. */}
          <Route path="*" element={<NotFoundPage />} />
        </Route>

        {/* ---------------------------------------------------------------------- Company auth */}
        {/* Deliberately outside StorefrontLayout: AuthCard is a full-screen centred card, and both
          pages link back to the storefront themselves. */}
        <Route
          path="/login"
          element={
            <RedirectIfAuthenticated>
              <LoginPage />
            </RedirectIfAuthenticated>
          }
        />
        <Route
          path="/signup"
          element={
            <RedirectIfAuthenticated allowVisitorDemo to={SETUP_PATH}>
              <SignupPage />
            </RedirectIfAuthenticated>
          }
        />
        {/* Self-service password reset (PASSWORD_RESET_PLAN.md). Asking for a link sits with log in:
          someone signed in changes their password in Profile instead. The page the email links to
          does NOT redirect a signed-in user away, because they must still be able to use a link
          they asked for. */}
        <Route
          path="/forgot-password"
          element={
            <RedirectIfAuthenticated>
              <ForgotPasswordPage />
            </RedirectIfAuthenticated>
          }
        />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        {/* Applying to sell. Deliberately NOT wrapped in RedirectIfAuthenticated, unlike the two
          above: those create or resume a session, so bouncing a signed-in user away from them is
          right. This creates no account at all — it adds a business to a waitlist a super admin
          reviews by hand — so a signed-in buyer who wants to also sell must be able to reach it. */}
        <Route path="/vendor-application" element={<VendorApplicationPage />} />
        {/* A supplier opening a purchase order (PURCHASE_ORDER_PLAN.md section 3.5). Public and
          outside every layout on purpose: no login, no navigation, one column for a phone. The
          long random token in the path is the access check. */}
        {/* Try the demo (TRY_THE_DEMO_PLAN.md): a visitor's own demo restaurant, no signup. Not behind
          RedirectIfAuthenticated: it handles a signed-in browser itself (back into its own demo, or asks before
          signing out of a real company). /demo is the "Watch it work" video page. */}
        <Route path="/try" element={<TryDemoPage />} />
        <Route path="/o/:token" element={<PublicPurchaseOrderPage />} />
        {/* A shop's catalogue link (GADGET_SELLERS_PLAN.md §9): no account, the name finds one branch's products. */}
        <Route path="/s/:name" element={<PublicCataloguePage />} />
        <Route path="/s/:name/:code" element={<PublicCataloguePage />} />
        <Route path="/q/:token" element={<PublicPriceRequestPage />} />

        {/* ------------------------------------------------------- Legacy workspace paths → /app */}
        {/* The workspace moved from `/` to `/app` when `/` became the storefront. These keep every
          bookmark, emailed link and stale browser autocomplete working. */}
        <Route path="/products" element={<Navigate to="/app/products" replace />} />
        <Route path="/products/new" element={<Navigate to="/app/products/new" replace />} />
        <Route
          path="/products/low-stock"
          element={<Navigate to="/app/products/low-stock" replace />}
        />
        <Route path="/products/:id" element={<LegacyProductRedirect />} />
        <Route path="/products/:id/edit" element={<LegacyProductRedirect suffix="/edit" />} />
        <Route path="/users" element={<Navigate to="/app/users" replace />} />
        <Route path="/profile" element={<Navigate to="/app/profile" replace />} />
        {/* Analytics folded into the dashboard before this change; it now redirects one hop further. */}
        <Route path="/analytics" element={<Navigate to="/app" replace />} />

        {/* Set-up after signup (SIGNUP_SETUP_PLAN.md step 3): a full page, outside the workspace's menu. */}
        <Route
          path="/app/setup"
          element={
            <RequireAuth>
              <SetupPage />
            </RequireAuth>
          }
        />

        {/* ------------------------------------------------------------- Authenticated workspace */}
        <Route
          path="/app"
          element={
            <RequireAuth>
              <AppLayout />
            </RequireAuth>
          }
        >
          <Route index element={<DashboardPage />} />

          {/* Reading the catalog needs VIEW_PRODUCTS (every role has it); writing needs MANAGE_PRODUCTS. */}
          <Route
            path="products"
            element={
              <RequirePermission permission={PERMISSIONS.VIEW_PRODUCTS}>
                <ProductsPage />
              </RequirePermission>
            }
          />
          {DesignSpikePage && <Route path="design-spike" element={<DesignSpikePage />} />}
          <Route
            path="products/new"
            element={
              <RequirePermission permission={PERMISSIONS.MANAGE_PRODUCTS}>
                <ProductFormPage />
              </RequirePermission>
            }
          />
          {/* The one-time "fix product details" screen. Static segment, so it ranks above
            products/:id. VIEW_PRODUCTS like the list that links here — the page itself hides its
            save controls from anyone without MANAGE_PRODUCTS. */}
          <Route
            path="products/fix"
            element={
              <RequirePermission permission={PERMISSIONS.VIEW_PRODUCTS}>
                <FixProductDetailsPage />
              </RequirePermission>
            }
          />
          <Route
            path="products/low-stock"
            element={
              <RequirePermission permission={PERMISSIONS.VIEW_PRODUCTS}>
                <LowStockProductsPage />
              </RequirePermission>
            }
          />
          {/* The stock in/out report. MANAGE_INVENTORY rather than VIEW_ANALYTICS, matching the
            API: this is the raw ledger with costs and suppliers on every row — the same data the
            per-product stock history shows, across all products at once — not an aggregate.

            Sits at /app/stock-movements rather than under products/, because it is not about one
            product and does not start from the catalog. */}
          <Route
            path="stock-movements"
            element={
              <RequirePermission permission={PERMISSIONS.MANAGE_INVENTORY}>
                <StockMovementsPage />
              </RequirePermission>
            }
          />
          {/* Static segment, declared above products/:id for the same reason products/import is —
            see that route's comment. Gated on MANAGE_PRODUCTS: configuring how SKUs get
            generated is the same authority as creating/editing products, not a read concern. */}
          {/* The price sheet (BRANCH_PRICES_PLAN.md §10): for people who change selling prices. */}
          <Route
            path="products/prices"
            element={
              <RequirePermission permission={PERMISSIONS.CHANGE_SELLING_PRICES}>
                <PriceSheetPage />
              </RequirePermission>
            }
          />
          {/* Settings › Groups (GADGET_SELLERS_PLAN.md §4): anyone who sees products sees them; changing needs MANAGE_PRODUCTS. */}
          <Route
            path="products/groups"
            element={
              <RequirePermission permission={PERMISSIONS.VIEW_PRODUCTS}>
                <GroupsPage />
              </RequirePermission>
            }
          />
          <Route
            path="products/sku-settings"
            element={
              <RequirePermission permission={PERMISSIONS.MANAGE_PRODUCTS}>
                <ProductSkuSettingsPage />
              </RequirePermission>
            }
          />
          {/* Bulk import (bulk-import contract §7). Declared above `products/:id` for the
            reader's sake — react-router 7 ranks a static segment above a dynamic one regardless
            of source order, so `products/import` cannot be swallowed by `products/:id`, but a
            route table where that is only true because of a ranking rule is a trap for whoever
            edits it next.

            `anyOf`, not `permission`: the API authorizes MANAGE_PRODUCTS *or* MANAGE_INVENTORY
            (contract §3) and re-checks the kind-specific authority server-side against the
            loaded record, because the kind is not knowable from the URL on `/:sessionId`. The
            guard here mirrors exactly that method-level check and no more. Naming
            MANAGE_PRODUCTS alone would bounce a storekeeper — who holds only MANAGE_INVENTORY —
            out of bulk stock-in, the one flow the feature exists to serve, with a UI-only
            refusal the network tab would never explain. */}
          {/* "Record a delivery" — static, so declared above products/:id like the import routes.
            MANAGE_INVENTORY alone, matching both endpoints it calls: it only ever records stock. */}
          {/* Quick mode (C4): any one of the three stock authorities; the page offers only the
            modes the person may use. */}
          <Route
            path="quick"
            element={
              <RequirePermission anyOf={[PERMISSIONS.STOCK_IN, PERMISSIONS.STOCK_OUT, PERMISSIONS.MANAGE_INVENTORY]}>
                <RecordingBranchGate doing="recording">
                  <QuickModePage />
                </RecordingBranchGate>
              </RequirePermission>
            }
          />
          <Route
            path="sell"
            element={
              <RequirePermission permission={PERMISSIONS.STOCK_OUT}>
                <RecordingBranchGate doing="selling">
                  <RecordSalePage />
                </RecordingBranchGate>
              </RequirePermission>
            }
          />
          <Route
            path="sell/today"
            element={
              <RequirePermission permission={PERMISSIONS.STOCK_OUT}>
                <MySalesTodayPage />
              </RequirePermission>
            }
          />
          {/* Stage C (V99): a table's bill - Record a sale's till, kept open. */}
          <Route
            path="sell/bill"
            element={
              <RequirePermission permission={PERMISSIONS.STOCK_OUT}>
                <BillPage />
              </RequirePermission>
            }
          />
          {/* Step 8 (V102): an area's kitchen or bar tickets, on a device there. */}
          <Route
            path="tickets"
            element={
              <RequirePermission permission={PERMISSIONS.VIEW_PRODUCTS}>
                <TicketsPage />
              </RequirePermission>
            }
          />
          {/* Step 13: close the day, and money taken out of a drawer. */}
          <Route
            path="sell/close"
            element={
              <RequirePermission permission={PERMISSIONS.STOCK_OUT}>
                <CloseDayPage />
              </RequirePermission>
            }
          />
          <Route
            path="sell/money-out"
            element={
              <RequirePermission permission={PERMISSIONS.STOCK_OUT}>
                <MoneyOutPage />
              </RequirePermission>
            }
          />
          <Route
            path="sales"
            element={
              <RequirePermission permission={PERMISSIONS.VIEW_ANALYTICS}>
                <SalesPage />
              </RequirePermission>
            }
          />
          <Route
            path="expenses"
            element={
              <RequirePermission anyOf={[PERMISSIONS.RECORD_EXPENSES, PERMISSIONS.VIEW_ANALYTICS]}>
                <ExpensesPage />
              </RequirePermission>
            }
          />
          {/* One sale's receipt (selling till Steps 2-3): its cashier, a manager answering "asks to cancel", the owner. */}
          <Route
            path="sales/:saleId"
            element={
              <RequirePermission anyOf={[PERMISSIONS.STOCK_OUT, PERMISSIONS.CANCEL_SALES, PERMISSIONS.VIEW_ANALYTICS]}>
                <SaleRecordPage />
              </RequirePermission>
            }
          />
          {/* Transfers: reading is any of the stock authorities, as the API's list is; sending is
            SEND_STOCK. "send" is static, so it is declared before ":id". */}
          <Route
            path="transfers"
            element={
              <RequirePermission anyOf={[PERMISSIONS.STOCK_IN, PERMISSIONS.STOCK_OUT, PERMISSIONS.SEND_STOCK, PERMISSIONS.MANAGE_INVENTORY]}>
                <TransfersPage />
              </RequirePermission>
            }
          />
          {/* Move stock lives in quick mode and in a Sheet now, not on a screen of its own; an old link lands on
              quick mode's Move. */}
          <Route path="move" element={<Navigate to="/app/quick?mode=move" replace />} />
          <Route
            path="transfers/send"
            element={
              <RequirePermission permission={PERMISSIONS.SEND_STOCK}>
                <SendStockPage />
              </RequirePermission>
            }
          />
          <Route
            path="transfers/:id"
            element={
              <RequirePermission anyOf={[PERMISSIONS.STOCK_IN, PERMISSIONS.STOCK_OUT, PERMISSIONS.SEND_STOCK, PERMISSIONS.MANAGE_INVENTORY]}>
                <TransferDetailPage />
              </RequirePermission>
            }
          />
          {/* Count stock: whoever manages the stock, at the branch they record at (static, above products/:id). */}
          <Route
            path="products/count"
            element={
              <RequirePermission permission={PERMISSIONS.MANAGE_INVENTORY}>
                <RecordingBranchGate question="Which branch are you counting?">
                  <CountStockPage />
                </RecordingBranchGate>
              </RequirePermission>
            }
          />
          <Route
            path="products/receive"
            element={
              <RequirePermission permission={PERMISSIONS.MANAGE_INVENTORY}>
                <RecordingBranchGate question="Which branch is this delivery for?">
                  <RecordDeliveryPage />
                </RecordingBranchGate>
              </RequirePermission>
            }
          />
          {/* The old addresses, kept so a bookmark or a link already sent still lands somewhere: purchase
            orders used to live under products/expected. */}
          <Route path="products/expected" element={<Navigate to="/app/purchase-orders" replace />} />
          <Route path="products/expected/new" element={<Navigate to="/app/purchase-orders/new" replace />} />
          <Route path="products/expected/:id" element={<OldPurchaseOrderRedirect />} />
          {/* Expected deliveries — static, so declared above products/:id like the routes either
            side of it.

            Reading is VIEW_PRODUCTS and writing is MANAGE_INVENTORY, mirroring the controller
            exactly: "what have we got coming?" is a question about the catalog, while saying that
            a hundred bags are on their way is the same authority as saying they arrived. The list
            hides its own write affordances from a reader who lacks the second. */}
          <Route
            path="purchase-orders"
            element={
              <RequirePermission permission={PERMISSIONS.VIEW_PRODUCTS}>
                <ExpectedDeliveriesPage />
              </RequirePermission>
            }
          />
          <Route
            path="purchase-orders/new"
            element={
              <RequirePermission anyOf={[PERMISSIONS.CREATE_PURCHASE_ORDER, PERMISSIONS.SEND_PURCHASE_ORDER]}>
                <PurchaseOrderFormPage />
              </RequirePermission>
            }
          />
          <Route
            path="purchase-orders/:id/change"
            element={
              <RequirePermission anyOf={[PERMISSIONS.CREATE_PURCHASE_ORDER, PERMISSIONS.SEND_PURCHASE_ORDER]}>
                <PurchaseOrderFormPage />
              </RequirePermission>
            }
          />
          <Route
            path="purchase-orders/ask"
            element={
              <RequirePermission anyOf={[PERMISSIONS.CREATE_PURCHASE_ORDER, PERMISSIONS.SEND_PURCHASE_ORDER]}>
                <AskForPricesPage />
              </RequirePermission>
            }
          />
          <Route
            path="purchase-orders/rfq/:id"
            element={
              <RequirePermission permission={PERMISSIONS.VIEW_PRODUCTS}>
                <PriceRequestPage />
              </RequirePermission>
            }
          />
          {/* One purchase order — after "new", which would otherwise read as an id. */}
          <Route
            path="purchase-orders/:id"
            element={
              <RequirePermission permission={PERMISSIONS.VIEW_PRODUCTS}>
                <PurchaseOrderPage />
              </RequirePermission>
            }
          />
          <Route
            path="products/import"
            element={
              <RequirePermission anyOf={[PERMISSIONS.MANAGE_PRODUCTS, PERMISSIONS.MANAGE_INVENTORY]}>
                <ImportChooserPage />
              </RequirePermission>
            }
          />
          <Route
            path="products/import/new"
            element={
              <RequirePermission anyOf={[PERMISSIONS.MANAGE_PRODUCTS, PERMISSIONS.MANAGE_INVENTORY]}>
                <ImportUploadPage />
              </RequirePermission>
            }
          />
          <Route
            path="products/import/:sessionId"
            element={
              <RequirePermission anyOf={[PERMISSIONS.MANAGE_PRODUCTS, PERMISSIONS.MANAGE_INVENTORY]}>
                <ImportReviewPage />
              </RequirePermission>
            }
          />
          <Route
            path="products/import/:sessionId/confirm"
            element={
              <RequirePermission anyOf={[PERMISSIONS.MANAGE_PRODUCTS, PERMISSIONS.MANAGE_INVENTORY]}>
                <ImportConfirmPage />
              </RequirePermission>
            }
          />
          <Route
            path="products/import/:sessionId/result"
            element={
              <RequirePermission anyOf={[PERMISSIONS.MANAGE_PRODUCTS, PERMISSIONS.MANAGE_INVENTORY]}>
                <ImportResultPage />
              </RequirePermission>
            }
          />

          <Route
            path="products/:id"
            element={
              <RequirePermission permission={PERMISSIONS.VIEW_PRODUCTS}>
                <ProductDetailPage />
              </RequirePermission>
            }
          />
          <Route
            path="products/:id/edit"
            element={
              <RequirePermission permission={PERMISSIONS.MANAGE_PRODUCTS}>
                <ProductFormPage />
              </RequirePermission>
            }
          />

          {/* Buyer side of the marketplace. */}
          <Route
            path="orders"
            element={
              <RequirePermission permission={PERMISSIONS.VIEW_ORDERS}>
                <OrderListPage />
              </RequirePermission>
            }
          />
          <Route
            path="orders/:id"
            element={
              <RequirePermission permission={PERMISSIONS.VIEW_ORDERS}>
                <OrderDetailPage />
              </RequirePermission>
            }
          />
          <Route
            path="addresses"
            element={
              <RequirePermission permission={PERMISSIONS.MANAGE_DELIVERY_ADDRESSES}>
                <AddressListPage />
              </RequirePermission>
            }
          />

          {/* The buying company's own vendor directory. Gated on VIEW_VENDORS, which is wider than
            MANAGE_VENDORS on purpose — a finance officer reconciles against what was paid without
            maintaining the list — so the add/edit/remove affordances are gated separately inside
            the pages rather than by blocking the route. A STOREKEEPER holds neither code and does
            not reach these at all.

            Purchase history is a route of its own rather than a tab on the detail page, on the
            stakeholder's explicit instruction — and because it is paginated, so folding it in would
            either truncate it silently or make the detail screen pay for a page nobody scrolled to. */}
          <Route
            path="vendors"
            element={
              <RequirePermission permission={PERMISSIONS.VIEW_VENDORS}>
                <VendorListPage />
              </RequirePermission>
            }
          />
          <Route
            path="vendors/:id"
            element={
              <RequirePermission permission={PERMISSIONS.VIEW_VENDORS}>
                <VendorDetailPage />
              </RequirePermission>
            }
          />
          <Route
            path="vendors/:id/purchases"
            element={
              <RequirePermission permission={PERMISSIONS.VIEW_VENDORS}>
                <VendorPurchaseHistoryPage />
              </RequirePermission>
            }
          />
          {/* The company-wide feed above the per-vendor screen just above — same permission,
            since reading what was bought and from whom is the same authority either way. */}
          <Route
            path="purchases"
            element={
              <RequirePermission permission={PERMISSIONS.VIEW_VENDORS}>
                <PurchaseHistoryPage />
              </RequirePermission>
            }
          />

          {/* The seller's own workspace — a vendor's, or ProcurePal's. RequireSeller wraps
            RequirePermission, not the other way round: the VENDOR role holds MANAGE_MARKETPLACE
            and MANAGE_DELIVERY_ADDRESSES, but so does every buying company's OWNER, so the
            company-kind check is the one that actually keeps customers out. Mirrors the API's
            VendorGuard.requireSeller() on the same routes.

            Sales analytics carries NO RequirePermission, and that is not an oversight: the API
            accepts either VIEW_OWN_SALES_ANALYTICS (which vendors hold) or
            VIEW_MARKETPLACE_ANALYTICS (which ProcurePal's staff hold), and RequirePermission
            takes exactly one code — so naming either would bounce half the audience from a
            screen the server would have answered. */}
          <Route
            path="selling/catalogue"
            element={
              <RequireSeller>
                <RequirePermission permission={PERMISSIONS.MANAGE_MARKETPLACE}>
                  <VendorCataloguePage />
                </RequirePermission>
              </RequireSeller>
            }
          />
          <Route
            path="selling/analytics"
            element={
              <RequireSeller>
                <VendorSalesAnalyticsPage />
              </RequireSeller>
            }
          />
          {/* The statement carries no RequirePermission for the same reason sales analytics
            does not: the API accepts either VIEW_OWN_SALES_ANALYTICS or
            VIEW_MARKETPLACE_ANALYTICS, and RequirePermission takes exactly one code, so
            naming either would bounce half the audience off a screen the server answers.
            RequireSeller is the check that matters, and it mirrors the API's
            VendorGuard.requireSeller() on the same route — including for ProcurePal, which
            reaches this screen and is told, rather than refused, that it has no ledger. */}
          <Route
            path="selling/statement"
            element={
              <RequireSeller>
                <VendorStatementPage />
              </RequireSeller>
            }
          />
          <Route
            path="selling/pickup-addresses"
            element={
              <RequireSeller>
                <RequirePermission permission={PERMISSIONS.MANAGE_DELIVERY_ADDRESSES}>
                  <VendorPickupAddressesPage />
                </RequirePermission>
              </RequireSeller>
            }
          />

          {/* The fulfilment queue: RequireSeller, NOT RequirePlatformOwner.

            These two routes were ProcurePal-only until vendors could sell. The API behind them
            has since been re-gated to MANAGE_MARKETPLACE_ORDERS + requireSeller() + a
            seller_client_id predicate, so a vendor already sees and advances exactly its own
            orders and ProcurePal still sees exactly its own — one screen, two audiences, and no
            second order UI to keep in step. Leaving RequirePlatformOwner here would have locked
            vendors out of the one screen this whole feature exists for, while the API answered
            perfectly well: a UI-only refusal, which is the worst kind because nothing in the
            network tab explains it.

            Being the platform owner is not a widening either — ProcurePal cannot see or advance
            a vendor's order through these routes, because the predicate is the same predicate. */}
          <Route
            path="marketplace/orders"
            element={
              <RequireSeller>
                <RequirePermission permission={PERMISSIONS.MANAGE_MARKETPLACE_ORDERS}>
                  <MarketplaceOrderQueuePage />
                </RequirePermission>
              </RequireSeller>
            }
          />
          <Route
            path="marketplace/orders/:id"
            element={
              <RequireSeller>
                <RequirePermission permission={PERMISSIONS.MANAGE_MARKETPLACE_ORDERS}>
                  <MarketplaceOrderDetailPage />
                </RequirePermission>
              </RequireSeller>
            }
          />

          {/* Genuinely ProcurePal-only, and staying that way. The catalog screen carries the
            platform-wide category taxonomy and the commercial settings (delivery fee, minimum
            order value, pay-on-delivery rules) that govern EVERY seller's checkout, and
            marketplace analytics means every seller's revenue. Widening either to RequireSeller
            would hand the operator's controls to the companies they govern.

            RequirePlatformOwner wraps RequirePermission, not the other way round: every tenant's
            OWNER holds MANAGE_MARKETPLACE, so the platform-owner check is the one that actually
            keeps other companies out (contract §6). */}
          <Route path="marketplace" element={<Navigate to="/app/marketplace/products" replace />} />
          <Route
            path="marketplace/products"
            element={
              <RequirePlatformOwner>
                <RequirePermission permission={PERMISSIONS.MANAGE_MARKETPLACE}>
                  <MarketplaceProductsPage />
                </RequirePermission>
              </RequirePlatformOwner>
            }
          />
          <Route
            path="marketplace/analytics"
            element={
              <RequirePlatformOwner>
                <RequirePermission permission={PERMISSIONS.VIEW_MARKETPLACE_ANALYTICS}>
                  <MarketplaceAnalyticsPage />
                </RequirePermission>
              </RequirePlatformOwner>
            }
          />

          {/* Self-service — every authenticated tenant user, no permission required. */}
          <Route path="profile" element={<ProfilePage />} />
          {/* Deliberately ungated, mirroring the backend: GET /api/company carries no
            @PreAuthorize, so a storekeeper can read their company's details (including the
            Business ID they need to onboard a colleague) even though only an OWNER can change
            them. The page gates the edit form on MANAGE_COMPANY_PROFILE instead. */}
          <Route path="company" element={<CompanySettingsPage />} />
          {/* Settings: the map of every setting (SETTINGS_WAYFINDING_PLAN.md §4.1). Open to everyone, like Company: someone
            who can't change a line sees On or Off and who sets it. */}
          <Route path="settings" element={<SettingsPage />} />
          <Route path="search" element={<SearchPage />} />
          {/* Talk to us, written: for anyone who can't use WhatsApp. Everyone in the workspace, like Search. */}
          <Route path="talk-to-us" element={<TalkToUsPage />} />
          <Route
            path="company/branches"
            element={
              <RequirePermission permission={PERMISSIONS.MANAGE_BRANCHES}>
                <BranchesPage />
              </RequirePermission>
            }
          />
          <Route
            path="company/branches/:branchId"
            element={
              <RequirePermission permission={PERMISSIONS.MANAGE_BRANCHES}>
                <BranchPage />
              </RequirePermission>
            }
          />
          <Route
            path="users"
            element={
              <RequirePermission permission={PERMISSIONS.MANAGE_USERS}>
                <UsersPage />
              </RequirePermission>
            }
          />
          <Route
            path="roles"
            element={
              <RequirePermission permission={PERMISSIONS.MANAGE_ROLES}>
                <RolesPage />
              </RequirePermission>
            }
          />
          {/* Analytics now lives on the dashboard — keep old in-workspace links working. */}
          <Route path="analytics" element={<Navigate to="/app" replace />} />

          {/* A bad `/app/...` path keeps the sidebar, so the user can navigate out of it. */}
          <Route path="*" element={<NotFoundPage />} />
        </Route>

        {/* ------------------------------------------------------------------------- Super admin */}
        <Route
          path="/admin/login"
          element={
            <RedirectIfSuperAdminAuthenticated>
              <SuperAdminLoginPage />
            </RedirectIfSuperAdminAuthenticated>
          }
        />

        <Route
          path="/admin"
          element={
            <RequireSuperAdmin>
              <AdminLayout />
            </RequireSuperAdmin>
          }
        >
          <Route index element={<Navigate to="tenants" replace />} />
          <Route path="tenants" element={<AdminTenantsPage />} />
          <Route path="selling" element={<AdminSellingHealthPage />} />
          {/* Procurepaddy's setup requests: shops that booked a founding setup on the landing
              page, waiting for a WhatsApp reply. Speed to lead is the whole point of the screen. */}
          <Route path="setup-requests" element={<AdminSetupRequestsPage />} />
          <Route path="messages" element={<AdminMessagesPage />} />
          <Route path="first-week" element={<AdminFirstWeekPage />} />
          <Route path="visitor-demos" element={<AdminVisitorDemosPage />} />
          <Route path="currencies" element={<AdminCurrenciesPage />} />
          <Route path="tenants/:id" element={<AdminTenantDetailPage />} />
          {/* ProcurePal's own staff accounts — the one tenant a super admin may write. Every
            other tenant's users are read-only, on the Users section of the tenant detail page,
            because no API exists to write them. */}
          <Route path="procurepal-users" element={<AdminPlatformOwnerUsersPage />} />
          {/* Vendor listings awaiting review. A super-admin surface, not a marketplace-admin one:
              moderating a listing is a platform-operator action, and putting it on ProcurePal's
              own screens would have one seller adjudicating its competitors' products. */}
          <Route path="listings" element={<AdminListingModerationPage />} />
          {/* Vendor onboarding. Approving here is one of only two paths in the product that create
              a VENDOR-role account — the other is the Add vendor button on the Vendors screen —
              which is what keeps a tenant OWNER from ever minting one. */}
          <Route path="vendor-waitlist" element={<AdminVendorWaitlistPage />} />
          <Route path="vendors" element={<AdminVendorsPage />} />
          {/* Cross-seller revenue. A super-admin surface and not a marketplace-admin one for the
              same reason listing moderation is: M6 narrowed ProcurePal's own analytics to its own
              sales, and "every seller's revenue" on a tenant screen is one seller reading its
              competitors' book. Kept distinct from /admin/analytics, which reports STOCK MOVEMENT
              value per tenant — a different question from a different table. */}
          <Route path="revenue" element={<AdminMarketplaceRevenuePage />} />
          {/* The escrow hold: how long a vendor's confirmed money waits before it can be paid
              out. A super-admin surface and emphatically not a marketplace-admin one — a
              platform-owner tenant admin can already edit delivery fees and pay-on-delivery
              caps with no re-authentication, and this setting decides when real money leaves
              the business. Changing it needs the caller's own password and an explicit
              acknowledgement, and every change is audited and emailed to all super admins. */}
          <Route path="settlement-settings" element={<AdminSettlementSettingsPage />} />
          <Route path="analytics" element={<AdminAggregateAnalyticsPage />} />
        </Route>
      </Routes>
    </Suspense>
  )
}
