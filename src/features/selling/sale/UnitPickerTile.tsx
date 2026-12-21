import { ChevronDown, Plus } from 'lucide-react'
import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import type { Product, UnitOfMeasureOption, UnitOption } from '@/features/products/types'
import { formatNumber } from '@/features/products/unitCopy'
import { formatMoney } from '@/features/selling/money'
import { unitWord, usualPrice } from '@/features/selling/sale/saleLine'

/** How wide the unit list is: the units, not the screen (owner, 2026-12-21). */
const MENU_WIDTH_PX = { phone: 220, wide: 248 }
/** How long the list takes to shrink back into its product (index.css `.unit-menu-out`). */
export const UNIT_MENU_CLOSE_MS = 160

/**
 * A product sold in more than one unit, on the till (Look 9, owner 2026-12-21): the same size as every other product.
 * Once a unit of it is in the sale, that unit sits in it as a card - tap the card for one more of it. Behind the card,
 * an edge peeks out for each other unit in the sale, and a blue line names them. Tap anywhere else on the product and
 * its units drop down from it; picking one adds it, the list shrinks back into the product and the card pops to the
 * unit picked, so it is clear where the choice went.
 */
export function UnitPickerTile({
  product,
  options,
  counts,
  lastLabel,
  catalogue,
  open,
  closing,
  pop,
  onToggle,
  onAdd,
  tourId,
}: {
  /** At the branch's prices. */
  product: Product
  /** The units it is sold in, in order (V123); the first is the one it opens in. */
  options: UnitOption[]
  /** How many of each unit are in the sale, by unit label. */
  counts: Map<string, number>
  /** The unit last picked for it on this till, if it is still in the sale. */
  lastLabel?: string
  catalogue: UnitOfMeasureOption[]
  open: boolean
  closing: boolean
  /** Flips on each add, to play the card's pop again. */
  pop: boolean
  onToggle: () => void
  onAdd: (unitLabel: string) => void
  tourId?: string
}) {
  const tileRef = useRef<HTMLDivElement>(null)
  const openerRef = useRef<HTMLButtonElement>(null)
  const firstItemRef = useRef<HTMLButtonElement>(null)
  // Which side the list lines up with, and where its pointer sits: under the middle of the product.
  const [place, setPlace] = useState<{ right: boolean; half: number }>({ right: false, half: 60 })

  useLayoutEffect(() => {
    if (!open || closing) return
    const tile = tileRef.current
    if (!tile) return
    const box = tile.getBoundingClientRect()
    const grid = tile.closest('ul')?.getBoundingClientRect()
    const width = window.matchMedia('(min-width: 1024px)').matches ? MENU_WIDTH_PX.wide : MENU_WIDTH_PX.phone
    setPlace({ right: grid != null && box.left + width > grid.right, half: box.width / 2 })
    firstItemRef.current?.focus({ preventScroll: true })
    // A list opened low on the screen comes into view - once it has grown: while it springs out it measures smaller.
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const timer = window.setTimeout(
      () => firstItemRef.current?.closest('[data-unit-menu]')?.scrollIntoView({ block: 'nearest', behavior: reduce ? 'auto' : 'smooth' }),
      reduce ? 0 : 300,
    )
    return () => window.clearTimeout(timer)
  }, [open, closing])

  const inSale = options.filter((option) => (counts.get(option.label) ?? 0) > 0)
  const front = inSale.find((option) => option.label === lastLabel) ?? inSale[inSale.length - 1]
  const behind = inSale.filter((option) => option !== front)
  const countOf = (option: UnitOption) => counts.get(option.label) ?? 0
  const priceOf = (option: UnitOption) => {
    const price = usualPrice(product, option)
    return price == null ? 'No price' : formatMoney(price)
  }
  const opening = options[0]
  const openingPrice = usualPrice(product, opening)
  const total = inSale.reduce((sum, option) => sum + countOf(option), 0)

  const menuStyle: CSSProperties = {
    transformOrigin: place.right ? `calc(100% - ${place.half}px) -10px` : `${place.half}px -10px`,
    ...(place.right ? { right: 0 } : { left: 0 }),
  }
  const pointerStyle: CSSProperties = place.right ? { right: place.half - 6 } : { left: place.half - 6 }

  return (
    <li data-unit-open={open || undefined} className={`relative ${open ? 'z-30' : ''}`}>
      <div
        ref={tileRef}
        className={`relative h-28 rounded-2xl border transition-[transform,background-color,border-color,box-shadow] duration-150 active:scale-[0.97] lg:h-[7.5rem] ${
          open && !closing
            ? 'border-primary-700 bg-white shadow-[0_0_0_1px_var(--color-primary-700)]'
            : total > 0
              ? 'border-primary-200 bg-primary-50'
              : 'border-neutral-200 bg-white hover:border-neutral-300'
        }`}
      >
        <button
          ref={openerRef}
          type="button"
          data-tour={tourId}
          aria-haspopup="true"
          aria-expanded={open && !closing}
          aria-label={`${product.name}: pick a unit, ${options.length} units${total > 0 ? `, ${total} in the sale` : ''}`}
          onClick={onToggle}
          className="absolute inset-0 rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
        />
        <div className="pointer-events-none absolute inset-0 flex flex-col gap-0.5 p-2 lg:p-2.5">
          <div className="flex items-start justify-between gap-1">
            <span className="line-clamp-2 text-sm leading-tight font-medium text-neutral-900 lg:text-[0.95rem]">{product.name}</span>
            <ChevronDown
              aria-hidden="true"
              className={`unit-chevron h-4 w-4 shrink-0 text-neutral-500 ${open && !closing ? 'rotate-180' : ''}`}
            />
          </div>
          {behind.length > 0 && (
            <span className="truncate text-xs font-semibold text-primary-700">
              + {behind.map((option) => `${formatNumber(countOf(option))} ${unitWord(product, option, countOf(option), catalogue)}`).join(', ')}
            </span>
          )}
          <span className="flex-1" />
          {front ? (
            <span className="relative block pt-1.5">
              {behind.length > 1 && (
                <span aria-hidden="true" className="absolute inset-x-3 top-0 h-7 rounded-[10px] border border-primary-200 bg-[#e3edff]" />
              )}
              <span aria-hidden="true" className={`absolute inset-x-1.5 h-7 rounded-[11px] border border-primary-300 bg-[#f2f6ff] ${behind.length > 0 ? 'top-[3px]' : 'hidden'}`} />
              <button
                type="button"
                onClick={() => onAdd(front.label)}
                aria-label={`One more ${product.name}, ${front.label}, ${countOf(front)} in the sale`}
                className={`${pop ? 'unit-pop-a' : 'unit-pop-b'} pointer-events-auto relative flex min-h-11 w-full flex-col justify-center rounded-xl border border-primary-300 bg-white px-2 py-1 text-left transition-transform duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 active:scale-95`}
              >
                <span className="truncate text-xs font-semibold text-neutral-900 lg:text-sm">{front.label}</span>
                <span className="flex items-baseline justify-between gap-1">
                  <span className="truncate text-xs text-neutral-600 tabular-nums">{priceOf(front)}</span>
                  <span className="shrink-0 text-xs font-bold text-primary-700 tabular-nums">× {formatNumber(countOf(front))}</span>
                </span>
              </button>
            </span>
          ) : (
            <span className="flex flex-col">
              <span className="text-[0.7rem] text-neutral-500">{options.length} units</span>
              <span className="truncate text-xs text-neutral-600 tabular-nums lg:text-sm">
                {openingPrice != null ? `${formatMoney(openingPrice)} a ${unitWord(product, opening, 1, catalogue)}` : 'No price'}
              </span>
            </span>
          )}
        </div>
      </div>

      {open && (
        <div
          data-unit-menu
          role="group"
          aria-label={`${product.name} units`}
          style={menuStyle}
          className={`${closing ? 'unit-menu-out' : 'unit-menu-in'} absolute top-[calc(100%+10px)] w-[13.75rem] rounded-[14px] border border-neutral-200 bg-white p-1.5 shadow-[0_14px_34px_rgba(23,27,36,0.16),0_2px_6px_rgba(23,27,36,0.08)] lg:w-[15.5rem]`}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.stopPropagation()
              onToggle()
              openerRef.current?.focus()
            }
          }}
        >
          <span aria-hidden="true" style={pointerStyle} className="absolute -top-1.5 h-3 w-3 rotate-45 border-t border-l border-neutral-200 bg-white" />
          <span className="block px-2.5 pt-1.5 pb-1 text-xs text-neutral-600">{product.name}: pick a unit</span>
          {options.map((option, index) => {
            const count = countOf(option)
            return (
              <button
                key={option.label}
                ref={index === 0 ? firstItemRef : undefined}
                type="button"
                onClick={() => onAdd(option.label)}
                aria-label={`Add ${product.name}, ${option.label}, ${priceOf(option)}${count > 0 ? `, ${count} in the sale` : ''}`}
                style={{ animationDelay: `${40 + index * 30}ms` }}
                className="unit-menu-item flex min-h-12 w-full items-center justify-between gap-2.5 rounded-[10px] px-2.5 py-1.5 text-left hover:bg-neutral-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 active:bg-primary-50"
              >
                <span className="flex min-w-0 flex-col">
                  <span className="truncate text-sm font-semibold text-neutral-900">{option.label}</span>
                  <span className="text-xs text-neutral-600 tabular-nums">{priceOf(option)}</span>
                </span>
                {count > 0 ? (
                  <span className="flex h-[1.625rem] min-w-[1.625rem] shrink-0 items-center justify-center rounded-full bg-primary-700 px-1.5 text-[0.8rem] font-bold text-white tabular-nums">
                    {formatNumber(count)}
                  </span>
                ) : (
                  <span aria-hidden="true" className="flex h-[1.625rem] w-[1.625rem] shrink-0 items-center justify-center rounded-full bg-neutral-100 text-primary-700">
                    <Plus className="h-3.5 w-3.5" strokeWidth={2.4} />
                  </span>
                )}
              </button>
            )
          })}
        </div>
      )}
    </li>
  )
}
