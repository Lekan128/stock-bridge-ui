/** A company's group of products: the same thing in different sizes or colours (V119, GADGET_SELLERS_PLAN.md §4). */
export interface ProductGroup {
  id: string
  name: string
  /** Active products in it. */
  productCount: number
}

/** The Groups switch (Settings › Stock), off until turned on. */
export interface ProductGroupSettings {
  on: boolean
}

/** Mirrors the server's limit. */
export const GROUP_NAME_MAX_LENGTH = 80
