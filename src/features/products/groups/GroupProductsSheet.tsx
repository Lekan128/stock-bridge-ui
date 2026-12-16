import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { ErrorState } from '@/components/ErrorState'
import { Sheet } from '@/components/Sheet'
import { Spinner } from '@/components/Spinner'
import { ProductImage } from '@/features/products/components/ProductImage'
import { productGroupsApi } from '@/features/products/groups/api'
import type { GroupMember, ProductGroup } from '@/features/products/groups/types'
import { formatMoney } from '@/features/selling/money'

/**
 * What's in a group (owner, 2026-12-16: tapping a group should show its products). A bottom sheet on a phone, a side
 * panel on a laptop; each product opens its own page.
 */
export function GroupProductsSheet({ group, onClose }: { group: ProductGroup; onClose: () => void }) {
  const [members, setMembers] = useState<GroupMember[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let live = true
    setError(null)
    productGroupsApi
      .products(group.id)
      .then((rows) => live && setMembers(rows))
      .catch(() => live && setError('We couldn’t load this group’s products.'))
    return () => {
      live = false
    }
  }, [group.id, attempt])

  const count = members?.length ?? group.productCount
  return (
    <Sheet
      open
      onClose={onClose}
      title={group.name}
      subtitle={`${count === 1 ? '1 product' : `${count} products`}. Each is its own product, with its own stock and price; shared links show them as one card.`}
    >
      {error ? (
        <ErrorState message={error} onRetry={() => setAttempt((n) => n + 1)} />
      ) : members == null ? (
        <div className="flex justify-center py-8">
          <Spinner />
        </div>
      ) : members.length === 0 ? (
        <p className="text-sm text-neutral-600">Nothing in this group yet. Pick it on a product, or tick products in Inventory and Put in a group.</p>
      ) : (
        <ul className="divide-y divide-neutral-100 rounded-lg border border-neutral-200" aria-label={`Products in ${group.name}`}>
          {members.map((member) => (
            <li key={member.id}>
              <Link to={`/app/products/${member.id}`} className="flex items-center gap-3 px-3 py-2.5 hover:bg-neutral-50">
                <ProductImage src={member.imageUrl ?? null} alt="" className="h-10 w-10 shrink-0 rounded-md" iconClassName="h-5 w-5" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-neutral-900">{member.name}</span>
                  <span className="block truncate text-xs text-neutral-500">
                    {[member.sku, member.unitPrice != null ? formatMoney(member.unitPrice) : null, member.active ? null : 'Inactive']
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-neutral-400" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Sheet>
  )
}
