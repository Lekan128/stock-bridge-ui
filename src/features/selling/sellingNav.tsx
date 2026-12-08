import { createContext, useContext } from 'react'

/**
 * Where the selling screens send people (owner, 2026-11-19: quick mode is the same app, focused). In the usual app a
 * table opens /app/sell/bill; inside quick mode the same Tables, Bills, bill and receipt open inside quick mode, so its
 * buttons stay on top. The screens are the same either way.
 */
export interface SellingNav {
  /** Inside quick mode: no page heading of its own (quick mode has one), nothing that leaves it. */
  quick: boolean
  /** The Tables grid. */
  tables: string
  /** Bills for a name (set-up step 3c): beside Tables, not under it. */
  bills: string
  /** Where this selling screen started (Tables or Bills): a paid bill's receipt goes back here. */
  home: string
  /** A bill: `table=…`, `id=…` or `name=…`. */
  bill: (query: string) => string
  /** A paid sale's receipt. */
  receipt: (saleId: string) => string
}

export const USUAL_SELLING_NAV: SellingNav = {
  quick: false,
  tables: '/app/sell?till=tables',
  bills: '/app/sell?till=bills',
  home: '/app/sell',
  bill: (query) => `/app/sell/bill?${query}`,
  receipt: (saleId) => `/app/sales/${saleId}`,
}

/** Quick mode's, from its Tables or its Bills button: a table's bill opens under Tables, a name's under Bills. */
export function quickSellingNav(mode: 'tables' | 'bills'): SellingNav {
  return {
    quick: true,
    tables: '/app/quick?mode=tables',
    bills: '/app/quick?mode=bills',
    home: `/app/quick?mode=${mode}`,
    bill: (query) => `/app/quick?mode=${query.startsWith('table=') ? 'tables' : 'bills'}&${query}`,
    receipt: (saleId) => `/app/quick?mode=${mode}&receipt=${saleId}`,
  }
}

export const SellingNavContext = createContext<SellingNav>(USUAL_SELLING_NAV)

export function useSellingNav(): SellingNav {
  return useContext(SellingNavContext)
}
