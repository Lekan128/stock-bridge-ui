import { superAdminApi } from '@/api/superAdminClient'

/** One currency on the signup list (V116, SIGNUP_SETUP_PLAN.md step 2). */
export interface SignupCurrency {
  code: string
  /** "₦", "RF": as the server writes it in emails and spreadsheets. */
  sign: string
  decimals: number
  onAtSignup: boolean
  /** Companies in this currency. One in use is never removed, only turned off for new signups. */
  companies: number
  addedAt: string
}

export const currenciesApi = {
  list: () => superAdminApi.get<SignupCurrency[]>('/api/superadmin/currencies').then((r) => r.data),
  /** Added off, so how it shows can be checked before anyone can pick it. */
  add: (code: string) => superAdminApi.post<SignupCurrency[]>('/api/superadmin/currencies', { code }).then((r) => r.data),
  setOnAtSignup: (code: string, onAtSignup: boolean) =>
    superAdminApi.put<SignupCurrency[]>(`/api/superadmin/currencies/${code}`, { onAtSignup }).then((r) => r.data),
}
