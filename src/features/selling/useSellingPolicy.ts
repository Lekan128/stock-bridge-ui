import { useAuth } from '@/auth/useAuth'
import type { ReceiptSize } from '@/features/selling/types'
import { useSellingSettings } from '@/features/selling/useSellingSettings'

export interface SellingPolicy {
  /** This account's products carry a selling price: the field, the column, the figure. */
  showsSellingPrice: boolean
  /** Every product must have one. Marketplace sellers only: a listing without a price can't be bought. */
  requiresSellingPrice: boolean
  /** This company records sales from its stock (Record a sale, the Sales report). */
  recordsSales: boolean
  /** It also sells things it makes, not kept in stock (V90, selling till Step 4): the "Made here" switch, tab and items. */
  sellsMadeHere: boolean
  /** Step 13: cashiers start and close their drawers. Off: nothing of it shows anywhere. */
  countsCash: boolean
  /** V118: "Bills (pay later)" - a branch with no tables opens Record a sale on Bills. Tables keep their bills anyway. */
  keepsBills: boolean
  /** V122: the till leaves out products with no selling price (search still finds them). On to start. */
  tillOnlyPriced: boolean
  /** V125: the company's receipt paper. A device may print on its own: `useReceiptSize`. */
  receiptSize: ReceiptSize
  /**
   * Whether the switch has been read yet. A screen that exists only for selling waits for this
   * rather than saying "selling isn't on" for the moment before it knows.
   */
  loaded: boolean
  sideCategoryIds: string[]
}

/**
 * What a selling price means for the signed-in account. It mirrors the API's `SellingPolicy` (see
 * SELLING_PRICE_PLAN.md §4.1) and must give the same answers. The server enforces them; this only
 * keeps the screens from asking for what the server would refuse, or hiding what it requires.
 *
 * `isSeller`, not `isVendor`: ProcurePal is not a vendor but does sell, and the API requires a
 * price from it. A company that sells from its stock (`sellsStock`, the company switch) shows an
 * OPTIONAL price - shown, never required.
 *
 * Until the switch has loaded, a company is treated as not selling: the screens it had before stay
 * exactly as they were, rather than flashing a price field that may then vanish.
 *
 * Moderation copy ("this goes back for review") is a different question and stays on `isVendor`.
 */
export function useSellingPolicy(): SellingPolicy {
  const { isSeller } = useAuth()
  const { data, error } = useSellingSettings()
  const sellsStock = data?.sellsStock === true
  return {
    showsSellingPrice: isSeller || sellsStock,
    requiresSellingPrice: isSeller,
    recordsSales: sellsStock,
    sellsMadeHere: sellsStock && data?.sellsMadeHere === true,
    countsCash: sellsStock && data?.countsCash === true,
    keepsBills: sellsStock && data?.keepsBills === true,
    tillOnlyPriced: data?.tillOnlyPriced !== false,
    receiptSize: data?.receiptSize ?? 'ROLL_80',
    // V99: the categories whose products are sides on a table's bill.
    sideCategoryIds: data?.sideCategoryIds ?? [],
    // A failed first read counts as known: the screen then says selling is off, rather than staying blank.
    loaded: data !== undefined || error != null,
  }
}
