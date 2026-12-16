import type { LinkDays, SharedLinkItem } from '@/features/share/types'

export interface LinkDraft {
  name: string
  showsPrices: boolean
  /** Null on an edit: leave when it ends as it is. */
  days: LinkDays | null
  items: (SharedLinkItem & { typed: string })[]
}

export function draftItems(items: SharedLinkItem[]): LinkDraft['items'] {
  return items.map((item) => ({ ...item, typed: item.price != null ? String(item.price) : '' }))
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

