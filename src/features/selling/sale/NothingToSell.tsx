import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { PERMISSIONS } from '@/auth/permissions'
import { useAuth } from '@/auth/useAuth'
import { hasAreas } from '@/features/branches/areas'
import { useOptionalWorkingBranch } from '@/features/branches/useWorkingBranch'
import { useMoveIntent } from '@/features/moves/moveIntent'
import { useMoveSheet } from '@/features/moves/useMoveSheet'

const LINK = 'inline-flex min-h-11 items-center text-sm font-semibold text-primary-700 hover:underline'
/** The products with no price yet, in Inventory, where each can be given one. */
const ADD_PRICES = '/app/products?price=none'

function usePermissions() {
  const { user } = useAuth()
  return user?.type === 'tenant' ? user.permissions : []
}

function products(count: number) {
  return `${count.toLocaleString()} ${count === 1 ? 'product' : 'products'}`
}

/** "Store", "Store and Kitchen", "Store, Kitchen and Bar". */
function listed(names: string[]) {
  return names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
}

/**
 * Record a sale with no product to tap (owner, 2026-12-17: "tell them why it is not showing"). Each reason is one
 * line with its own way out: products kept in another area (Move stock opens here, over the sale) and products with
 * no price. One product can be both, so the two counts stand on their own. Someone who can't do either is told who can.
 */
export function NothingToSell({
  noPrice,
  elsewhere,
  elsewhereAreaIds,
  areaId,
}: {
  noPrice: number
  elsewhere: number
  elsewhereAreaIds: string[]
  areaId?: string
}) {
  const permissions = usePermissions()
  const branch = useOptionalWorkingBranch()
  const working = branch && !branch.isAll ? branch.working : null
  const moveSheet = useMoveSheet()
  const moveWords = useMoveIntent()
  const canPrice = permissions.includes(PERMISSIONS.MANAGE_PRODUCTS)
  const canSet = permissions.includes(PERMISSIONS.MANAGE_COMPANY_PROFILE)
  const canMove =
    permissions.includes(PERMISSIONS.STOCK_OUT) &&
    working != null &&
    hasAreas(working) &&
    branch!.recordable.some((entry) => entry.id === working.id)
  const areas = working?.areas ?? []
  const here = areas.find((area) => area.id === areaId)?.name
  const held = areas.filter((area) => area.id !== areaId && elsewhereAreaIds.includes(area.id)).map((area) => area.name)

  if (noPrice === 0 && elsewhere === 0) {
    return (
      <Panel title="No products to sell yet">
        {canPrice ? (
          <Link to="/app/products/new" className={LINK}>
            Add a product
          </Link>
        ) : (
          <p className="text-sm text-neutral-600">Ask a manager to add the products you sell.</p>
        )}
      </Panel>
    )
  }
  return (
    <Panel title="Why nothing shows here yet">
      <ul className="flex w-full flex-col divide-y divide-neutral-200">
        {elsewhere > 0 && (
          <Reason
            text={`${products(elsewhere)} ${elsewhere === 1 ? "isn't" : "aren't"} in ${here ?? 'this area'} yet.${held.length > 0 ? ` There is stock in ${listed(held)}.` : ''}`}
          >
            {canMove && held.length > 0 && (
              <button type="button" onClick={() => moveSheet.open()} className={LINK}>
                {moveWords.label}
              </button>
            )}
          </Reason>
        )}
        {noPrice > 0 && (
          <Reason text={`${products(noPrice)} ${noPrice === 1 ? 'has' : 'have'} no selling price.`}>
            {canPrice ? (
              <Link to={ADD_PRICES} className={LINK}>
                Add selling prices
              </Link>
            ) : (
              <p className="text-sm text-neutral-600">Ask a manager to add {noPrice === 1 ? 'it' : 'them'}.</p>
            )}
            {canSet && (
              <Link to="/app/settings#only-priced" className={LINK}>
                Show products without a price
              </Link>
            )}
          </Reason>
        )}
      </ul>
      {moveSheet.sheet}
    </Panel>
  )
}

/** Under the last button, for whoever sets prices: why a product they're looking for isn't among them. */
export function UnpricedLeftOut({ count }: { count: number }) {
  const permissions = usePermissions()
  if (!permissions.includes(PERMISSIONS.MANAGE_PRODUCTS)) return null
  return (
    <p className="flex flex-wrap items-center gap-x-3 text-sm text-neutral-600">
      {`${products(count)} with no selling price ${count === 1 ? "isn't" : "aren't"} shown.`}
      <Link to={ADD_PRICES} className={LINK}>
        See {count === 1 ? 'it' : 'them'}
      </Link>
    </p>
  )
}

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div data-nothing-to-sell className="flex max-w-xl flex-col items-start gap-1 rounded-lg border border-neutral-200 bg-white px-4 py-3">
      <p className="text-sm font-semibold text-neutral-900">{title}</p>
      {children}
    </div>
  )
}

function Reason({ text, children }: { text: string; children: ReactNode }) {
  return (
    <li className="flex flex-col py-2">
      <p className="text-sm text-neutral-800">{text}</p>
      <div className="flex flex-wrap items-center gap-x-5">{children}</div>
    </li>
  )
}
