import { Fragment, type ReactNode } from 'react'
import { ArrowRight, PackageCheck, Truck } from 'lucide-react'
import { Link } from 'react-router-dom'
import { OrderStatusBadge } from '@/components/OrderStatusBadge'
import type { ResolvedIncoming } from '@/features/orders/incomingStock'
import { StockBar } from '@/features/products/components/StockBar'
import { StockFigure } from '@/features/products/components/StockFigure'
import { useUnitOfMeasureOptions } from '@/features/products/hooks/useUnitOfMeasureOptions'
import type { Product, StockMovement } from '@/features/products/types'
import {
  formatNumber,
  formatQuantity,
  formatQuantityEcho,
  pluraliseUnitNoun,
  stockUnitWord,
  unitNoun,
} from '@/features/products/unitCopy'
import {
  countedBreakdown,
  countInOptions,
  fromBaseQuantity,
  productsOwnUnits,
  resolveUnitSymbol,
  stockUnitLabel,
  unitKey,
  unitOptionsForProduct,
} from '@/features/products/unitSet'

export interface StockBreakdownPanelProps {
  product: Product
  incoming: ResolvedIncoming
  /** Stock in / Stock out / Count, rendered by the page; shown here from a laptop up (a phone has its own bar). */
  actions?: ReactNode
  /** The newest movement, for "Received 400 kg from Alaba Depot · today 10:42". */
  lastMovement?: StockMovement | null
  /**
   * "₦5,000 / carton" - shown beside the stock for a product that is sold (SELLING_PRICE_PLAN.md
   * §6.6). Absent when the company does not sell or the product has no price.
   */
  sellingPrice?: string | null
  /** Whose figure the headline is, when the top bar names areas (Part 3.6): "in the Kitchen", "in your areas". */
  where?: string | null
}

/** "today 10:42", "yesterday 18:05", "Tue 09:30", "3 Oct" — close enough to place it, no further. */
function shortWhen(iso: string): string {
  const when = new Date(iso)
  const now = new Date()
  const time = when.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
  const days = Math.round((new Date(now.toDateString()).getTime() - new Date(when.toDateString()).getTime()) / 86_400_000)
  if (days === 0) return `today ${time}`
  if (days === 1) return `yesterday ${time}`
  if (days > 1 && days < 7) return `${when.toLocaleDateString(undefined, { weekday: 'short' })} ${time}`
  return when.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
}

/** The last thing that happened to this stock, as a sentence. */
function lastMovementLine(movement: StockMovement, unit: string): string {
  const quantity = Math.abs(movement.quantity)
  const amount = `${formatNumber(quantity)} ${stockUnitWord(unit, quantity)}`
  const when = shortWhen(movement.occurredAt ?? movement.createdAt)
  if (movement.movementType === 'IN') {
    return `Received ${amount}${movement.companyVendorName ? ` from ${movement.companyVendorName}` : ''} · ${when}`
  }
  if (movement.movementType === 'OUT') {
    return `${amount} went out${movement.note ? ` · ${movement.note}` : ''} · ${when}`
  }
  if (movement.movementType === 'MOVE') {
    return `Moved ${amount}, ${movement.areaName ?? '—'} → ${movement.toAreaName ?? '—'} · ${when}`
  }
  // The note names the other branch and the waybill: "Sent to Oshodi on WB-BOL-0042".
  if (movement.movementType === 'TRANSFER_OUT' || movement.movementType === 'TRANSFER_IN') {
    return `${movement.movementType === 'TRANSFER_OUT' ? '−' : '+'}${amount}${movement.note ? ` · ${movement.note}` : ''} · ${when}`
  }
  return movement.quantity === 0
    ? `Counted, no change · ${when}`
    : `Counted: ${movement.quantity > 0 ? '+' : '−'}${amount} · ${when}`
}

/**
 * The full answer to "how much of this do I actually have?".
 *
 * Two figures, side by side, that must never be confused:
 *   • **On hand** — usable today. Neutral/dark, the dominant number, because it is the one every
 *     operational decision is made against.
 *   • **Incoming** — paid for, en route, unusable. Amber, visually subordinate, and labelled
 *     "pending delivery" in words rather than left to a colour to imply.
 *
 * Their sum is shown once, greyed and explicitly captioned "after you confirm receipt", so the
 * reader can see the future position without ever mistaking it for the present one.
 *
 * <h2>Every figure here carries its stock unit</h2>
 * It did not. This panel's headline was a bare `1000` in 3xl type — `UNIT_UX_REMEDIATION_PLAN.md`
 * §3's P2, and the single most prominent violation of `UNIT_UX_CONTRACT.md` §7.2 in the app: the
 * one number a user looks at before every operational decision, with nothing on screen saying
 * whether it meant kilograms or bags. On a product configured as a 50 kg bag those two readings
 * are a factor of fifty apart.
 *
 * The unit is set in smaller, lighter type on the same baseline as the number rather than in the
 * same 3xl weight, because it is a label on the figure, not part of it — "1,000 kg" must not read
 * as a bigger number than "1,000". That is Odoo's inventory-on-hand card and Zoho's item detail
 * treatment, and it is why the caption line above stays plain prose: the unit belongs to the
 * number, not to the heading.
 */
export function StockBreakdownPanel({ product, incoming, actions, lastMovement, sellingPrice, where }: StockBreakdownPanelProps) {
  const { options: unitOfMeasureOptions } = useUnitOfMeasureOptions()
  const hasIncoming = incoming.quantity > 0

  // Every quantity on this panel — on hand, incoming, the sum, and each order line — is in the
  // product's stock unit, so one label is resolved once and reused rather than re-derived per
  // figure. Falls back to "units" for a product that never got a stock unit set (contract §2.1's
  // single-entry set), which is at least honest about being unitless.
  const productUnits = unitOptionsForProduct(product, unitOfMeasureOptions)
  const unitLabel = stockUnitLabel(productUnits)
  // The symbol the unit list gives the stock unit ("kg", "Piece"), for the hero figure and bar.
  const unitSymbol = resolveUnitSymbol(product.unitOfMeasure, unitOfMeasureOptions)

  /**
   * The headline reading in the units this product is counted in - "14 bags + 51 points + 0.5 kg" for 1,337 kg
   * (owner, 2026-12-03; was the default pack alone, "14 bags + 77 kg"). Mixed units round nothing, so the line says
   * exactly what is there and cannot disagree with the shelf.
   */
  // The units it's counted in (owner, 2026-12-03), biggest first, each as many whole ones as fit, the rest in the
  // stock unit: "14 bags + 51 points + 0.5 kg". No units ticked: its pack and its usual unit, as a count opens.
  const counted = countedBreakdown(product.quantityOnHand, countInOptions(product, productUnits))
  const countedKeys = new Set((counted?.parts ?? []).map((part) => unitKey(part.unit)))
  const countedLine = counted && (
    <>
      ={' '}
      {[
        ...counted.parts.map((part) => `${formatNumber(part.count)} ${pluraliseUnitNoun(unitNoun(part.unit), part.count)}`),
        ...(counted.left > 0 ? [`${formatNumber(counted.left)} ${unitLabel}`] : []),
      ].map((text, index) => (
        // Each part whole on one line; a narrow screen wraps between parts, never inside "51 points".
        <Fragment key={text}>
          {index > 0 && ' '}
          <span className="whitespace-nowrap">{index > 0 ? `+ ${text}` : text}</span>
        </Fragment>
      ))}
    </>
  )

  const packEquivalents = productsOwnUnits(productUnits)
    .filter((option) => option.isPack && option.factorToStockUnit > 0)
    // A unit already in the line above would print the same fact twice, and the two would disagree
    // whenever there is a remainder.
    .filter((option) => !countedKeys.has(unitKey(option)))
    .map((option) => ({ code: option.code, inPacks: fromBaseQuantity(product.quantityOnHand, option), option }))
    .filter((line) => Number.isInteger(line.inPacks) && line.inPacks > 0)
    // `formatQuantityEcho` rather than a hand-built `= ${...}`: the same two characters now open
    // the product form's opening-stock echo and the price-tier form's stored-quantity line, and
    // one helper is what stops them drifting into three spellings of the same idea.
    .map((line) => ({ code: line.code, text: formatQuantityEcho(line.inPacks, unitNoun(line.option)) }))

  return (
    <div className="rounded-lg border border-neutral-200 bg-white p-5">
      {/* The buttons sit beside the figures only where there's room for both (xl); narrower, beside them squeezed
          each column to a few letters and the text ran into the next (owner, 2026-12-03), so they go underneath. */}
      <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
        <div className="grid min-w-0 flex-1 grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <p className="text-sm text-neutral-500">On hand {where ? where : '— usable now'}</p>
            {/* The hero figure (plan §2: "the number is the hero"), the same component as every
                list row, at its largest (B2). The stock-unit figure stays the headline: it is the
                auditable number. Under it, the packs it is bought and sold in — the default pack in
                mixed form ("2 bags + 20 kg"), then any pack it divides into evenly — because nobody
                counts 1,600 kg of rice, they count 20 bags. */}
            <div className="mt-2">
              <StockFigure
                quantity={product.quantityOnHand}
                unit={unitSymbol}
                size="lg"
                productId={product.id}
                pack={
                  countedLine || packEquivalents.length > 0 ? (
                    <>
                      {countedLine}
                      {packEquivalents.map((line, index) => (
                        <Fragment key={line.code}>
                          {(countedLine || index > 0) && ' '}
                          <span className="whitespace-nowrap">{countedLine || index > 0 ? `· ${line.text}` : line.text}</span>
                        </Fragment>
                      ))}
                    </>
                  ) : null
                }
              />
            </div>
            {product.lowStockThreshold != null && product.lowStockThreshold > 0 && (
              <div className="mt-3 flex flex-col gap-1">
                <StockBar
                  quantity={product.quantityOnHand}
                  threshold={product.lowStockThreshold}
                  low={product.isLowStock}
                  unit={unitSymbol}
                  size="hero"
                />
                <p className="text-xs tabular-nums text-neutral-500" aria-hidden="true">
                  Alert at {formatNumber(product.lowStockThreshold)} {stockUnitWord(unitSymbol, product.lowStockThreshold)}
                </p>
              </div>
            )}
            <p className="mt-1 text-xs text-neutral-500">Available to pick, sell or use today.</p>
          </div>

          {/* The quieter facts beside the figure (C2): what is on the way, what is promised, and the
              last thing that happened. Each only when there is something to say — a big grey
              "0 kg incoming" on every product was noise. Never added into the figure. */}
          {(hasIncoming || (product.expectedQuantity ?? 0) > 0 || (product.transferOnTheWay ?? 0) > 0 || lastMovement || sellingPrice) && (
          <dl className="flex flex-col gap-3 text-sm sm:border-l sm:border-neutral-100 sm:pl-5">
            {hasIncoming && (
              <div>
                <dt className="flex items-center gap-1.5 text-warning-800">
                  <Truck className="h-3.5 w-3.5" aria-hidden="true" />
                  Incoming — bought, not yet received
                </dt>
                <dd className="mt-0.5 font-semibold tabular-nums text-warning-900">
                  {formatNumber(incoming.quantity)} {stockUnitWord(unitSymbol, incoming.quantity)} on the way
                </dd>
              </div>
            )}
            {product.transferOnTheWay != null && product.transferOnTheWay > 0 && (
              <div data-transfer-on-the-way>
                <dt className="flex items-center gap-1.5 text-neutral-500">
                  <Truck className="h-3.5 w-3.5" aria-hidden="true" />
                  From another branch
                </dt>
                <dd className="mt-0.5 font-semibold tabular-nums text-neutral-900">
                  {formatNumber(product.transferOnTheWay)} {stockUnitWord(unitSymbol, product.transferOnTheWay)} on the way
                </dd>
              </div>
            )}
            {product.expectedQuantity != null && product.expectedQuantity > 0 && (
              <div>
                <dt className="text-neutral-500">Expected from a supplier</dt>
                <dd className="mt-0.5 font-medium tabular-nums text-neutral-800">
                  {formatNumber(product.expectedQuantity)} {stockUnitWord(unitSymbol, product.expectedQuantity)}
                </dd>
              </div>
            )}
            {sellingPrice && (
              <div>
                <dt className="text-neutral-500">Selling price</dt>
                <dd className="mt-0.5 font-medium tabular-nums text-neutral-900">{sellingPrice}</dd>
              </div>
            )}
            {lastMovement && (
              <div>
                <dt className="text-neutral-500">Last movement</dt>
                <dd className="mt-0.5 text-neutral-800" data-last-movement>
                  {lastMovementLine(lastMovement, unitSymbol)}
                </dd>
              </div>
            )}
          </dl>
          )}
        </div>

        {actions && <div className="hidden flex-wrap gap-2 md:flex xl:shrink-0">{actions}</div>}
      </div>

      {hasIncoming && (
        <div className="mt-4 border-t border-neutral-100 pt-3">
          <p className="text-sm text-neutral-500">
            <span className="font-medium text-neutral-700">
              {formatQuantity(product.quantityOnHand + incoming.quantity, unitLabel)}
            </span>{' '}
            after you confirm receipt of everything that is on its way.
          </p>

          {incoming.orders.length > 0 && (
            <ul className="mt-3 flex flex-col gap-2">
              {incoming.orders.map((line) => (
                <li
                  key={`${line.orderId}-${line.catalogProductId}`}
                  className="flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-md border border-neutral-200 px-3 py-2"
                >
                  <Link
                    to={`/app/orders/${line.orderId}`}
                    className="text-sm font-medium text-primary-700 hover:underline"
                  >
                    {line.orderNumber}
                  </Link>
                  <OrderStatusBadge status={line.status} />
                  <span className="text-sm text-neutral-600">{formatQuantity(line.quantity, unitLabel)}</span>
                  {line.awaitingReceipt && (
                    <Link
                      to={`/app/orders/${line.orderId}`}
                      className="ml-auto inline-flex items-center gap-1.5 rounded-md bg-warning-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-warning-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-warning-500"
                    >
                      <PackageCheck className="h-3.5 w-3.5" aria-hidden="true" />
                      Confirm receipt
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          )}

          {/* The per-order breakdown needs the order that created the stock. When the quantity came
              straight off the product row and no matching open order was scanned, say so rather
              than showing an empty list that reads like a bug. */}
          {incoming.ordersUnknown && (
            <Link
              to="/app/orders"
              className="mt-3 inline-flex items-center gap-1.5 text-sm font-medium text-primary-600 hover:underline"
            >
              Find the orders bringing this stock
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          )}
        </div>
      )}
    </div>
  )
}
