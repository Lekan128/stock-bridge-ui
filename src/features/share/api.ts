import { api } from '@/api/client'
import type {
  BranchLink,
  LinkChange,
  PublicCatalogue,
  PublicSharedLink,
  SharedLinkDetail,
  SharedLinkInput,
  SharedLinkItem,
  SharedLinkSummary,
  ShareSettings,
} from '@/features/share/types'

const BASE = '/api/share'

/**
 * Share products. Reading is for anyone signed in; sharing a branch's catalogue needs SHARE_PRODUCTS; the switch, a
 * link's name, prices, number and turning it off need MANAGE_COMPANY_PROFILE. A name that can't be had comes back 409
 * "Not available", whatever the reason.
 */
export const shareApi = {
  settings: () => api.get<ShareSettings>(`${BASE}/settings`).then((r) => r.data),
  setOn: (on: boolean) => api.put<ShareSettings>(`${BASE}/settings`, { on }).then((r) => r.data),
  /** Made the first time, with a random name like amber-river-27. */
  share: (branchId: string) => api.post<BranchLink>(`${BASE}/branches/${branchId}/catalogue`).then((r) => r.data),
  change: (branchId: string, change: LinkChange) =>
    api.put<BranchLink>(`${BASE}/branches/${branchId}/catalogue`, change).then((r) => r.data),
  rename: (branchId: string, name: string) =>
    api.put<BranchLink>(`${BASE}/branches/${branchId}/catalogue/name`, { name }).then((r) => r.data),
  /** Today's prices of ticked products at a branch, for the share sheet to start from. */
  preview: (branchId: string, productIds: string[]) =>
    api.post<SharedLinkItem[]>(`${BASE}/links/preview`, { branchId, productIds }).then((r) => r.data),
  createLink: (input: SharedLinkInput) => api.post<SharedLinkDetail>(`${BASE}/links`, input).then((r) => r.data),
  /** Links still working at a branch (every branch the person sees when absent); `q` finds them by name. */
  links: (branchId: string | null, q?: string) =>
    api
      .get<SharedLinkSummary[]>(`${BASE}/links`, { params: { ...(branchId ? { branchId } : {}), ...(q ? { q } : {}) } })
      .then((r) => r.data),
  link: (id: string) => api.get<SharedLinkDetail>(`${BASE}/links/${id}`).then((r) => r.data),
  changeLink: (id: string, input: SharedLinkInput) => api.put<SharedLinkDetail>(`${BASE}/links/${id}`, input).then((r) => r.data),
  endLink: (id: string) => api.post(`${BASE}/links/${id}/end`).then(() => undefined),
  /** A link to picked products, as the customer sees it. */
  openPicked: (name: string, code: string) =>
    api.get<PublicSharedLink>(`/api/public/catalogue/${encodeURIComponent(name)}/${encodeURIComponent(code)}`).then((r) => r.data),
  /** What a customer sees at /s/<name>; no account needed. */
  open: (name: string, page: number, q: string) =>
    api
      .get<PublicCatalogue>(`/api/public/catalogue/${encodeURIComponent(name)}`, { params: { page, ...(q ? { q } : {}) } })
      .then((r) => r.data),
}

/** The address customers open: procurepaddy.com/s/amber-river-27. */
export function catalogueUrl(name: string): string {
  return `${window.location.origin}/s/${name}`
}

/** The address without https://, as it's said and shown. */
export function catalogueAddress(name: string): string {
  return `${window.location.host}/s/${name}`
}

/** A link to picked products: procurepaddy.com/s/amber-river-27/k7Q2pXa9bc. */
export function pickedUrl(link: Pick<SharedLinkSummary, 'catalogueName' | 'code'>): string {
  return `${window.location.origin}/s/${link.catalogueName ?? 'link'}/${link.code}`
}

/** "ends today 3:15pm", "ends tomorrow 3:15pm", "ends Fri 19 Dec, 3:15pm". */
export function endsText(iso: string, now = new Date()): string {
  const when = new Date(iso)
  const time = when.toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true }).replace(' ', '')
  const day = new Date(when.getFullYear(), when.getMonth(), when.getDate()).getTime()
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  const days = Math.round((day - today) / 86_400_000)
  if (days === 0) return `today ${time}`
  if (days === 1) return `tomorrow ${time}`
  return `${when.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}, ${time}`
}
