/**
 * The money formatters for the whole app, so nothing else ever builds an Intl.NumberFormat for money.
 *
 * Two kinds (SIGNUP_SETUP_PLAN.md step 2, owner 2026-12-07):
 * - `formatMoney*`: the signed-in company's currency, picked once at signup and kept with the session (offline too).
 *   Every workspace screen uses these. Each currency keeps its own standard: Naira with kobo, Rwandan francs whole.
 * - `formatNaira*`: always Naira. The marketplace, checkout, suppliers' pages and the marketing site are in Naira
 *   whoever is looking, so they keep these.
 *
 * `en-NG` is pinned rather than the visitor's locale: the `1,234,567.89` grouping is part of the product, and a browser
 * set to de-DE would otherwise write `1.234.567,89`. `narrowSymbol` gives the sign people write ("₦", "RF"), the same
 * as the server's text.
 */

const NAIRA = 'NGN'
const PLACEHOLDER = '—'

/** The session profile's key (utils/storage.ts), read once here so the very first paint is in the right currency. */
const SESSION_PROFILE_KEY = 'sb.sessionProfile.v1'

function rememberedCurrency(): string {
  try {
    const raw = typeof localStorage === 'undefined' ? null : localStorage.getItem(SESSION_PROFILE_KEY)
    const code = raw ? (JSON.parse(raw) as { client?: { currency?: unknown } } | null)?.client?.currency : null
    return typeof code === 'string' && /^[A-Z]{3}$/.test(code) ? code : NAIRA
  } catch {
    return NAIRA
  }
}

let current = rememberedCurrency()

/** Set by the sign-in (AuthContext) whenever the company changes; anything not a currency code is Naira. */
export function setMoneyCurrency(code: string | null | undefined): void {
  current = typeof code === 'string' && /^[A-Z]{3}$/.test(code) ? code : NAIRA
}

/** "NGN", "RWF": the signed-in company's currency. */
export function moneyCurrency(): string {
  return current
}

const formatters = new Map<string, Intl.NumberFormat>()

function formatter(kind: 'standard' | 'whole' | 'compact' | 'working', currency: string): Intl.NumberFormat {
  const key = `${kind}:${currency}`
  let found = formatters.get(key)
  if (!found) {
    const base: Intl.NumberFormatOptions = { style: 'currency', currency, currencyDisplay: 'narrowSymbol' }
    const decimals = currencyDecimals(currency)
    const options: Intl.NumberFormatOptions =
      kind === 'whole'
        ? { ...base, minimumFractionDigits: 0, maximumFractionDigits: 0 }
        : kind === 'compact'
          ? { ...base, notation: 'compact', minimumFractionDigits: 0, maximumFractionDigits: 1 }
          : kind === 'working'
            ? { ...base, minimumFractionDigits: decimals, maximumFractionDigits: Math.max(decimals, 2) }
            : { ...base, minimumFractionDigits: decimals, maximumFractionDigits: decimals }
    found = new Intl.NumberFormat('en-NG', options)
    formatters.set(key, found)
  }
  return found
}

/** How many decimals a currency is written with: 2 for Naira, 0 for Rwandan francs. */
export function currencyDecimals(currency: string = current): number {
  return new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits ?? 2
}

const CURRENCY_NAMES: Record<string, string> = { NGN: 'Naira', RWF: 'Rwandan francs' }

/** "Naira", "Rwandan francs", "Kenyan Shilling": a currency's name, as signup and SuperAdmin show it. */
export function currencyName(code: string): string {
  if (CURRENCY_NAMES[code]) return CURRENCY_NAMES[code]
  try {
    return new Intl.DisplayNames(['en'], { type: 'currency' }).of(code) ?? code
  } catch {
    return code
  }
}

/** "₦", "RF": the sign before an amount, for a field's label or a column heading. */
export function currencySign(currency: string = current): string {
  return formatter('whole', currency).formatToParts(0).find((part) => part.type === 'currency')?.value ?? currency
}

function blank(value: number | null | undefined): value is null | undefined {
  return value == null || Number.isNaN(value)
}

/** `1234567.891` → `₦1,234,567.89`, `RF 1,234,568`. Null/undefined/NaN render as an em dash. */
export function formatMoney(value: number | null | undefined): string {
  return blank(value) ? PLACEHOLDER : formatter('standard', current).format(value)
}

/** `150000` → `₦150,000`. Thresholds and round figures. */
export function formatMoneyWhole(value: number | null | undefined): string {
  return blank(value) ? PLACEHOLDER : formatter('whole', current).format(value)
}

/** `1234567.891` → `₦1.2M`. Chart axes, tooltips and compact tiles only. */
export function formatMoneyCompact(value: number | null | undefined): string {
  return blank(value) ? PLACEHOLDER : formatter('compact', current).format(value)
}

/**
 * A working figure, like a cost per gram: keeps up to two decimals even in a currency written whole (`RF 0.35`,
 * `RF 2,600`), and is otherwise the same as {@link formatMoney} (`₦2,600.00`).
 */
export function formatMoneyWorking(value: number | null | undefined): string {
  return blank(value) ? PLACEHOLDER : formatter('working', current).format(value)
}

/** Always Naira: `₦1,234,567.89`. The marketplace, checkout and the marketing site. */
export function formatNaira(value: number | null | undefined): string {
  return blank(value) ? PLACEHOLDER : formatter('standard', NAIRA).format(value)
}

/** Always Naira, whole: `₦150,000`. Marketplace thresholds and marketing copy. */
export function formatNairaWhole(value: number | null | undefined): string {
  return blank(value) ? PLACEHOLDER : formatter('whole', NAIRA).format(value)
}

/** Always Naira, compact: `₦1.2M`. Marketplace and platform charts. */
export function formatNairaCompact(value: number | null | undefined): string {
  return blank(value) ? PLACEHOLDER : formatter('compact', NAIRA).format(value)
}
