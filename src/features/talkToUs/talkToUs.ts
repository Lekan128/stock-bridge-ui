import { WHATSAPP_NUMBER, whatsAppUs } from '@/marketing/site'
import { findNavItemForPath } from '@/layouts/navConfig'
import { EXTRA_PAGES } from '@/features/search/searchIndex'

/**
 * Talk to us (owner, 2026-12-21: "we want to always hear from users"). WhatsApp first, because that is where the team
 * replies fastest; the written message is for people who can't use it. One person answers, by name, with a promise.
 */
export const RESPONDER = 'Olalekan'
/** The promise on every screen: a reply in under 2 hours, or call. */
export const REPLY_PROMISE = 'in under 2 hours'
/** The number to call when a reply is late: the team's WhatsApp number, which takes calls too. */
export const CALL_NUMBER = WHATSAPP_NUMBER
export const CALL_LINK = `tel:${WHATSAPP_NUMBER.replace(/\s/g, '')}`

export const TALK_TO_US_PATH = '/app/talk-to-us'

/** Where someone was when they reached for help: the page's name as the menu says it, and its address. */
export interface Whereabouts {
  label?: string
  path: string
}

/** "Record a sale" for /app/sell, "Inventory" for a product's page: the menu's own names. */
export function pageLabelFor(pathname: string): string | undefined {
  const extra = EXTRA_PAGES.find((page) => page.path === pathname)
  if (extra) return extra.label
  return findNavItemForPath(pathname)?.label
}

export interface WhatsAppContext {
  /** Who is writing: their first name, else their login. */
  name: string
  companyName: string
  businessId: string
  where?: Whereabouts
  /** What they were doing, already said: a search that found nothing, an error they saw. */
  about?: string
}

/**
 * The first lines of the chat, typed for them: who, which company (with the Business ID the team looks it up by) and
 * the page, so they only add what's wrong. They can change it before sending.
 */
export function whatsAppText({ name, companyName, businessId, where, about }: WhatsAppContext): string {
  const page = where?.label ? ` I'm on ${where.label}.` : ''
  const lines = [`Hello Procurepaddy, this is ${name} at ${companyName} (Business ID ${businessId}).${page}`]
  if (about) lines.push(about)
  return `${lines.join(' ')}\n\n`
}

export function whatsAppHref(context: WhatsAppContext): string {
  return whatsAppUs(whatsAppText(context))
}
