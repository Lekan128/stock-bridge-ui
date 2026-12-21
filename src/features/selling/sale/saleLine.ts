import type { Product, UnitOption, UnitOfMeasureOption } from '@/features/products/types'
import { parseMoneyInput } from '@/features/selling/money'
import { formatNumber, pluraliseUnitNoun, stockUnitWord, unitNoun } from '@/features/products/unitCopy'
import { productsOwnUnits, resolveUnitSymbol, stockUnitOption, unitKey, unitOptionsForProduct } from '@/features/products/unitSet'

/**
 * One line of a sale being put together (`SELLING_PRICE_PLAN.md` §6.1). Kept as a draft on the
 * phone, so a closed app keeps the customer's items - hence a plain object with the product in it.
 */
export interface SaleLine {
  key: string
  product: Product
  /** The unit counted in, by its label (unique within a product's set; a code can repeat). */
  unitLabel: string
  /** Whole units of `unitLabel` - the stock-out takes a whole number. */
  quantity: number
  /** A price each the seller typed, or null to use the usual price. */
  priceTyped: string | null
  /** A total for the whole line the seller typed ("the six for 10,800"), or null. Wins over the price. */
  totalTyped: string | null
  /** Why the server refused this line when the sale was recorded - shown on it until it is changed. */
  problem?: string
  /** On a table's bill (V99): a side's meal - the key of its line, sent or not. */
  withKey?: string
  /** On a table's bill: the note for the kitchen ("No pepper"). */
  note?: string
}

export function unitsFor(product: Product, catalogue: UnitOfMeasureOption[]): UnitOption[] {
  return productsOwnUnits(unitOptionsForProduct(product, catalogue))
}

/**
 * The units it is sold in (V123, SELL_IN_UNITS_PLAN.md), in the order set on the product - what a line's unit
 * dropdown lists. None set: every unit, as before. `keep`: a line already in a unit that isn't sold in any more keeps
 * it in the list, so the dropdown still says what it is.
 */
export function sellOptions(product: Pick<Product, 'sellIn'>, options: UnitOption[], keep?: UnitOption): UnitOption[] {
  const chosen = (product.sellIn ?? [])
    .map((key) => options.find((option) => unitKey(option).toLowerCase() === key.toLowerCase()))
    .filter((option): option is UnitOption => option != null)
  if (chosen.length === 0) return options
  return keep && !chosen.some((option) => option.label === keep.label) ? [...chosen, keep] : chosen
}

/**
 * The unit a new line opens in: the first it is sold in (V123); else the one its usual price was typed per
 * ("5,000 a carton" opens as 1 carton at 5,000, not 1 piece at 208.33); else the stock unit.
 */
export function openingUnit(product: Product, options: UnitOption[]): UnitOption {
  const sold = sellOptions(product, options)
  if ((product.sellIn ?? []).length > 0 && sold.length > 0) return sold[0]
  return (
    options.find((option) => !option.isStockUnit && option.code === product.unitPriceEnteredUnit) ??
    stockUnitOption(options)
  )
}

/** A price typed for one of this unit (V123): "KEG:10" at 70,000. Undefined: worked out from the main price. */
export function ownPrice(product: Pick<Product, 'unitPrices'>, option: UnitOption): number | undefined {
  const prices = product.unitPrices
  if (!prices) return undefined
  const key = unitKey(option).toLowerCase()
  const found = Object.entries(prices).find(([other]) => other.toLowerCase() === key)
  return found ? found[1] : undefined
}

/** Whether the main price was typed per this unit - per the stock unit when typed per none. */
export function isMainPriceUnit(product: Pick<Product, 'unitPriceEntered' | 'unitPriceEnteredUnit'>, option: UnitOption): boolean {
  return product.unitPriceEntered != null && product.unitPriceEnteredUnit
    ? option.code === product.unitPriceEnteredUnit
    : option.isStockUnit
}

export function optionOf(line: SaleLine, options: UnitOption[]): UnitOption {
  return options.find((option) => option.label === line.unitLabel) ?? stockUnitOption(options)
}

/**
 * The usual price for one of `option`: exactly as typed when it was typed per this unit; else its own price (V123);
 * else the per-stock-unit price times the unit's size, to the kobo. Null when the product has no price.
 */
export function usualPrice(product: Product, option: UnitOption): number | null {
  if (product.unitPriceEntered != null && !option.isStockUnit && product.unitPriceEnteredUnit === option.code) {
    return product.unitPriceEntered
  }
  const own = ownPrice(product, option)
  if (own != null) return own
  if (product.unitPrice == null) return null
  return Math.round(product.unitPrice * option.factorToStockUnit * 100) / 100
}

const parse = parseMoneyInput

/**
 * What `quantity` of `option` comes to at the usual price, worked from the price AS TYPED: 24 pieces
 * of a "₦5,000 a carton" product are ₦5,000, not 24 × ₦208.33 = ₦4,999.92. Null with no price.
 */
export function usualAmount(product: Product, option: UnitOption, options: UnitOption[], quantity: number): number | null {
  // Its own price (V123): a keg at 70,000 is 70,000 a keg, whatever the portions come to.
  const own = isMainPriceUnit(product, option) ? undefined : ownPrice(product, option)
  if (own != null) return Math.round(own * quantity * 100) / 100
  const typedUnit =
    product.unitPriceEntered != null && product.unitPriceEnteredUnit
      ? options.find((o) => !o.isStockUnit && o.code === product.unitPriceEnteredUnit)
      : undefined
  if (typedUnit && product.unitPriceEntered != null) {
    return Math.round(((product.unitPriceEntered * quantity * option.factorToStockUnit) / typedUnit.factorToStockUnit) * 100) / 100
  }
  if (product.unitPrice == null) return null
  return Math.round(product.unitPrice * option.factorToStockUnit * quantity * 100) / 100
}

/** The price each the line is sold at: typed, derived from a typed total, or the usual one. */
export function priceEach(line: SaleLine, option: UnitOption): number | null {
  const total = parse(line.totalTyped)
  if (total != null && line.quantity > 0) return Math.round((total / line.quantity) * 100) / 100
  return line.priceTyped != null ? parse(line.priceTyped) : usualPrice(line.product, option)
}

/**
 * What the line comes to - a typed total exactly; price each × quantity when a price was typed;
 * else the usual price, worked from the price as typed so a carton's pieces add up to the carton.
 * Null with no price.
 */
export function lineAmount(line: SaleLine, option: UnitOption, options?: UnitOption[]): number | null {
  const total = parse(line.totalTyped)
  if (total != null) return total
  if (line.priceTyped == null && options) return usualAmount(line.product, option, options, line.quantity)
  const each = priceEach(line, option)
  return each == null ? null : Math.round(each * line.quantity * 100) / 100
}

/** Whether the line is sold at less than its usual price - said quietly, never as a warning. */
export function belowUsual(line: SaleLine, option: UnitOption): number | null {
  const usual = usualPrice(line.product, option)
  const each = priceEach(line, option)
  if (usual == null || each == null || each >= usual - 0.005) return null
  return usual
}

/** "bags", "carton", "kg" - the word for `quantity` of this unit of the product. */
export function unitWord(product: Pick<Product, 'unitOfMeasure'>, option: UnitOption, quantity: number, catalogue: UnitOfMeasureOption[]): string {
  return option.isStockUnit
    ? stockUnitWord(resolveUnitSymbol(product.unitOfMeasure, catalogue), quantity)
    : pluraliseUnitNoun(unitNoun(option), quantity)
}

/** "2 bags", "1 carton", "3 kg" - the line's quantity in the unit it was sold in. */
export function quantityText(line: SaleLine, catalogue: UnitOfMeasureOption[]): string {
  const option = optionOf(line, unitsFor(line.product, catalogue))
  return `${formatNumber(line.quantity)} ${unitWord(line.product, option, line.quantity, catalogue)}`
}


/** A line's name: "Mango · kg" when the product sells in several units, so two lines of it never read as a mistake. */
export function lineName(line: SaleLine, catalogue: UnitOfMeasureOption[]): string {
  const options = unitsFor(line.product, catalogue)
  const option = optionOf(line, options)
  return sellOptions(line.product, options, option).length > 1 ? `${line.product.name} · ${option.label}` : line.product.name
}

/** Whether the line at `index` is a side right under its meal or another of that meal's sides: it shares their band. */
export function joinsUp(lines: SaleLine[], index: number): boolean {
  const line = lines[index]
  const above = lines[index - 1]
  if (!line?.withKey || !above) return false
  return above.key === line.withKey || above.withKey === line.withKey
}

/** Lines taken off together - a plate and its add-ons - each with the place it had. */
export type Removed = { line: SaleLine; at: number }[]

/** "Jollof rice & chicken" - or "Jollof rice & chicken and its 2 add-ons" when they went with it. */
export function takenOffText(removed: Removed): string {
  const [first, ...rest] = removed.map((gone) => gone.line)
  const plate = removed.find((gone) => !gone.line.withKey)?.line ?? first
  const others = rest.length
  return others === 0 ? plate.product.name : `${plate.product.name} and its ${others === 1 ? 'add-on' : `${others} add-ons`}`
}
