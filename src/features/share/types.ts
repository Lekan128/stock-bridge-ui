/** A branch's catalogue link (GADGET_SELLERS_PLAN.md §9). `name` is absent until it's first shared. */
export interface BranchLink {
  branchId: string
  branchName: string
  mainBranch: boolean
  name?: string
  showsPrices: boolean
  linkOn: boolean
  /** The number customers message: the link's own, else the branch's phone, else the company's. */
  whatsapp?: string
  whatsappOwn: boolean
}

export interface ShareSettings {
  on: boolean
  links: BranchLink[]
}

export interface LinkChange {
  showsPrices?: boolean
  linkOn?: boolean
  /** Blank goes back to the branch's or the company's phone. */
  whatsapp?: string
}

/** One product as a customer sees it. `price` only with prices shown; `stock` only at a company that records sales. */
export interface PublicProduct {
  id: string
  name: string
  groupName?: string
  imageUrl?: string
  category?: string
  unit?: string
  price?: number
  priceUnit?: string
  stock?: 'IN_STOCK' | 'FEW_LEFT' | 'SOLD_OUT'
}

export interface PublicCatalogue {
  /** The link's name now (an old name still opens it for 30 days). */
  name: string
  companyName: string
  logoUrl?: string
  /** Only at a company with several branches. */
  branchName?: string
  currency: string
  showsPrices: boolean
  showsStock: boolean
  /** Digits with the country code, for wa.me; absent: no asking (or a company that doesn't record sales). */
  whatsapp?: string
  products: PublicProduct[]
  page: number
  hasMore: boolean
}

export const LINK_NAME_MIN = 3
export const LINK_NAME_MAX = 30

/** One product on a link to picked products: its price on this link, and today's. */
export interface SharedLinkItem {
  productId: string
  name: string
  price?: number
  todayPrice?: number
  priceUnit?: string
}

/** A link to picked products (§9.5). `name` is only for the seller; `label` names its products. */
export interface SharedLinkSummary {
  id: string
  branchId: string
  code: string
  catalogueName?: string
  name?: string
  label: string
  productCount: number
  showsPrices: boolean
  endsAt: string
  createdAt: string
  changedAt?: string
  createdBy?: string
}

export interface SharedLinkDetail {
  link: SharedLinkSummary
  items: SharedLinkItem[]
}

/** 1, 3 or 7 days from now. */
export type LinkDays = 1 | 3 | 7

export interface SharedLinkInput {
  branchId?: string
  name?: string
  showsPrices?: boolean
  days?: LinkDays
  items?: { productId: string; price?: number | null }[]
}

/** What a customer sees at /s/<name>/<code>; ended ones have no products. */
export interface PublicSharedLink {
  ended: boolean
  catalogue: PublicCatalogue
  endsAt: string
  changedAt?: string
  catalogueName?: string
}
