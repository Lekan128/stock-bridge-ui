import { useEffect, useState } from 'react'
import { ChevronRight, Copy, Search } from 'lucide-react'
import { Sheet } from '@/components/Sheet'
import { Spinner } from '@/components/Spinner'
import { productsApi } from '@/features/products/api/productsApi'
import { ProductImage } from '@/features/products/components/ProductImage'
import { formatMoney } from '@/features/selling/money'

interface Found {
  id: string
  name: string
  imageUrl: string | null
  detail: string
}

/**
 * Add product's small "Start from another product" (GADGET_SELLERS_PLAN.md §9.10). It opens a sheet (a bottom sheet on
 * a phone, a side panel on a laptop) that says what happens before anything does (owner, 2026-12-16: the inline
 * search looked awkward). Picking a product fills the form from it, as ⋯ › Add another like this does. Shown on the
 * first step only, until Next.
 */
export function StartFromProduct({ onPick }: { onPick: (productId: string) => void }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1.5 self-start text-sm font-medium text-primary-700 hover:underline"
      >
        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
        Start from another product
      </button>
      {open && (
        <StartFromSheet
          onClose={() => setOpen(false)}
          onPick={(id) => {
            setOpen(false)
            onPick(id)
          }}
        />
      )}
    </>
  )
}

function StartFromSheet({ onClose, onPick }: { onClose: () => void; onPick: (productId: string) => void }) {
  const [query, setQuery] = useState('')
  const [found, setFound] = useState<Found[]>([])
  const [searching, setSearching] = useState(true)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let live = true
    setSearching(true)
    const timer = window.setTimeout(() => {
      productsApi
        .list({ search: query.trim() || undefined, page: 0, size: 20, sort: 'name,asc' })
        .then((page) => {
          if (!live) return
          setFailed(false)
          setFound(
            page.content.map((product) => ({
              id: product.id,
              name: product.name,
              imageUrl: product.imageUrl,
              detail: [product.categoryName, product.unitPrice != null ? formatMoney(product.unitPrice) : null].filter(Boolean).join(' · '),
            })),
          )
        })
        .catch(() => {
          if (!live) return
          setFailed(true)
          setFound([])
        })
        .finally(() => live && setSearching(false))
    }, 250)
    return () => {
      live = false
      window.clearTimeout(timer)
    }
  }, [query])

  return (
    <Sheet
      open
      onClose={onClose}
      title="Start from another product"
      subtitle="Pick one you already have, like the same item in another size or colour. Its details fill this form, and you change what differs."
    >
      <div className="flex flex-col gap-4">
        <ul className="rounded-md bg-neutral-50 px-3 py-2.5 text-sm text-neutral-700" aria-label="What is copied">
          <li>
            <span className="font-medium text-neutral-900">Copied:</span> everything on it, like the name, photo, category, units,
            suppliers, branches and price.
          </li>
          <li className="mt-1">
            <span className="font-medium text-neutral-900">Starts empty:</span> SKU and stock.
          </li>
          <li className="mt-1 text-neutral-600">The product you pick doesn’t change.</li>
        </ul>

        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-neutral-400" aria-hidden="true" />
          <input
            type="search"
            autoFocus
            aria-label="Search the product to start from"
            placeholder="Search by name or SKU"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className="w-full rounded-md border border-neutral-200 py-2 pr-3 pl-9 text-sm focus:border-primary-500 focus:ring-2 focus:ring-primary-100 focus:outline-none"
          />
        </div>

        {searching && found.length === 0 ? (
          <div className="flex justify-center py-6">
            <Spinner />
          </div>
        ) : failed ? (
          <p className="text-sm text-neutral-600">We couldn’t load your products. Check the connection and try again.</p>
        ) : found.length === 0 ? (
          <p className="text-sm text-neutral-600">{query.trim() ? `No product matches “${query.trim()}”.` : 'No products yet.'}</p>
        ) : (
          <ul className="divide-y divide-neutral-100 rounded-lg border border-neutral-200" aria-label="Products to start from">
            {found.map((product) => (
              <li key={product.id}>
                <button
                  type="button"
                  onClick={() => onPick(product.id)}
                  className="flex w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-neutral-50"
                >
                  <ProductImage src={product.imageUrl} alt="" className="h-10 w-10 shrink-0 rounded-md" iconClassName="h-5 w-5" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-neutral-900">{product.name}</span>
                    {product.detail && <span className="block truncate text-xs text-neutral-500">{product.detail}</span>}
                  </span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-neutral-400" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Sheet>
  )
}
