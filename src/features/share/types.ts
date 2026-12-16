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
  stock?: 'IN_STOCK' | 'FEW_LEFT'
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
