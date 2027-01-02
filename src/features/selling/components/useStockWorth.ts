import { api } from '@/api/client'
import { useApiQuery } from '@/data/useApiQuery'
import { usePlace } from '@/features/branches/usePlace'
import { viewingAreaParams, viewingBranchId } from '@/features/branches/viewingBranch'

export interface StockWorth {
  valueAtCost: number
  valueAtSellingPrice: number
  activeProductCount: number
  productsWithoutCost: number
  productsWithoutSellingPrice: number
}

/** What the stock at the branch being looked at is worth (V51). Only for VIEW_ANALYTICS, as the API. */
export function useStockWorth(enabled: boolean) {
  const place = usePlace()
  return useApiQuery<StockWorth>({
    queryKey: ['stock-worth', ...place.key],
    queryFn: () => api.get<StockWorth>('/api/analytics/stock-worth', { params: { branchId: viewingBranchId(), ...viewingAreaParams() } }).then((r) => r.data),
    fallbackError: "Couldn't work out what the stock is worth.",
    enabled: enabled && place.ready,
    staleTime: 60_000,
  })
}
