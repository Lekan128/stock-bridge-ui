import { PERMISSIONS } from '@/auth/permissions'
import { expectedApi } from '@/features/expected/api/expectedApi'
import { statusOf, type OrderStatus } from '@/features/expected/orderStatus'
import { productsApi } from '@/features/products/api/productsApi'
import type { Product } from '@/features/products/types'
import { endsText, shareApi } from '@/features/share/api'
import { vendorsApi } from '@/features/vendors/api/vendorsApi'
import type { NavAccess } from '@/layouts/navAccess'
import { formatMoney } from '@/utils/money'

/**
 * The kinds of record Search finds by asking the API (SEARCH_PLAN.md §3.4).
 *
 * Each asks the list endpoint its own page uses, for the first 3, so the person's permissions, the branch they're on
 * and the product-branches rule are applied by the server exactly as on that page: Search can't show what the list
 * wouldn't. A new kind people look up by name or number (later: sales, bills, people) is a new entry here, and a line
 * in the search e2e.
 */
export interface SearchHit {
  id: string
  title: string
  detail?: string
  to: string
  /**
   * An order's status, drawn as its pill by the page. Plain data only: hits live in React Query's cache, which
   * rebuilds objects when results come back, and a React element rebuilt that way can no longer be drawn.
   */
  orderStatus?: OrderStatus
}

export interface FinderHelpers {
  /** "12 bags": a product's stock in its own unit. */
  stockOf: (product: Product) => string
  /** At a company with branches, the one this phone is on; "here" is added to stock figures. */
  atBranch: boolean
  /**
   * The branch being viewed, as BranchProvider works it out, sent with every request rather than left to
   * viewingBranchId(): that is set in the provider's effect, which runs after this page's first request, and an
   * answer for the whole company would be cached under this branch (found 2026-12-08: a Yaba-only product at Head
   * Office).
   */
  branchId: string | undefined
}

export interface RecordFinder {
  key: 'products' | 'suppliers' | 'orders' | 'shared-links'
  title: string
  icon: 'box' | 'truck' | 'doc'
  canUse: (access: NavAccess) => boolean
  find: (query: string, helpers: FinderHelpers) => Promise<{ hits: SearchHit[]; total: number }>
  /** The list page, already searched: "All 8 products". */
  allPath: (query: string) => string
  allLabel: (total: number, query: string) => string
}

export const SHOWN_PER_GROUP = 3

const has = (access: NavAccess, permission: string) => access.permissions.includes(permission)

export const RECORD_FINDERS: RecordFinder[] = [
  {
    key: 'products',
    title: 'Products',
    icon: 'box',
    canUse: (access) => has(access, PERMISSIONS.VIEW_PRODUCTS),
    find: async (query, { stockOf, atBranch, branchId }) => {
      const page = await productsApi.list({ search: query, active: true, page: 0, size: SHOWN_PER_GROUP, branchId })
      return {
        total: page.totalElements,
        hits: page.content.map((product) => ({
          id: product.id,
          title: product.name,
          detail: [product.sku, `${stockOf(product)}${atBranch ? ' here' : ''}`].filter(Boolean).join(' · '),
          to: `/app/products/${product.id}`,
        })),
      }
    },
    allPath: (query) => `/app/products?q=${encodeURIComponent(query)}`,
    allLabel: (total, query) => `All ${total} products called “${query}”`,
  },
  {
    key: 'suppliers',
    title: 'Suppliers',
    icon: 'truck',
    // As the menu: Buying is hidden from a vendor company.
    canUse: (access) => has(access, PERMISSIONS.VIEW_VENDORS) && !access.isVendor,
    find: async (query) => {
      const page = await vendorsApi.list({ search: query, page: 0, size: SHOWN_PER_GROUP })
      return {
        total: page.totalElements,
        hits: page.content.map((vendor) => ({
          id: vendor.id,
          title: vendor.name,
          detail: [vendor.city, vendor.contactPhone].filter(Boolean).join(' · ') || undefined,
          to: `/app/vendors/${vendor.id}`,
        })),
      }
    },
    allPath: (query) => `/app/vendors?q=${encodeURIComponent(query)}`,
    allLabel: (total, query) => `All ${total} suppliers called “${query}”`,
  },
  {
    key: 'orders',
    title: 'Purchase orders',
    icon: 'doc',
    canUse: (access) => has(access, PERMISSIONS.VIEW_PRODUCTS) && !access.isVendor,
    find: async (query, { branchId }) => {
      const page = await expectedApi.list({ search: query, page: 0, size: SHOWN_PER_GROUP, branchId })
      return {
        total: page.totalElements,
        hits: page.content.map((order) => ({
          id: order.id,
          title: order.poNumber ? `${order.poNumber} · ${order.vendorName ?? order.title}` : order.title,
          detail: order.total != null ? formatMoney(order.total) : undefined,
          to: `/app/purchase-orders/${order.id}`,
          orderStatus: statusOf(order),
        })),
      }
    },
    allPath: (query) => `/app/purchase-orders?q=${encodeURIComponent(query)}`,
    allLabel: (total, query) => `All ${total} purchase orders for “${query}”`,
  },
  {
    // Links to picked products, by the name only the seller sees ("Tunde"), still working at the branch (§9.8).
    key: 'shared-links',
    title: 'Shared links',
    icon: 'doc',
    canUse: (access) => has(access, PERMISSIONS.SHARE_PRODUCTS),
    find: async (query, { branchId }) => {
      const links = (await shareApi.links(branchId ?? null, query)).filter((link) => link.name)
      return {
        total: links.length,
        hits: links.slice(0, SHOWN_PER_GROUP).map((link) => ({
          id: link.id,
          title: link.name ?? link.label,
          detail: `${link.label} · ends ${endsText(link.endsAt)}`,
          to: `/app/products?open=shared-links&link=${link.id}`,
        })),
      }
    },
    allPath: () => '/app/products?open=shared-links',
    allLabel: (total) => `All ${total} shared links`,
  },
]

/** "PO-0042", "po 42", "42": someone looking for an order by its number, so orders come first. */
export function looksLikeOrderNumber(query: string): boolean {
  return /^(po[-\s]?)?\d+$/i.test(query.trim())
}
