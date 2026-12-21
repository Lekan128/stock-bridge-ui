import { BarChart3, Banknote, MonitorPlay, Building2, CalendarCheck, ClipboardList, Coins, Hourglass, MessageCircle, PhoneIncoming, ShoppingBag, Store, UserCog, type LucideIcon } from 'lucide-react'

export interface AdminNavItem {
  path: string
  label: string
  icon: LucideIcon
}

export const ADMIN_NAV_ITEMS: AdminNavItem[] = [
  // First, because it is the one queue with a clock on it: every Procurepaddy setup request is
  // owed a WhatsApp reply within 5 minutes in staffed hours (LANDING_PAGE_PLAN.md, rule 5).
  { path: '/admin/setup-requests', label: 'Setup Requests', icon: PhoneIncoming },
  // Talk to us (V124): what customers wrote in the app. Also a clock: Olalekan replies in under 2 hours.
  { path: '/admin/messages', label: 'Messages', icon: MessageCircle },
  // Then what happens after the reply: each new shop's first week (step 5).
  { path: '/admin/first-week', label: 'First Week', icon: CalendarCheck },
  // Try the demo (TRY_THE_DEMO_PLAN.md): the visitors' own demo companies, kept out of Tenants.
  { path: '/admin/visitor-demos', label: 'Visitor Demos', icon: MonitorPlay },
  { path: '/admin/tenants', label: 'Tenants', icon: Building2 },
  // What a new business can price in (SIGNUP_SETUP_PLAN.md step 2): beside Tenants, whose pages show each one's.
  { path: '/admin/currencies', label: 'Currencies', icon: Banknote },
  // The selling rollout's scoreboard (SELLING_PRICE_PLAN.md §9, Phase 7) - beside Tenants, where a
  // shop is enrolled in the pilot by turning selling on for it.
  { path: '/admin/selling', label: 'Selling Health', icon: ShoppingBag },
  // ProcurePal's own staff accounts. Not gated on anything: super admin is a single flat role,
  // and the screen handles the "ProcurePal was never bootstrapped" case itself rather than
  // vanishing from the nav, which would leave nowhere to find out why.
  { path: '/admin/procurepal-users', label: 'ProcurePal Users', icon: UserCog },
  // Vendor onboarding (M2). The waitlist sits directly above Vendors because that is the order
  // the work happens in: an application becomes a vendor account, and a reviewer who has just
  // approved one very often wants to see it land.
  { path: '/admin/vendor-waitlist', label: 'Vendor Waitlist', icon: ClipboardList },
  { path: '/admin/vendors', label: 'Vendors', icon: Store },
  // Cross-seller revenue (M6). Sits directly above Aggregate Analytics because the two are
  // easy to confuse and the ordering is the cheapest place to draw the distinction: this one
  // is SALES across every seller — the figure ProcurePal's own screen deliberately no longer
  // shows — while the one below is STOCK MOVEMENT value per tenant, from a different table
  // and answering a different question.
  { path: '/admin/revenue', label: 'Marketplace Revenue', icon: Coins },
  { path: '/admin/analytics', label: 'Aggregate Analytics', icon: BarChart3 },
  // Settlement policy (M9). Last, and deliberately so: it is a settings screen visited a
  // handful of times a year, not a queue anybody works from, and putting it above the daily
  // surfaces would give a money-policy switch the prominence of a task list. It sits directly
  // below Marketplace Revenue because that is the screen an operator is usually looking at
  // when they start wondering about payout timing.
  { path: '/admin/settlement-settings', label: 'Settlement Settings', icon: Hourglass },
]
