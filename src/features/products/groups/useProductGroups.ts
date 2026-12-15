import { useCallback } from 'react'
import { useApiQuery } from '@/data/useApiQuery'
import { productGroupsApi } from '@/features/products/groups/api'
import type { ProductGroup, ProductGroupSettings } from '@/features/products/groups/types'

export const GROUPS_KEY = ['product-groups'] as const
export const GROUP_SETTINGS_KEY = ['product-groups', 'settings'] as const

const NONE: ProductGroup[] = []

function byName(a: ProductGroup, b: ProductGroup): number {
  return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })
}

/**
 * The company's groups, whole (a picker searches them on the phone). The query cache is saved to the device, so the
 * picker still has them with no connection.
 */
export function useProductGroups(enabled: boolean) {
  const result = useApiQuery<ProductGroup[]>({
    queryKey: GROUPS_KEY,
    queryFn: productGroupsApi.list,
    fallbackError: 'We could not load your groups.',
    enabled,
  })
  const { setData, refetch } = result
  const upsert = useCallback(
    (group: ProductGroup) => setData((current) => [...(current ?? []).filter((g) => g.id !== group.id), group].sort(byName)),
    [setData],
  )
  return {
    groups: enabled ? (result.data ?? NONE) : NONE,
    loading: result.loading,
    error: result.error,
    reload: refetch,
    upsert,
  }
}

/** Whether Groups is on for this company (off until turned on in Settings). */
export function useGroupSettings(enabled = true) {
  const result = useApiQuery<ProductGroupSettings>({
    queryKey: GROUP_SETTINGS_KEY,
    queryFn: productGroupsApi.settings,
    fallbackError: "Couldn't load the Groups setting.",
    enabled,
  })
  return { on: result.data?.on === true, loaded: result.data != null, refetch: result.refetch, setData: result.setData }
}
