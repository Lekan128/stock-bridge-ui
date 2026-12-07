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
}

export const PHONE_COUNTRIES: PhoneCountry[] = [
  { code: 'ng', name: 'Nigeria', callingCode: '234', example: '0803 123 4567', trunkZero: true },
  { code: 'rw', name: 'Rwanda', callingCode: '250', example: '078 812 3456', trunkZero: true },
  { code: 'gh', name: 'Ghana', callingCode: '233', example: '024 123 4567', trunkZero: true },
  { code: 'ke', name: 'Kenya', callingCode: '254', example: '0712 345 678', trunkZero: true },
  { code: 'ug', name: 'Uganda', callingCode: '256', example: '0712 345 678', trunkZero: true },
  { code: 'tz', name: 'Tanzania', callingCode: '255', example: '0712 345 678', trunkZero: true },
  { code: 'za', name: 'South Africa', callingCode: '27', example: '071 234 5678', trunkZero: true },
  { code: 'cm', name: 'Cameroon', callingCode: '237', example: '6 71 23 45 67', trunkZero: false },
  { code: 'bj', name: 'Benin', callingCode: '229', example: '01 90 01 12 34', trunkZero: false },
  { code: 'tg', name: 'Togo', callingCode: '228', example: '90 11 22 33', trunkZero: false },
  { code: 'ci', name: 'Côte d’Ivoire', callingCode: '225', example: '07 01 23 45 67', trunkZero: false },
  { code: 'sn', name: 'Senegal', callingCode: '221', example: '77 123 45 67', trunkZero: false },
  { code: 'gb', name: 'United Kingdom', callingCode: '44', example: '07700 900123', trunkZero: true },
  { code: 'us', name: 'United States or Canada', callingCode: '1', example: '201 555 0123', trunkZero: false },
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
