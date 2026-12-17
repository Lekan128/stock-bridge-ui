import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { useOptionalWorkingBranch } from '@/features/branches/useWorkingBranch'
import { useWorkArea } from '@/features/branches/workArea'
import { getCatalogState, queryCatalog, subscribeCatalog, toProduct, type CatalogState } from '@/features/catalog/catalogStore'
import type { CatalogQuery, CatalogQueryResult } from '@/features/catalog/types'
import type { Product } from '@/features/products/types'

export function useCatalogState(): CatalogState {
  return useSyncExternalStore(subscribeCatalog, getCatalogState, getCatalogState)
}

/** Rows fetched from the worker per request: about two screens of a phone. */
const WINDOW = 100

export type CatalogFilters = Omit<CatalogQuery, 'offset' | 'limit'>

export interface CatalogList {
  /** Matching rows; only those near the screen are loaded — see `rowAt` / `loadRange`. */
  total: number
  counts: CatalogQueryResult['counts']
  priceCounts: CatalogQueryResult['priceCounts']
  incoming: CatalogQueryResult['incoming']
  catalogSize: number
  activeCount: number
  /** In an area view: products the chosen areas have never had, left out of the list (Part 3.6). */
  elsewhere: number
  /** Of those, how many have no selling price, and the areas holding any of them. */
  elsewhereNoPrice: number
  elsewhereAreaIds: string[]
  /** Categories with something under the other filters; undefined until the first answer. */
  categoryIds: string[] | undefined
  /** The first answer for these filters has arrived. */
  ready: boolean
  /** The row at a position in the filtered, sorted list, or undefined until it is loaded. */
  rowAt: (index: number) => Product | undefined
  /** The first `limit` rows of the whole filtered, sorted list, loaded or not (the table's "tick all"). */
  firstRows: (limit: number) => Promise<Product[]>
  /** Makes sure rows `start`..`end` are loaded (the virtual list calls this as it scrolls). */
  loadRange: (start: number, end: number) => void
}

const NO_COUNTS = { all: 0, OK: 0, LOW: 0, OUT: 0 }
const NO_PRICE_COUNTS = { has: 0, none: 0 }
const NO_AREAS: string[] = []
const NO_INCOMING = { units: 0, productCount: 0 }

/**
 * The Inventory list, answered by the on-device catalogue a window at a time. Re-asks whenever
 * the filters change or the copy itself changes (a sync, or a write from this phone), keeping
 * whichever windows the user has scrolled through.
 */
export function useCatalogList(asked: CatalogFilters, enabled: boolean, scope?: { areaIds: string[] }): CatalogList {
  // Rows read as the phone's branch holds them, or as "All branches" (MULTI_BRANCH_UX_PLAN.md §4.3).
  const branch = useOptionalWorkingBranch()
  // …and as the areas chosen in the top bar hold them (Part 3.6).
  const work = useWorkArea(branch && !branch.isAll ? branch.working : null)
  const atBranch: CatalogFilters =
    branch?.isMultiBranch && (branch.working || branch.isAll)
      ? { ...asked, branchId: branch.isAll ? undefined : branch.working?.id, allBranches: branch.isAll }
      : asked
  // A screen that records in one area reads that area's figures, whatever the top bar shows (sheets plan Part 5).
  const filters: CatalogFilters = scope
    ? { ...atBranch, areaIds: scope.areaIds }
    : work.viewAreaIds
      ? { ...atBranch, areaIds: work.viewAreaIds }
      : atBranch
  const { version } = useCatalogState()
  const key = JSON.stringify(filters)
  const [summary, setSummary] = useState<Omit<CatalogQueryResult, 'rows'> | null>(null)
  const [windows, setWindows] = useState<Map<number, Product[]>>(new Map())
  const requested = useRef<Set<number>>(new Set())
  const generation = useRef(0)
  const lastKey = useRef<string | null>(null)

  const fetchWindow = useCallback(
    (windowIndex: number, gen: number) => {
      requested.current.add(windowIndex)
      void queryCatalog({ ...filters, offset: windowIndex * WINDOW, limit: WINDOW })
        .then(({ rows, ...rest }) => {
          if (gen !== generation.current) return
          setSummary(rest)
          setWindows((current) => new Map(current).set(windowIndex, rows.map(toProduct)))
        })
        .catch(() => {
          requested.current.delete(windowIndex)
        })
    },
    // `key` stands in for `filters` (a fresh object each render).
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key],
  )

  // New filters: positions now mean different products, so start from the top. The copy changed
  // (a sync landed, or this phone wrote something): re-ask for the windows already loaded and swap
  // each in as it arrives, so the rows on screen never blank out in between.
  useEffect(() => {
    if (!enabled) return
    const gen = ++generation.current
    const filtersChanged = lastKey.current !== key
    lastKey.current = key
    const reload = filtersChanged || requested.current.size === 0 ? [0] : [...requested.current]
    requested.current = new Set()
    if (filtersChanged) setWindows(new Map())
    for (const windowIndex of reload) fetchWindow(windowIndex, gen)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, version, enabled])

  const loadRange = useCallback(
    (start: number, end: number) => {
      if (!enabled) return
      for (let w = Math.floor(start / WINDOW); w <= Math.floor(end / WINDOW); w += 1) {
        if (!requested.current.has(w)) fetchWindow(w, generation.current)
      }
    },
    [enabled, fetchWindow],
  )

  const firstRows = useCallback(
    async (limit: number) => (await queryCatalog({ ...filters, offset: 0, limit })).rows.map(toProduct),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key],
  )

  const rowAt = useCallback(
    (index: number) => windows.get(Math.floor(index / WINDOW))?.[index % WINDOW],
    [windows],
  )

  return {
    total: summary?.total ?? 0,
    counts: summary?.counts ?? NO_COUNTS,
    priceCounts: summary?.priceCounts ?? NO_PRICE_COUNTS,
    incoming: summary?.incoming ?? NO_INCOMING,
    catalogSize: summary?.catalogSize ?? 0,
    activeCount: summary?.activeCount ?? 0,
    elsewhere: summary?.elsewhere ?? 0,
    elsewhereNoPrice: summary?.elsewhereNoPrice ?? 0,
    elsewhereAreaIds: summary?.elsewhereAreaIds ?? NO_AREAS,
    categoryIds: summary?.categoryIds,
    ready: summary != null,
    rowAt,
    loadRange,
    firstRows,
  }
}
