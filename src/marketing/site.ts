/**
 * What every marketing page says about itself to search engines, link previews and AI crawlers
 * (LANDING_PAGE_PLAN.md §5). Rendered into each page's <head> at build time by
 * `scripts/prerender.mjs`, so a crawler reads it without running JavaScript.
 */

/** The canonical origin. Set SITE_URL at build time for staging; production is the default. */
export const DEFAULT_SITE_URL = 'https://procurepaddy.com'

/**
 * The team's WhatsApp, in one place (owner, 2026-12-04): every "WhatsApp us" on the site and in the app reads it. Set
 * VITE_WHATSAPP_NUMBER at build time (Netlify) to change it everywhere; written any way, e.g. "+234 818 410 3312".
 */
const WHATSAPP_RAW = (import.meta.env.VITE_WHATSAPP_NUMBER as string | undefined)?.trim() || '+234 818 410 3312'
const WHATSAPP_DIGITS = WHATSAPP_RAW.replace(/\D/g, '')

/** As people read it: "+234 818 410 3312". */
export const WHATSAPP_NUMBER = WHATSAPP_DIGITS.length === 13 && WHATSAPP_DIGITS.startsWith('234')
  ? `+234 ${WHATSAPP_DIGITS.slice(3, 6)} ${WHATSAPP_DIGITS.slice(6, 9)} ${WHATSAPP_DIGITS.slice(9)}`
  : WHATSAPP_RAW
export const WHATSAPP_URL = `https://wa.me/${WHATSAPP_DIGITS}`

/** A chat with the team with a message already typed; the visitor can change it before sending. */
export function whatsAppUs(text: string): string {
  return `${WHATSAPP_URL}?text=${encodeURIComponent(text)}`
}

export interface PageMeta {
  /** The path, e.g. `/` or `/pricing`. */
  path: string
  title: string
  description: string
}

export const HOME: PageMeta = {
  path: '/',
  // The H1 sells (conversion rule 2); the keyword lives here, where search engines weigh it most.
  title: 'Inventory App for Nigerian Shops & Warehouses | Procurepaddy',
  description:
    'Know what is in your shop and who recorded what, even with no network. Procurepaddy records every bag, carton and piece on your staff’s phones.',
}

/** With the founding offer on, the search result sells it too (plan §5: the result is an ad). */
export const HOME_FOUNDING: PageMeta = {
  ...HOME,
  description:
    'Know what is in your shop and who recorded what, even offline. We load your products in 24 hours. Free for 12 months for the first 100 shops.',
}

export interface HeadOptions {
  siteUrl: string
  /** Google Search Console's HTML-tag verification code, if set. */
  googleVerification?: string
  /** Bing Webmaster Tools' verification code, if set. */
  bingVerification?: string
}

function escapeHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

export interface HeadExtras {
  faq?: { question: string; answer: string }[]
  /** Home › Guides › This guide. Becomes BreadcrumbList JSON-LD. */
  breadcrumbs?: { name: string; path: string }[]
  /** More JSON-LD for this page (Article, VideoObject, Product offers…). */
  jsonLd?: object[]
}

/** The page's <head> tags: title, description, canonical, social cards, verification, JSON-LD. */
export function headTags(
  page: PageMeta,
  options: HeadOptions,
  extras?: { question: string; answer: string }[] | HeadExtras,
): string {
  const { faq, breadcrumbs, jsonLd: more = [] } = Array.isArray(extras) ? { faq: extras } : (extras ?? {})
  const origin = options.siteUrl.replace(/\/$/, '')
  const url = `${origin}${page.path === '/' ? '/' : page.path}`
  const image = `${origin}/icons/og-1200x630.png`
  const jsonLd = [
    {
      '@context': 'https://schema.org',
      '@type': 'Organization',
      name: 'Procurepaddy',
      url: origin,
      logo: `${origin}/icons/pwa-512.png`,
      contactPoint: { '@type': 'ContactPoint', telephone: WHATSAPP_NUMBER.replace(/\s/g, ''), contactType: 'customer support', areaServed: 'NG' },
    },
    { '@context': 'https://schema.org', '@type': 'WebSite', name: 'Procurepaddy', url: origin },
    {
      '@context': 'https://schema.org',
      '@type': 'SoftwareApplication',
      name: 'Procurepaddy',
      applicationCategory: 'BusinessApplication',
      operatingSystem: 'Android, iOS, Web',
      description: page.description,
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'NGN' },
    },
    // No rich result since May 2026, but a clear, citable answer for search and AI (plan §3).
    ...(faq
      ? [
          {
            '@context': 'https://schema.org',
            '@type': 'FAQPage',
            mainEntity: faq.map((item) => ({
              '@type': 'Question',
              name: item.question,
              acceptedAnswer: { '@type': 'Answer', text: item.answer },
            })),
          },
        ]
      : []),
    ...(breadcrumbs && breadcrumbs.length > 0
      ? [
          {
            '@context': 'https://schema.org',
            '@type': 'BreadcrumbList',
            itemListElement: [{ name: 'Home', path: '/' }, ...breadcrumbs].map((crumb, index) => ({
              '@type': 'ListItem',
              position: index + 1,
              name: crumb.name,
              item: `${origin}${crumb.path}`,
            })),
          },
        ]
      : []),
    ...more.map((item) => ({ '@context': 'https://schema.org', ...item })),
  ]
  const tags = [
    `<title>${escapeHtml(page.title)}</title>`,
    `<meta name="description" content="${escapeHtml(page.description)}" />`,
    `<link rel="canonical" href="${url}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="Procurepaddy" />`,
    `<meta property="og:title" content="${escapeHtml(page.title)}" />`,
    `<meta property="og:description" content="${escapeHtml(page.description)}" />`,
    `<meta property="og:url" content="${url}" />`,
    `<meta property="og:image" content="${image}" />`,
    `<meta property="og:locale" content="en_NG" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    options.googleVerification ? `<meta name="google-site-verification" content="${escapeHtml(options.googleVerification)}" />` : '',
    options.bingVerification ? `<meta name="msvalidate.01" content="${escapeHtml(options.bingVerification)}" />` : '',
    `<script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, '\\u003c')}</script>`,
  ]
  return tags.filter(Boolean).join('\n    ')
}

/** The site's origin-relative address for a JSON-LD `url`, given the build's origin. */
export function absolute(options: HeadOptions, path: string): string {
  return `${options.siteUrl.replace(/\/$/, '')}${path}`
}
