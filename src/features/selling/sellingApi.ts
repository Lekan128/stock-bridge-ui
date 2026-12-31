import { api } from '@/api/client'
import type { PageResponse } from '@/features/products/types'
import type { LegacyPriceRow, ReceiptSize, SellingSettings, UpdateSellingSettingsPayload } from '@/features/selling/types'

/** The company's selling switch and the old-price review (`SELLING_PRICE_PLAN.md` §4.2, §4.6.3). */
export const sellingApi = {
  get: () => api.get<SellingSettings>('/api/company/selling').then((r) => r.data),

  update: (payload: UpdateSellingSettingsPayload) =>
    api.put<SellingSettings>('/api/company/selling', payload).then((r) => r.data),

  /** "Sell things you make" (selling till Step 4): needs selling on to turn on. */
  updateMadeHere: (on: boolean) => api.put<SellingSettings>('/api/company/selling/made-here', { on }).then((r) => r.data),
  /** "Bills (pay later)" (V118): needs selling on to turn on. */
  updateKeepsBills: (on: boolean) => api.put<SellingSettings>('/api/company/selling/bills', { on }).then((r) => r.data),
  /** "Only show products with a price" on Record a sale (V122). */
  updateOnlyPriced: (on: boolean) => api.put<SellingSettings>('/api/company/selling/only-priced', { on }).then((r) => r.data),
  /** The paper receipts print on (V125). */
  updateReceiptSize: (size: ReceiptSize) =>
    api.put<SellingSettings>('/api/company/selling/receipt-size', { size }).then((r) => r.data),
  updateCountsCash: (on: boolean) => api.put<SellingSettings>('/api/company/selling/counts-cash', { on }).then((r) => r.data),
  /** Turning it off, `useBranchId` is the branch whose prices every branch then uses (owner, 2026-11-21). */
  updateBranchPrices: (on: boolean, useBranchId?: string) =>
    api.put<SellingSettings>('/api/company/selling/branch-prices', { on, useBranchId }).then((r) => r.data),
  updateCashReopenHours: (hours: number) =>
    api.put<SellingSettings>('/api/company/selling/cash-reopen-hours', { hours }).then((r) => r.data),

  legacyPrices: (page: number, size = 50) =>
    api
      .get<PageResponse<LegacyPriceRow>>('/api/company/selling/legacy-prices', { params: { page, size } })
      .then((r) => r.data),

  adoptLegacyPrices: (body: { productIds?: string[]; all?: boolean }) =>
    api.post<SellingSettings>('/api/company/selling/legacy-prices/adopt', body).then((r) => r.data),

  dismissLegacyPrices: () => api.post<SellingSettings>('/api/company/selling/legacy-prices/dismiss').then((r) => r.data),
}
