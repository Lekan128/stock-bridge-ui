import { useEffect, useState } from 'react'
import { Copy } from 'lucide-react'
import { productsApi } from '@/features/products/api/productsApi'
import { formatMoney } from '@/features/selling/money'

interface Found {
  id: string
  name: string
  detail: string
}

/**
 * Add product's small "Start from another product" (GADGET_SELLERS_PLAN.md §9.10): search any product and the form is
 * filled from it, as a product's ⋯ › Add another like this does. Shown on the first step only, until Next.
 */
export function StartFromProduct({ onPick }: { onPick: (productId: string) => void }) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [found, setFound] = useState<Found[]>([])
  const [searching, setSearching] = useState(false)

  useEffect(() => {
    if (!open) return
    let live = true
    setSearching(true)
    const timer = window.setTimeout(() => {
      productsApi
        .list({ search: query.trim() || undefined, page: 0, size: 8, sort: 'name,asc' })
        .then((page) => {
          if (!live) return
          setFound(
            page.content.map((product) => ({
              id: product.id,
              name: product.name,
              detail: [product.categoryName, product.unitPrice != null ? formatMoney(product.unitPrice) : null].filter(Boolean).join(' · '),
            })),
          )
        })
        .catch(() => live && setFound([]))
        .finally(() => live && setSearching(false))
    }, 250)
    return () => {
      live = false
      window.clearTimeout(timer)
    }
  }, [open, query])

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1.5 self-start text-sm font-medium text-primary-700 hover:underline"
      >
        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
        Start from another product
      </button>
    )
  }
  return (
    <div className="rounded-md border border-neutral-200 bg-white p-2">
      <div className="flex items-center gap-2">
        <input
          type="search"
          autoFocus
          aria-label="Search the product to start from"
          placeholder="Search the product to copy"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          className="min-w-0 flex-1 rounded-md border border-neutral-200 px-3 py-2 text-sm focus:border-primary-500 focus:ring-2 focus:ring-primary-100 focus:outline-none"
        />
        <button type="button" onClick={() => setOpen(false)} className="px-2 py-2 text-sm text-neutral-600 hover:text-neutral-900">
          Cancel
        </button>
      </div>
      <ul className="mt-1" aria-label="Products to start from">
        {found.map((product) => (
          <li key={product.id}>
            <button
              type="button"
              onClick={() => onPick(product.id)}
              className="flex w-full items-center gap-3 rounded-md px-2 py-2 text-left text-sm hover:bg-neutral-50"
            >
              <span className="min-w-0 flex-1 truncate text-neutral-900">{product.name}</span>
              {product.detail && <span className="shrink-0 text-xs text-neutral-500">{product.detail}</span>}
            </button>
          </li>
        ))}
        {!searching && found.length === 0 && <li className="px-2 py-2 text-sm text-neutral-500">No product matches.</li>}
      </ul>
    </div>
  )
}
