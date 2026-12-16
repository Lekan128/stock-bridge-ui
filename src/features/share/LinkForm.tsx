import { useEffect, useState } from 'react'
import { Copy, MessageCircle, Plus, Share2, X } from 'lucide-react'
import { Button } from '@/components/Button'
import { Switch } from '@/components/Switch'
import { TextField } from '@/components/TextField'
import { useToast } from '@/components/useToast'
import { productsApi } from '@/features/products/api/productsApi'
import type { LinkDays, SharedLinkItem } from '@/features/share/types'
import { draftItems, grouped, tidyTyped, type LinkDraft } from '@/features/share/linkDraft'
import { shareApi } from '@/features/share/api'
import { perUnit } from '@/features/share/catalogueText'
import { formatMoneyWhole } from '@/utils/money'

const DAY_CHOICES: { days: LinkDays; label: string }[] = [
  { days: 1, label: '24 hours' },
  { days: 3, label: '3 days' },
  { days: 7, label: '7 days' },
]

/**
 * A link to picked products, made or changed (GADGET_SELLERS_PLAN.md §9.2, §9.5): a name only the seller sees, Show
 * prices, each product's price for this link (today's to start; changed only with Change selling prices), and how long
 * it works. On an edit, products can be taken off or added.
 */
export function LinkForm({
  draft,
  onChange,
  sells,
  canPrice,
  branchId,
  editing,
}: {
  draft: LinkDraft
  onChange: (draft: LinkDraft) => void
  sells: boolean
  canPrice: boolean
  branchId: string
  editing: boolean
}) {
  const set = (patch: Partial<LinkDraft>) => onChange({ ...draft, ...patch })
  return (
    <div className="flex flex-col gap-5">
      <TextField
        id="link-for"
        label="Who is it for? (optional)"
        placeholder="Tunde"
        hint="Only you and your team see this, to find the link again. It’s deleted when the link ends."
        maxLength={80}
        value={draft.name}
        onChange={(event) => set({ name: event.target.value })}
      />

      {sells && (
        <div className="flex items-center justify-between gap-4">
          <p id="link-prices-label" className="text-sm font-medium text-neutral-900">
            Show prices
          </p>
          <Switch checked={draft.showsPrices} onChange={(showsPrices) => set({ showsPrices })} label="Show prices" labelledBy="link-prices-label" />
        </div>
      )}

      <div>
        <p className="text-sm font-medium text-neutral-900">
          {draft.items.length === 1 ? '1 product' : `${draft.items.length} products`}
        </p>
        {sells && draft.showsPrices && (
          <p className="text-sm text-neutral-600">
            {canPrice ? 'Prices for this link only. Your selling prices don’t change.' : 'At today’s prices.'}
          </p>
        )}
        <ul className="mt-2 divide-y divide-neutral-100 rounded-md border border-neutral-200">
          {draft.items.map((item, index) => (
            <li key={item.productId} className="flex items-center gap-2 px-3 py-2" data-link-item={item.name}>
              <span className="min-w-0 flex-1 text-sm text-neutral-800">{item.name}</span>
              {sells && draft.showsPrices && (
                canPrice ? (
                  <label className="flex items-center gap-1 text-sm text-neutral-500">
                    <span className="sr-only">Price of {item.name} on this link</span>
                    <input
                      inputMode="decimal"
                      value={item.typed}
                      placeholder={item.todayPrice != null ? grouped(item.todayPrice) : 'No price yet'}
                      onChange={(event) =>
                        set({ items: draft.items.map((each, i) => (i === index ? { ...each, typed: event.target.value } : each)) })
                      }
                      onBlur={() =>
                        set({ items: draft.items.map((each, i) => (i === index ? { ...each, typed: tidyTyped(each.typed) } : each)) })
                      }
                      className="w-28 rounded-md border border-neutral-200 px-2 py-1.5 text-right text-sm text-neutral-900 tabular-nums focus:border-primary-500 focus:ring-2 focus:ring-primary-100 focus:outline-none"
                    />
                    {perUnit(item.priceUnit)}
                  </label>
                ) : (
                  <span className="text-sm text-neutral-700 tabular-nums">
                    {item.price != null ? `${formatMoneyWhole(item.price)}${perUnit(item.priceUnit)}` : 'No price'}
                  </span>
                )
              )}
              {draft.items.length > 1 && (
                <button
                  type="button"
                  aria-label={`Take ${item.name} off`}
                  onClick={() => set({ items: draft.items.filter((_, i) => i !== index) })}
                  className="rounded-md p-1 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </li>
          ))}
        </ul>
        {editing && <AddProducts branchId={branchId} have={draft.items.map((item) => item.productId)} onAdd={(added) => set({ items: [...draft.items, ...draftItems(added)] })} />}
      </div>

      <fieldset>
        <legend className="text-sm font-medium text-neutral-900">{editing ? 'Make it work for another' : 'The link works for'}</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {DAY_CHOICES.map((choice) => (
            <button
              key={choice.days}
              type="button"
              aria-pressed={draft.days === choice.days}
              onClick={() => set({ days: editing && draft.days === choice.days ? null : choice.days })}
              className={`rounded-full border px-3 py-1.5 text-sm ${
                draft.days === choice.days ? 'border-primary-600 bg-primary-50 font-medium text-primary-800' : 'border-neutral-200 text-neutral-700 hover:bg-neutral-50'
              }`}
            >
              {choice.label}
            </button>
          ))}
        </div>
        <p className="mt-1.5 text-xs text-neutral-500">
          {editing ? 'From now. Leave them all unpicked to keep when it ends.' : 'So the prices don’t go stale. You can end it sooner.'}
        </p>
      </fieldset>
    </div>
  )
}

/** "+ Add products": search this branch's products and add them to the link. */
function AddProducts({ branchId, have, onAdd }: { branchId: string; have: string[]; onAdd: (items: SharedLinkItem[]) => void }) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [found, setFound] = useState<{ id: string; name: string }[]>([])
  // As text, so a new array each time the form draws doesn't search again.
  const haveKey = have.join(',')

  useEffect(() => {
    if (!open) return
    let live = true
    const timer = window.setTimeout(() => {
      productsApi
        .list({ search: query.trim() || undefined, branchId, active: true, page: 0, size: 8 })
        .then((page) => {
          if (live) setFound(page.content.filter((product) => !haveKey.split(',').includes(product.id)).map((p) => ({ id: p.id, name: p.name })))
        })
        .catch(() => live && setFound([]))
    }, 250)
    return () => {
      live = false
      window.clearTimeout(timer)
    }
  }, [open, query, branchId, haveKey])

  if (!open) {
    return (
      <Button variant="secondary" className="mt-2" onClick={() => setOpen(true)}>
        <Plus className="h-4 w-4" aria-hidden="true" />
        Add products
      </Button>
    )
  }
  return (
    <div className="mt-2 rounded-md border border-neutral-200 p-2">
      <input
        type="search"
        autoFocus
        aria-label="Search products to add"
        placeholder="Search products to add"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        className="w-full rounded-md border border-neutral-200 px-3 py-2 text-sm focus:border-primary-500 focus:ring-2 focus:ring-primary-100 focus:outline-none"
      />
      <ul className="mt-1">
        {found.map((product) => (
          <li key={product.id}>
            <button
              type="button"
              onClick={() =>
                // The same lookup as sharing ticked products, so an added product comes with today's price at this branch.
                shareApi
                  .preview(branchId, [product.id])
                  .then(onAdd)
                  .catch(() => onAdd([{ productId: product.id, name: product.name }]))
              }
              className="flex w-full items-center gap-2 rounded-md px-2 py-2 text-left text-sm text-neutral-800 hover:bg-neutral-50"
            >
              <Plus className="h-4 w-4 text-primary-600" aria-hidden="true" />
              {product.name}
            </button>
          </li>
        ))}
        {found.length === 0 && <li className="px-2 py-2 text-sm text-neutral-500">No more products to add.</li>}
      </ul>
      <Button variant="secondary" className="mt-1" onClick={() => setOpen(false)}>
        Done adding
      </Button>
    </div>
  )
}

/** Share, or WhatsApp on a laptop, and Copy link: the address made first when `getUrl` needs to. */
export function ShareActions({ getUrl, title, busy = false }: { getUrl: () => Promise<string | null>; title: string; busy?: boolean }) {
  const { showToast } = useToast()
  const shareSheet = typeof navigator !== 'undefined' && typeof navigator.share === 'function'

  async function share() {
    const url = await getUrl()
    if (!url) return
    if (shareSheet) {
      try {
        await navigator.share({ title, text: title, url })
      } catch {
        // Closed without sharing.
      }
      return
    }
    window.open(`https://wa.me/?text=${encodeURIComponent(`${title}: ${url}`)}`, '_blank', 'noopener,noreferrer')
  }

  async function copy() {
    const url = await getUrl()
    if (!url) return
    try {
      await navigator.clipboard.writeText(url)
      showToast('Link copied.', 'success')
    } catch {
      showToast(url, 'info')
    }
  }

  return (
    <div className="flex flex-wrap gap-2">
      <Button onClick={() => void share()} loading={busy}>
        {shareSheet ? <Share2 className="h-4 w-4" aria-hidden="true" /> : <MessageCircle className="h-4 w-4" aria-hidden="true" />}
        {shareSheet ? 'Share' : 'WhatsApp'}
      </Button>
      <Button variant="secondary" onClick={() => void copy()} disabled={busy}>
        <Copy className="h-4 w-4" aria-hidden="true" />
        Copy link
      </Button>
    </div>
  )
}
