import { Link } from 'react-router-dom'
import { PartsBar } from '@/components/summary/bars'
import { CardLink, SummaryCard } from '@/components/summary/SummaryCard'
import { formatNumber } from '@/features/products/unitCopy'
import { useStockWorth } from '@/features/selling/components/useStockWorth'
import { formatMoney } from '@/features/selling/money'

export interface StockCounts {
  /** Active products, all of them. */
  all: number
  OK: number
  LOW: number
  OUT: number
}

const SEGMENTS = [
  { key: 'OK', label: 'Well stocked', color: 'bg-neutral-400' },
  { key: 'LOW', label: 'Low', color: 'bg-warning-500' },
  { key: 'OUT', label: 'Out', color: 'bg-danger-600' },
] as const

/**
 * How the stock stands: every active product split well / low / out, each count opening that list. The counts are the
 * phone's own, so they answer offline. What it all cost is only asked for, and shown, with `seesMoney` (VIEW_ANALYTICS).
 */
export function StockCard({ counts, seesMoney, seesMovements }: { counts: StockCounts | null; seesMoney: boolean; seesMovements: boolean }) {
  const worth = useStockWorth(seesMoney).data
  return (
    <SummaryCard title="Stock" link={{ to: '/app/products', label: 'Open inventory' }}>
      {seesMoney && worth && (
        <div className="mb-4">
          <p className="text-3xl font-semibold text-neutral-900 tabular-nums" data-stock-cost>
            {formatMoney(worth.valueAtCost)}
          </p>
          <p className="mt-1 text-sm text-neutral-600">
            What your stock cost you
            {worth.productsWithoutCost > 0 && ` (${formatNumber(worth.productsWithoutCost)} ${worth.productsWithoutCost === 1 ? 'product has' : 'products have'} no cost)`}
          </p>
        </div>
      )}
      {!counts ? (
        <div className="h-24 animate-pulse rounded-md bg-neutral-100" />
      ) : (
        <>
          <PartsBar parts={SEGMENTS.map((segment) => ({ ...segment, value: counts[segment.key] }))} />
          <ul className="mt-2">
            {SEGMENTS.map((segment) => (
              <li key={segment.key}>
                <Link
                  to={`/app/products?stockStatus=${segment.key}`}
                  data-health={segment.key}
                  className="flex min-h-10 items-center justify-between gap-3 rounded-sm text-sm hover:underline focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:outline-none"
                >
                  <span className="flex items-center gap-2 text-neutral-800">
                    <span className={`h-2.5 w-2.5 shrink-0 rounded-sm ${segment.color}`} aria-hidden="true" />
                    {segment.label}
                  </span>
                  <span className="font-semibold text-neutral-900 tabular-nums">{formatNumber(counts[segment.key])}</span>
                </Link>
              </li>
            ))}
          </ul>
          <p className="mt-1 text-[13px] text-neutral-500 tabular-nums">{formatNumber(counts.all)} active products</p>
        </>
      )}
      {seesMovements && (
        <div className="mt-3 border-t border-neutral-100 pt-4">
          <CardLink to="/app/stock-movements" label="See what came in and went out" />
        </div>
      )}
    </SummaryCard>
  )
}
