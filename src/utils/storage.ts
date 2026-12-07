const REFRESH_TOKEN_KEY = 'sb.refreshToken'
const LAST_CLIENT_IDENTIFIER_KEY = 'sb.lastClientIdentifier'
const SUPERADMIN_REFRESH_TOKEN_KEY = 'sb.superadmin.refreshToken'
// Versioned in the key itself so a future shape change can be ignored rather than migrated —
// a stale anonymous cart is worth nothing and reading a mismatched shape would throw.
const CART_KEY = 'procurepal.cart.v1'

/**
 * Who was signed in on this device, as last confirmed by the server — enough to draw the
 * workspace (name, role, permissions, what kind of company) while the server can't be reached.
 *
 * Without it, a session could only be rebuilt by a successful `/refresh`, so opening the app in a
 * dead spot (or while the API was waking from a cold start) had nothing to show and fell back to
 * logging the user out. It holds no credential: the access token stays in memory only, and
 * nothing here lets anyone call the API. Permissions in it only decide what to RENDER; the server
 * re-checks every request. Versioned in the key, like the cart, so a shape change is ignored
 * rather than migrated.
 */
const SESSION_PROFILE_KEY = 'sb.sessionProfile.v1'

export interface StoredSessionProfile {
  user: { id: string; username: string; role: string; permissions: string[] }
  client: {
    id?: string
    identifier: string
    name?: string
    platformOwner: boolean
    clientType: 'COMPANY' | 'VENDOR'
    /** The company's currency (V116), so amounts are written right offline. Absent on older profiles: Naira. */
    currency?: string
  }
}

function readSessionProfile(): StoredSessionProfile | null {
  try {
    const raw = localStorage.getItem(SESSION_PROFILE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as StoredSessionProfile | null
    if (
      !parsed ||
      typeof parsed.user?.id !== 'string' ||
      !Array.isArray(parsed.user.permissions) ||
      typeof parsed.client?.identifier !== 'string'
    ) {
      return null
    }
    return parsed
  } catch {
    return null
  }
}

// The access token is intentionally never persisted here — it lives only in memory
// (see AuthContext) so a stolen localStorage dump can't be replayed as a live session.
//
// Tenant and super-admin sessions use entirely separate keys so the two can coexist in the
// same browser without either login clobbering the other — see superAdminAuthStorage below.
export const authStorage = {
  getRefreshToken: (): string | null => localStorage.getItem(REFRESH_TOKEN_KEY),
  setRefreshToken: (token: string): void => localStorage.setItem(REFRESH_TOKEN_KEY, token),

  // Persisted independently of login success so the login form can pre-fill it
  // even before the user has ever authenticated successfully.
  getLastClientIdentifier: (): string | null => localStorage.getItem(LAST_CLIENT_IDENTIFIER_KEY),
  setLastClientIdentifier: (identifier: string): void =>
    localStorage.setItem(LAST_CLIENT_IDENTIFIER_KEY, identifier),

  getSessionProfile: readSessionProfile,
  setSessionProfile: (profile: StoredSessionProfile): void => {
    try {
      localStorage.setItem(SESSION_PROFILE_KEY, JSON.stringify(profile))
    } catch {
      // Quota / private browsing: the only cost is not being able to open offline next time.
    }
  },

  clearSession: (): void => {
    localStorage.removeItem(REFRESH_TOKEN_KEY)
    localStorage.removeItem(SESSION_PROFILE_KEY)
  },

  /**
   * Calls `listener` when ANOTHER tab signs in, switches account or signs out (`storage` events
   * never fire in the tab that wrote). Null when signed out. Returns the unsubscribe.
   */
  onSessionProfileChange: (listener: (profile: StoredSessionProfile | null) => void): (() => void) => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === SESSION_PROFILE_KEY || event.key === null) listener(readSessionProfile())
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  },
}

export const superAdminAuthStorage = {
  getRefreshToken: (): string | null => localStorage.getItem(SUPERADMIN_REFRESH_TOKEN_KEY),
  setRefreshToken: (token: string): void => localStorage.setItem(SUPERADMIN_REFRESH_TOKEN_KEY, token),

  clearSession: (): void => {
    localStorage.removeItem(SUPERADMIN_REFRESH_TOKEN_KEY)
  },
}

/**
 * When the email-verification banner may come back, per user id.
 *
 * Dismissal persists across reloads but *expires*, and both halves are deliberate. It must
 * persist, because a banner that reappears on every navigation is noise the user learns to look
 * past — the opposite of what a one-off "your receipts are not being delivered" message needs.
 * It must expire, because the consequence does not: an unverified account keeps missing every
 * order receipt and payment confirmation for as long as it stays unverified, so permanent
 * dismissal would let someone silently opt out of ever being told again.
 *
 * A day is the interval because that is roughly the cadence at which the reminder is new
 * information — long enough that the user has had time to go and find the email, short enough
 * that they have not yet placed a week of orders they will never get receipts for. Verifying
 * removes the banner outright, so nobody who acts ever sees it a second time.
 */
const VERIFY_BANNER_DISMISSED_KEY = 'procurepal.emailVerifyBannerDismissed.v1'
const VERIFY_BANNER_DISMISS_MS = 24 * 60 * 60 * 1000

interface StoredBannerDismissal {
  userId: string
  until: number
}

export const emailVerificationStorage = {
  /** Keyed by user id so a shared browser never hides one person's banner for another's. */
  isBannerDismissed: (userId: string): boolean => {
    try {
      const raw = localStorage.getItem(VERIFY_BANNER_DISMISSED_KEY)
      if (!raw) return false
      const parsed = JSON.parse(raw) as StoredBannerDismissal | null
      if (!parsed || parsed.userId !== userId || typeof parsed.until !== 'number') return false
      return parsed.until > Date.now()
    } catch {
      return false
    }
  },

  dismissBanner: (userId: string): void => {
    try {
      const payload: StoredBannerDismissal = { userId, until: Date.now() + VERIFY_BANNER_DISMISS_MS }
      localStorage.setItem(VERIFY_BANNER_DISMISSED_KEY, JSON.stringify(payload))
    } catch {
      // Private browsing / quota. The banner then simply reappears next load, which is the
      // safe direction to fail in.
    }
  },
}

/**
 * When the iPhone "Add to Home Screen" hint may come back. A month: long enough not to nag, short
 * enough that someone who said "later" is reminded once offline use starts to matter to them.
 */
const INSTALL_HINT_DISMISSED_KEY = 'procurepaddy.installHintDismissedUntil.v1'
const INSTALL_HINT_DISMISS_MS = 30 * 24 * 60 * 60 * 1000

export const installHintStorage = {
  isDismissed: (): boolean => {
    try {
      const until = Number(localStorage.getItem(INSTALL_HINT_DISMISSED_KEY))
      return Number.isFinite(until) && until > Date.now()
    } catch {
      return false
    }
  },

  dismiss: (): void => {
    try {
      localStorage.setItem(INSTALL_HINT_DISMISSED_KEY, String(Date.now() + INSTALL_HINT_DISMISS_MS))
    } catch {
      // Private browsing / quota: the hint simply comes back next load.
    }
  },
}

const WELCOME_KEY = 'pp.welcome.v1'

/** What the first screen after sign-up tells a new owner: how they and their staff log in. */
export interface StoredWelcome {
  clientIdentifier: string
  username: string
  /** The WhatsApp number in +234 form: the owner can log in with it too. */
  phone?: string
  /** Came from a landing-page setup request: the team is loading their products. */
  fromSetup: boolean
}

/**
 * The welcome card on the dashboard after sign-up (LANDING_PAGE_PLAN.md §4: "Your Business ID is
 * mama-tee-stores; you'll use it to log in staff"). Kept until the owner dismisses it, on this
 * device only: it is a reminder, and the Business ID is also in Settings.
 */
export const welcomeStorage = {
  get: (): StoredWelcome | null => {
    try {
      const raw = localStorage.getItem(WELCOME_KEY)
      return raw ? (JSON.parse(raw) as StoredWelcome) : null
    } catch {
      return null
    }
  },

  set: (welcome: StoredWelcome): void => {
    try {
      localStorage.setItem(WELCOME_KEY, JSON.stringify(welcome))
    } catch {
      // Private browsing / quota: no welcome card, and nothing else is affected.
    }
  },

  clear: (): void => {
    try {
      localStorage.removeItem(WELCOME_KEY)
    } catch {
      // Nothing to do.
    }
  },
}

/** A line in the anonymous cart. Only ids and quantities — never prices, which go stale. */
export interface StoredCartLine {
  productId: string
  quantity: number
}

export interface StoredCart {
  items: StoredCartLine[]
  updatedAt: string
}

/**
 * The anonymous visitor's cart (contract §8). Authenticated companies use the server cart
 * instead — it is shared across the whole company and across devices, which localStorage
 * cannot be. On login the local cart is merged server-side and then cleared.
 *
 * Only CartContext may touch this; no component reads localStorage directly.
 */
export const cartStorage = {
  read: (): StoredCart | null => {
    try {
      const raw = localStorage.getItem(CART_KEY)
      if (!raw) return null
      const parsed = JSON.parse(raw) as unknown
      if (!parsed || typeof parsed !== 'object') return null
      const items = (parsed as StoredCart).items
      if (!Array.isArray(items)) return null
      // Filter defensively: a hand-edited or half-written entry must not poison the cart.
      const clean = items.filter(
        (line): line is StoredCartLine =>
          !!line &&
          typeof line === 'object' &&
          typeof (line as StoredCartLine).productId === 'string' &&
          Number.isFinite((line as StoredCartLine).quantity) &&
          (line as StoredCartLine).quantity > 0,
      )
      return { items: clean, updatedAt: (parsed as StoredCart).updatedAt ?? new Date().toISOString() }
    } catch {
      return null
    }
  },

  write: (items: StoredCartLine[]): void => {
    try {
      const payload: StoredCart = { items, updatedAt: new Date().toISOString() }
      localStorage.setItem(CART_KEY, JSON.stringify(payload))
    } catch {
      // Private-browsing/quota failures must never break adding to cart — the in-memory
      // cart still works for the rest of the session.
    }
  },

  clear: (): void => {
    try {
      localStorage.removeItem(CART_KEY)
    } catch {
      // Ignore — see write().
    }
  },
}

const PUSH_OFFER_DISMISSED_KEY = 'procurepaddy.pushOfferDismissed.v1'

/**
 * "Get a notification on this phone when someone asks" (STOCK_AREAS_PART_5.md), under a request waiting to be
 * moved: "Not now" hides it on this device for good - the switch on Profile is still there.
 */
export const pushOfferStorage = {
  isDismissed: (): boolean => {
    try {
      return localStorage.getItem(PUSH_OFFER_DISMISSED_KEY) === '1'
    } catch {
      return false
    }
  },

  dismiss: (): void => {
    try {
      localStorage.setItem(PUSH_OFFER_DISMISSED_KEY, '1')
    } catch {
      // Private browsing / quota: the offer simply comes back next load.
    }
  },
}
