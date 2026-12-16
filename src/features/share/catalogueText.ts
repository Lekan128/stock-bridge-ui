import { catalogueUrl } from '@/features/share/api'
import type { PublicCatalogue, PublicProduct } from '@/features/share/types'
import { normaliseName } from '@/utils/normaliseName'

/** How many products the WhatsApp message names before "+ N more" (§9.1: keep it short). */
const MESSAGE_NAMES = 10

/**
 * "iPhone 13 256GB Blue" in the group "iPhone 13" reads "256GB Blue" on its card (§4). The group's name is matched
 * ignoring capitals, spaces and dashes; a name that doesn't start with it is shown whole.
 */
export function optionLabel(name: string, group: string | undefined): string {
  if (!group) return name
  const want = normaliseName(group)
  if (!want) return name
  for (let end = 1; end <= name.length; end++) {
    const head = normaliseName(name.slice(0, end))
    if (head === want) {
      const rest = name.slice(end).replace(/^[\s\-–—·:,/]+/, '')
      return rest || name
    }
    if (!want.startsWith(head)) break
  }
  return name
}

/** "/ kg" after a price, except for things counted one by one. */
export function perUnit(unit: string | undefined): string {
  if (!unit) return ''
  const word = unit.trim().toLowerCase()
  return word === 'piece' || word === 'pieces' || word === 'pcs' || word === 'each' ? '' : ` / ${word}`
}

export function whatsappLink(number: string, text: string): string {
  return `https://wa.me/${number}?text=${encodeURIComponent(text)}`
}

/** The one message sent on WhatsApp: the products asked about, then the link (§9.1). */
export function askMessage(catalogue: PublicCatalogue, products: PublicProduct[], money: (n: number) => string, url = catalogueUrl(catalogue.name)): string {
  const lines = products.slice(0, MESSAGE_NAMES).map((product) => {
    const price = catalogue.showsPrices && product.price != null ? ` (${money(product.price)}${perUnit(product.priceUnit)})` : ''
    return `• ${product.name}${price}`
  })
  if (products.length > MESSAGE_NAMES) lines.push(`+ ${products.length - MESSAGE_NAMES} more`)
  return [greeting(catalogue.companyName), ...lines, '', url].join('\n')
}


/** How the message starts. */
export function greeting(company: string): string {
  return `Hello ${company}, I'd like to ask about:`
}
