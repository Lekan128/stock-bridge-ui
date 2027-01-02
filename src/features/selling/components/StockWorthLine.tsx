import { PERMISSIONS } from '@/auth/permissions'
import { useAuth } from '@/auth/useAuth'
import { useStockWorth } from '@/features/selling/components/useStockWorth'
import { useSellingPolicy } from '@/features/selling/useSellingPolicy'
import { formatMoneyCompact } from '@/utils/money'

/**
 * "Stock worth ₦4.2m at cost, ₦5.1m at your prices (40 have no selling price)" - one line above the
 * Inventory list, not a row of tiles (`SELLING_PRICE_PLAN.md` §6.5). For a company that sells, and
 * only to people who see the company's figures (VIEW_ANALYTICS, as the API).
 */
export function StockWorthLine() {
  const { user } = useAuth()
  const { recordsSales } = useSellingPolicy()
  const canSee = recordsSales && user?.type === 'tenant' && user.permissions.includes(PERMISSIONS.VIEW_ANALYTICS)
  const { data } = useStockWorth(canSee)
  if (!canSee || !data || data.activeProductCount === 0) return null
  const missing = data.productsWithoutSellingPrice
  return (
    <p className="text-sm text-neutral-600" data-stock-worth>
      Stock worth <span className="font-medium tabular-nums text-neutral-900">{formatMoneyCompact(data.valueAtCost)}</span> at cost,{' '}
      <span className="font-medium tabular-nums text-neutral-900">{formatMoneyCompact(data.valueAtSellingPrice)}</span> at your prices
      {missing > 0 && ` (${missing.toLocaleString()} ${missing === 1 ? 'has' : 'have'} no selling price)`}.
    </p>
  )
}
