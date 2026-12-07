/**
 * Countries for the sign-up form's WhatsApp number (SIGNUP_SETUP_PLAN.md, the first prospect outside
 * Nigeria, 2026-12-07). Short on purpose: West and East Africa first, then the few places owners
 * write from. A number from anywhere else is typed with its + code, which always works.
 *
 * `trunkZero`: local numbers there start with a 0 that drops after the country code (0788… is +250
 * 788…). Where the 0 is part of the number itself (Côte d'Ivoire, Benin) it stays.
 */
export interface PhoneCountry {
  code: string
  name: string
  callingCode: string
  example: string
  trunkZero: boolean
  /** The currency people there price in (ISO 4217): signup's "Prices in" default, when it is offered. */
  currency: string
}

export const PHONE_COUNTRIES: PhoneCountry[] = [
  { code: 'ng', name: 'Nigeria', callingCode: '234', example: '0803 123 4567', trunkZero: true, currency: 'NGN' },
  { code: 'rw', name: 'Rwanda', callingCode: '250', example: '078 812 3456', trunkZero: true, currency: 'RWF' },
  { code: 'gh', name: 'Ghana', callingCode: '233', example: '024 123 4567', trunkZero: true, currency: 'GHS' },
  { code: 'ke', name: 'Kenya', callingCode: '254', example: '0712 345 678', trunkZero: true, currency: 'KES' },
  { code: 'ug', name: 'Uganda', callingCode: '256', example: '0712 345 678', trunkZero: true, currency: 'UGX' },
  { code: 'tz', name: 'Tanzania', callingCode: '255', example: '0712 345 678', trunkZero: true, currency: 'TZS' },
  { code: 'za', name: 'South Africa', callingCode: '27', example: '071 234 5678', trunkZero: true, currency: 'ZAR' },
  { code: 'cm', name: 'Cameroon', callingCode: '237', example: '6 71 23 45 67', trunkZero: false, currency: 'XAF' },
  { code: 'bj', name: 'Benin', callingCode: '229', example: '01 90 01 12 34', trunkZero: false, currency: 'XOF' },
  { code: 'tg', name: 'Togo', callingCode: '228', example: '90 11 22 33', trunkZero: false, currency: 'XOF' },
  { code: 'ci', name: 'Côte d’Ivoire', callingCode: '225', example: '07 01 23 45 67', trunkZero: false, currency: 'XOF' },
  { code: 'sn', name: 'Senegal', callingCode: '221', example: '77 123 45 67', trunkZero: false, currency: 'XOF' },
  { code: 'gb', name: 'United Kingdom', callingCode: '44', example: '07700 900123', trunkZero: true, currency: 'GBP' },
  { code: 'us', name: 'United States or Canada', callingCode: '1', example: '201 555 0123', trunkZero: false, currency: 'USD' },
]

export const NIGERIA = PHONE_COUNTRIES[0]

/** The phone's time zone says the country better than anything else a browser offers without asking. */
const BY_TIME_ZONE: Record<string, string> = {
  'Africa/Lagos': 'ng',
  'Africa/Kigali': 'rw',
  'Africa/Accra': 'gh',
  'Africa/Nairobi': 'ke',
  'Africa/Kampala': 'ug',
  'Africa/Dar_es_Salaam': 'tz',
  'Africa/Johannesburg': 'za',
  'Africa/Douala': 'cm',
  'Africa/Porto-Novo': 'bj',
  'Africa/Lome': 'tg',
  'Africa/Abidjan': 'ci',
  'Africa/Dakar': 'sn',
  'Europe/London': 'gb',
  'America/New_York': 'us',
  'America/Chicago': 'us',
  'America/Denver': 'us',
  'America/Los_Angeles': 'us',
  'America/Toronto': 'us',
}

/** The country this phone seems to be in, from its time zone; Nigeria when there's no telling. */
export function guessCountry(): PhoneCountry {
  let zone = ''
  try {
    zone = Intl.DateTimeFormat().resolvedOptions().timeZone ?? ''
  } catch {
    // An old browser without time zones: Nigeria.
  }
  const code = BY_TIME_ZONE[zone]
  return PHONE_COUNTRIES.find((country) => country.code === code) ?? NIGERIA
}

export function phoneCountry(code: string | undefined): PhoneCountry {
  return PHONE_COUNTRIES.find((country) => country.code === code) ?? NIGERIA
}

/** Signup's starting currency: the phone's country's, when it is offered; otherwise Naira (always offered). */
export function defaultCurrency(offered: string[], countryCurrency: string): string {
  return offered.includes(countryCurrency) ? countryCurrency : 'NGN'
}
