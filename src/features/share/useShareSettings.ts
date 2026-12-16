import { useApiQuery } from '@/data/useApiQuery'
import { shareApi } from '@/features/share/api'
import type { BranchLink, ShareSettings } from '@/features/share/types'

export const SHARE_SETTINGS_KEY = ['share', 'settings'] as const

const NO_LINKS: BranchLink[] = []

/** Whether Share products is on, and each branch's catalogue link. Saved to the device with the rest of the cache. */
export function useShareSettings(enabled = true) {
  const result = useApiQuery<ShareSettings>({
    queryKey: SHARE_SETTINGS_KEY,
    queryFn: shareApi.settings,
    fallbackError: "Couldn't load the Share products setting.",
    enabled,
  })
  return {
    on: result.data?.on === true,
    loaded: result.data != null,
    links: result.data?.links ?? NO_LINKS,
    setData: result.setData,
    refetch: result.refetch,
    loading: result.loading,
    error: result.error,
  }
}

/** The settings with one branch's link replaced. */
export function withLink(settings: ShareSettings | undefined, link: BranchLink): ShareSettings | undefined {
  if (!settings) return settings
  return { ...settings, links: settings.links.map((each) => (each.branchId === link.branchId ? link : each)) }
}
