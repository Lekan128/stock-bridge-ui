import type { LinkDays, SharedLinkItem } from '@/features/share/types'

export interface LinkDraft {
  name: string
  showsPrices: boolean
  /** Null on an edit: leave when it ends as it is. */
  days: LinkDays | null
  items: (SharedLinkItem & { typed: string })[]
}

export function draftItems(items: SharedLinkItem[]): LinkDraft['items'] {
  return items.map((item) => ({ ...item, typed: grouped(item.price) }))
}

/** A price as the box shows it: 5,000,000, so a missing or extra zero is easy to see. */
export function grouped(value: number | null | undefined): string {
  return value == null ? '' : value.toLocaleString('en-NG', { maximumFractionDigits: 2 })
}

/** What was typed, tidied when the box is left: "5000,000" reads back as 5,000,000. Left alone if it isn't a number. */
export function tidyTyped(text: string): string {
  const value = money(text)
  return value == null ? text : grouped(value)
}

function money(text: string): number | null {
  const cleaned = text.replace(/[,\s₦]/g, '')
  if (cleaned === '') return null
  const value = Number(cleaned)
  return Number.isFinite(value) && value >= 0 ? value : null
}

/** The items as the API takes them: a typed price only from someone who may set prices. */
export function itemsInput(draft: LinkDraft, canPrice: boolean) {
  return draft.items.map((item) => ({
    productId: item.productId,
    ...(canPrice && draft.showsPrices ? { price: money(item.typed) } : {}),
  }))
}

