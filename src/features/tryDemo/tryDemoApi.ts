import { api } from '@/api/client'
import type { TenantLoginResponse } from '@/types/auth'
import { API_BASE_URL } from '@/marketing/config'

/**
 * "Try the demo" (TRY_THE_DEMO_PLAN.md, version 1). The browser keeps a random key: with it the API finds this
 * browser's own demo, so asking again opens the same one instead of a new one.
 */

/** Cloudflare Turnstile's public site key. The "Try the demo" button shows only on builds that have one. */
export const TURNSTILE_SITE_KEY = (import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined) || undefined

export type DemoStateName = 'NONE' | 'WAITING' | 'IN' | 'ENDED'

/** Which demo the visitor chose on /try (version 4): "Restaurant, hotel or bar" or "Shop, supermarket or other business". */
export type DemoKind = 'RESTAURANT' | 'SHOP'

/** "restaurant" or "shop", for the words around the demo. */
export function kindWord(kind: DemoKind | undefined): string {
  return kind === 'SHOP' ? 'shop' : 'restaurant'
}

export interface DemoState {
  state: DemoStateName
  session?: TenantLoginResponse
  idleMinutes?: number
  /** 1 = next, while waiting. */
  position?: number
  readyInMinutes?: number
  /** What the fill is doing, while waiting. */
  progress?: string
  /** Every demo is taken right now. */
  busy?: boolean
  /** VISITOR, IDLE, DAY, LEFT, GONE, SIGNED_UP - when it has ended. */
  endedHow?: string
  /** The kind of demo, while waiting or in it. */
  kind?: DemoKind
}

const BROWSER_KEY = 'pp.demoBrowserKey'
const VISITOR_DEMO = 'pp.visitorDemo'

/** This browser's demo key, made the first time it's asked for. */
export function browserKey(): string {
  try {
    const existing = localStorage.getItem(BROWSER_KEY)
    if (existing) return existing
    const made = `${crypto.randomUUID()}-${crypto.randomUUID()}`
    localStorage.setItem(BROWSER_KEY, made)
    return made
  } catch {
    // No storage: a key for this page only. Asking again from a new page starts a new demo.
    return `${crypto.randomUUID()}-${crypto.randomUUID()}`
  }
}

/** This browser's demo key if it has ever asked for a demo; never makes one (signup sends it, version 3). */
export function existingBrowserKey(): string | undefined {
  try {
    return localStorage.getItem(BROWSER_KEY) ?? undefined
  } catch {
    return undefined
  }
}

export interface VisitorDemoMark {
  clientId: string
  idleMinutes: number
  /** Absent on a mark made before version 4: the restaurant. */
  kind?: DemoKind
}

/** Which company in this browser is a visitor demo, so the app shows the demo bar there. */
export function visitorDemoMark(): VisitorDemoMark | null {
  try {
    const raw = localStorage.getItem(VISITOR_DEMO)
    return raw ? (JSON.parse(raw) as VisitorDemoMark) : null
  } catch {
    return null
  }
}

export function setVisitorDemoMark(mark: VisitorDemoMark | null): void {
  try {
    if (mark) localStorage.setItem(VISITOR_DEMO, JSON.stringify(mark))
    else localStorage.removeItem(VISITOR_DEMO)
  } catch {
    // Nothing to remember it in.
  }
}

/** The API's own words when it refuses, fit to show. */
async function post(path: string, body: unknown): Promise<DemoState> {
  let response: Response
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
  } catch {
    throw new Error("We couldn't reach Procurepaddy. Check your connection and try again.")
  }
  if (!response.ok) {
    const message = await response
      .json()
      .then((data: { message?: string }) => data.message)
      .catch(() => undefined)
    throw new Error(message ?? 'Something went wrong. Please try again.')
  }
  return response.json() as Promise<DemoState>
}

export const tryDemoApi = {
  info: (): Promise<{ available: boolean; idleMinutes: number }> =>
    fetch(`${API_BASE_URL}/api/public/demo`).then((response) => {
      if (!response.ok) throw new Error(`demo ${response.status}`)
      return response.json()
    }),
  /** A new demo of the kind chosen needs the Turnstile token; going back to this browser's own doesn't. */
  start: (turnstileToken: string | null, kind: DemoKind) =>
    post('/api/public/demo/start', { browserKey: browserKey(), turnstileToken, kind }),
  status: () => post('/api/public/demo/status', { browserKey: browserKey() }),
  /** From inside the demo: the sign-in stops now and the demo is deleted. */
  end: () => api.post<{ ended: boolean }>('/api/demo/end').then((r) => r.data),
  /** The visitor did something (at most once a minute): keeps the demo from ending as unused. */
  seen: () => api.post('/api/demo/seen').then(() => undefined),
  /** "Try it as" (version 2): the demo's people, owner first. */
  people: () => api.get<DemoPerson[]>('/api/demo/people').then((r) => r.data),
  /** Signed in as that person of this demo, no password (checked on the server). */
  switchTo: (userId: string) => api.post<TenantLoginResponse>('/api/demo/switch', { userId }).then((r) => r.data),
}

/** One of the demo's people, by role first (owner, 2026-12-04). */
export interface DemoPerson {
  userId: string
  role: string
  /** "All branches" for the owner, else the branches they work at. */
  where?: string
  /** What they can do, in one line. */
  can: string
  name: string
  /** The person the visitor is using the app as now. */
  current: boolean
}

/** "2 hours", "45 minutes", "1 hour 30 minutes". */
export function formatMinutes(minutes: number): string {
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  const h = hours === 0 ? '' : `${hours} hour${hours === 1 ? '' : 's'}`
  const m = rest === 0 ? '' : `${rest} minute${rest === 1 ? '' : 's'}`
  return [h, m].filter(Boolean).join(' ')
}
