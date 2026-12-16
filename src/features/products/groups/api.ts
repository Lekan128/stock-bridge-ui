import { api } from '@/api/client'
import type { GroupMember, ProductGroup, ProductGroupSettings, ProductInGroup } from '@/features/products/groups/types'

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
  /** What's in a group (tapping it on Settings › Groups). */
  products: (id: string) => api.get<GroupMember[]>(`${BASE}/${id}/products`).then((r) => r.data),
  /** Ticked products into a group (§9.10); each leaves the group it was in. Refused while Groups is off. */
  place: (id: string, productIds: string[]) =>
    api.post<{ group: ProductGroup; placed: number }>(`${BASE}/${id}/products`, { productIds }).then((r) => r.data),
  /** Which of these products are in a group now. */
  groupsOf: (productIds: string[]) => api.post<ProductInGroup[]>(`${BASE}/of-products`, { productIds }).then((r) => r.data),
  settings: () => api.get<ProductGroupSettings>(`${BASE}/settings`).then((r) => r.data),
  setOn: (on: boolean) => api.put<ProductGroupSettings>(`${BASE}/settings`, { on }).then((r) => r.data),
}
