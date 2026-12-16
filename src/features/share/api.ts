import { api } from '@/api/client'
import type { BranchLink, LinkChange, PublicCatalogue, ShareSettings } from '@/features/share/types'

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
