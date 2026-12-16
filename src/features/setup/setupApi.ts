import { api } from '@/api/client'

export type BusinessKind = 'RESTAURANT' | 'SHOP'

/** Step 3, "What you'll use": the lines that can be off. Absent means off (the API omits nulls). */
export interface SetupFeatures {
  areas?: boolean
  recordSales?: boolean
  madeHere?: boolean
  bills?: boolean
  tables?: boolean
  tickets?: boolean
  charges?: boolean
  countCash?: boolean
  branchPrices?: boolean
  /** Share products (V120): on for shops (owner, 2026-12-16). */
  shareProducts?: boolean
  /** Groups (V119): off for every kind; it shows up when a product is copied. */
  groups?: boolean
}

/** GET /api/setup (V117, SetupService.State). */
export interface SetupState {
  /** Absent for a company from before set-up; 1 to 3 while unfinished; 4 once finished. */
  step?: number
  kind?: BusinessKind
  /** Step 2's names so far, or the company's branches. Main first. */
  branches: string[]
  /** Step 3's answers so far; absent until it is answered. */
  features?: SetupFeatures
  /** What step 3 starts with: RESTAURANT, SHOP, and NONE when step 1 was skipped. */
  suggested: Record<BusinessKind | 'NONE', SetupFeatures>
}

export const setupApi = {
  get: () => api.get<SetupState>('/api/setup').then((r) => r.data),

  /** Next, Back and "Finish later": keeps the answers and where set-up stands; changes nothing in the company. */
  save: (progress: { step?: number; kind?: BusinessKind | null; branches?: string[]; features?: SetupFeatures }) =>
    api.put<SetupState>('/api/setup', progress).then((r) => r.data),

  /** "Start with these", or a skipped last step (no features): applies every answer at once. */
  finish: (body: { kind?: BusinessKind | null; branches?: string[] | null; features?: SetupFeatures | null }) =>
    api.post<SetupState>('/api/setup/finish', body).then((r) => r.data),
}
