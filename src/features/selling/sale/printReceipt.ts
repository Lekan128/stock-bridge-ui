import type { ReceiptSize } from '@/features/selling/types'

/**
 * Marks the page as printing one thing on one paper, until it's done. A roll printer cuts its own margins and length,
 * so a roll says only "no margins"; a full page is A4 with margins. index.css lays each size out.
 */
export function printOn(page: 'sale-receipt' | 'tickets', size: ReceiptSize, finished?: () => void) {
  const root = document.documentElement
  root.dataset.page = page
  root.dataset.paper = size
  const rule = document.createElement('style')
  rule.textContent = size === 'A4' && page === 'sale-receipt' ? '@page { size: A4; margin: 14mm; }' : '@page { margin: 0; }'
  document.head.append(rule)
  const done = () => {
    window.removeEventListener('afterprint', done)
    rule.remove()
    if (root.dataset.page === page) {
      delete root.dataset.page
      delete root.dataset.paper
    }
    finished?.()
  }
  window.addEventListener('afterprint', done)
  window.print()
}

/** Prints the `PrintableReceipt` on the page, and only it. */
export function printReceipt(size: ReceiptSize) {
  const logo = size === 'A4' ? document.querySelector<HTMLImageElement>('.sale-print img') : null
  if (!logo || logo.complete) {
    printOn('sale-receipt', size)
    return
  }
  // The logo is still on its way: a moment for it, then print with or without.
  let printed = false
  const go = () => {
    if (printed) return
    printed = true
    printOn('sale-receipt', size)
  }
  logo.addEventListener('load', go, { once: true })
  logo.addEventListener('error', go, { once: true })
  window.setTimeout(go, 1500)
}
