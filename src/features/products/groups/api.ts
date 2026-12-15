import { api } from '@/api/client'
import type { ProductGroup, ProductGroupSettings } from '@/features/products/groups/types'

const BASE = '/api/product-groups'

/**
 * Product groups. Reading needs VIEW_PRODUCTS; changing them MANAGE_PRODUCTS; the switch MANAGE_COMPANY_PROFILE.
 * A second spelling of a name ("IPhone-13" for "iPhone 13") comes back 409 with a sentence for the user.
 */
export const productGroupsApi = {
  list: () => api.get<ProductGroup[]>(BASE).then((r) => r.data),
  create: (name: string) => api.post<ProductGroup>(BASE, { name }).then((r) => r.data),
  rename: (id: string, name: string) => api.put<ProductGroup>(`${BASE}/${id}`, { name }).then((r) => r.data),
  /** Every product of `id` goes into `targetId`, and `id` is removed. */
  moveTo: (id: string, targetId: string) => api.post<ProductGroup>(`${BASE}/${id}/move-to/${targetId}`).then((r) => r.data),
  remove: (id: string) => api.delete(`${BASE}/${id}`).then(() => undefined),
  settings: () => api.get<ProductGroupSettings>(`${BASE}/settings`).then((r) => r.data),
  setOn: (on: boolean) => api.put<ProductGroupSettings>(`${BASE}/settings`, { on }).then((r) => r.data),
}
