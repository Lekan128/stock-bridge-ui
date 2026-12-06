import { superAdminApi } from '@/api/superAdminClient'

/** `GET /api/superadmin/visitor-demos` - Try the demo's companies (TRY_THE_DEMO_PLAN.md). */
export interface VisitorDemosSummary {
  available: boolean
  /** Why visitors can't start demos on this server, when they can't. */
  unavailableReason?: string
  idleMinutes: number
  /** How many restaurants are kept ready. */
  ready: number
  /** How many shops are kept ready (version 4). */
  shopReady: number
  /** Demo companies at most, ready ones included. */
  maxTotal: number
  readyNow: number
  /** Of readyNow, the shops. */
  readyShops: number
  filling: number
  inUse: number
  ending: number
  waiting: number
  startedToday: number
  endedToday: number
  averageMinutesToday?: number
  /** Kept after the visit records are deleted (a day after each visit ends). */
  last30Days: { opened: number; openedShop: number; waited: number; leftWaiting: number; signedUp: number; averageMinutes?: number }
  fillStep?: string
  changes: { oldMinutes: number; newMinutes: number; by?: string; at: string }[]
}

export const visitorDemosApi = {
  get: () => superAdminApi.get<VisitorDemosSummary>('/api/superadmin/visitor-demos').then((r) => r.data),
  setIdleMinutes: (idleMinutes: number) =>
    superAdminApi
      .put<VisitorDemosSummary>('/api/superadmin/visitor-demos/settings', { idleMinutes })
      .then((r) => r.data),
}
