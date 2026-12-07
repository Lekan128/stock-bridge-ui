export interface AuthTokens {
  accessToken: string
  refreshToken: string
  expiresInSeconds: number
}

/**
 * What kind of account the caller's company is — `clients.client_type`.
 *
 * Orthogonal to `platformOwner`: ProcurePal is a COMPANY that owns the platform, so a check
 * for one tells you nothing about the other. Render-only, like every claim on this object —
 * the server re-reads the clients row on every request and is the sole authority.
 */
export type ClientType = 'COMPANY' | 'VENDOR'

export interface TenantUser {
  id: string
  username: string
  role: string
  permissions: string[]
  clientName: string
  clientIdentifier: string
  /**
   * True when the caller's tenant is ProcurePal itself (`clients.is_platform_owner`). This is a
   * property of the *company*, not the user, and it gates the marketplace-admin screens.
   *
   * Optional so the UI keeps working against an API that has not shipped the field yet — an
   * absent flag degrades to "not the platform owner", which is the safe default.
   */
  platformOwner?: boolean
  /**
   * COMPANY or VENDOR, for the caller's tenant. Decides which workspace they get: a vendor
   * sells and does not buy, so the buyer nav, the cart and checkout are not theirs.
   *
   * Optional for the same reason `platformOwner` is — an API that has not shipped the field
   * degrades to COMPANY, which is the pre-vendor behaviour and the safe default (a buyer
   * denied a vendor screen is an inconvenience; a vendor handed a buyer screen is a bug the
   * server would refuse anyway).
   */
  clientType?: ClientType
  /** The company's currency ("NGN", "RWF"), picked at signup and fixed after. Absent from an older API: Naira. */
  currency?: string
}

export interface SuperAdminUser {
  id: string
  username: string
}

/** Which account an emailed reset link is for (`POST /api/auth/password-reset/check`). */
export interface PasswordResetAccount {
  companyName: string
  clientIdentifier: string
  login: string
}

export interface TenantLoginResponse {
  tokens: AuthTokens
  user: TenantUser
}

export interface SuperAdminLoginResponse {
  tokens: AuthTokens
  admin: SuperAdminUser
}

export interface TenantLoginRequest {
  clientIdentifier: string
  username: string
  password: string
}

export interface SuperAdminLoginRequest {
  username: string
  password: string
}

/** Whether a Business ID is free (`POST /api/clients/signup/business-id`). */
export interface BusinessIdCheck {
  id: string
  available: boolean
  /** Up to three free ones, when it is taken. */
  suggestions: string[]
}

export interface ClientSignupRequest {
  name: string
  /** The Business ID the form showed. Optional: made from the name when absent. Refused when taken (409, with suggestions). */
  clientIdentifier?: string
  /** Required (owners, 2026-10-06): the owner's username, and where Procurepaddy writes to the company. */
  adminEmail: string
  password: string
  /** Optional: the form shows the password instead of asking for it twice. */
  confirmPassword?: string
  /** The shop's WhatsApp number (the form requires it). The owner can log in with it too, typed any way. */
  phone?: string
  /** The landing page's setup request this signup follows (`/signup?setup=`). */
  setupRequestId?: string
  /** The company's currency, from the "Prices in" line (shown only when more than one is offered). Absent: Naira. */
  currency?: string
  /**
   * This browser's visitor-demo key, if it has tried the demo (TRY_THE_DEMO_PLAN.md, version 3): the demo is deleted
   * once the company is made, and the team sees "Tried the demo" in First week.
   */
  demoBrowserKey?: string
  /** Honeypot: always empty from a person (the field is hidden). Anything here is refused. */
  website?: string
}
