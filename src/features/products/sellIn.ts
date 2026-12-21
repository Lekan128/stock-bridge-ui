import type { UnitOption } from '@/features/products/types'
import { unitKey } from '@/features/products/unitSet'

/**
 * "Sell in" on a product's Price step (SELL_IN_UNITS_PLAN.md, V123): which of its units it is sold in, and the one a
 * sale opens in. Held as what was turned off, so a unit added later starts on, as every unit did before.
 */
export interface SellInDraft {
  /** Unit keys turned off, lower case. */
  off: string[]
  /** The unit key a sale opens in, lower case; null: the main price's unit. */
  opener: string | null
}

export const SELL_IN_UNTOUCHED: SellInDraft = { off: [], opener: null }

export const keyOf = (option: UnitOption): string => unitKey(option).toLowerCase()

/** The draft from what the product has: units missing from a list it has are off; its first opens the till. */
export function sellInDraftFrom(sellIn: string[] | null | undefined, options: UnitOption[]): SellInDraft {
  const chosen = (sellIn ?? []).map((key) => key.toLowerCase())
  if (chosen.length === 0) return SELL_IN_UNTOUCHED
  return {
    off: options.map(keyOf).filter((key) => !chosen.includes(key)),
    opener: chosen[0],
  }
}

/** The units it is sold in, the one a sale opens in first, then the rest in the product's own order. */
export function soldOptions(draft: SellInDraft, options: UnitOption[], mainKey: string): UnitOption[] {
  const on = options.filter((option) => !draft.off.includes(keyOf(option)))
  const opener =
    on.find((option) => keyOf(option) === draft.opener) ?? on.find((option) => keyOf(option) === mainKey) ?? on[0]
  return opener ? [opener, ...on.filter((option) => option !== opener)] : []
}

/** What the request carries: empty while every unit is on and nothing was moved (every unit, as before V123). */
export function sellInList(draft: SellInDraft, sold: UnitOption[]): string[] {
  if (draft.off.length === 0 && draft.opener == null) return []
  return sold.map(unitKey)
}

/** A price typed as text, or null: blank, or not a number of 0 or more. */
export function typedMoney(typed: string | undefined): number | null {
  const clean = (typed ?? '').replace(/,/g, '').trim()
  if (clean === '') return null
  const value = Number(clean)
  return Number.isFinite(value) && value >= 0 ? value : null
}

/** One of `option` worked out from a price per `main` - what a blank row shows, to the kobo. */
export function workedOut(mainPrice: number | null, main: UnitOption | null, option: UnitOption): number | null {
  if (mainPrice == null || main == null || main.factorToStockUnit <= 0) return null
  return Math.round(((mainPrice * option.factorToStockUnit) / main.factorToStockUnit) * 100) / 100
}

/** Prices by unit key from the product (any case), as the form's text by lower-case key. */
export function priceTexts(prices: Record<string, number> | null | undefined): Record<string, string> {
  const texts: Record<string, string> = {}
  for (const [key, value] of Object.entries(prices ?? {})) texts[key.toLowerCase()] = String(value)
  return texts
}

/** The typed prices of the sold units other than the main one, by the unit's key as the server names it. */
export function unitPricesOut(
  texts: Record<string, string>,
  sold: UnitOption[],
  mainKey: string,
): Record<string, number> {
  const out: Record<string, number> = {}
  for (const option of sold) {
    const key = keyOf(option)
    if (key === mainKey) continue
    const value = typedMoney(texts[key])
    if (value != null) out[unitKey(option)] = value
  }
  return out
}
