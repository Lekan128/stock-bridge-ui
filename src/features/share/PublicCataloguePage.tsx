import { useEffect, useMemo, useState } from 'react'
import { useParams } from 'react-router-dom'
import { Check, MessageCircle, Search } from 'lucide-react'
import { Button } from '@/components/Button'
import { Logo } from '@/components/Logo'
import { Skeleton } from '@/components/Skeleton'
import { catalogueUrl, endsText, shareApi } from '@/features/share/api'
import type { PublicCatalogue, PublicProduct, PublicSharedLink } from '@/features/share/types'
import { isAppError } from '@/types/api'
import { normaliseName } from '@/utils/normaliseName'
import { askMessage, optionLabel, perUnit, whatsappLink } from '@/features/share/catalogueText'

const words = {
  search: 'Search products',
  noMatch: (q: string) => `Nothing matches “${q}”.`,
  empty: 'Nothing to show here yet.',
  more: 'Show more',
  inStock: 'In stock',
  fewLeft: 'Few left',
  soldOut: 'Sold out',
  pickedFor: 'Picked for you',
  goodUntil: (when: string, prices: boolean) => (prices ? `Prices good until ${when}` : `Until ${when}`),
  updated: (time: string) => `Updated ${time}`,
  endedTitle: 'This link has ended',
  endedBody: (company: string) => `Ask ${company} for a new one, or see everything they have.`,
  message: (company: string) => `Message ${company}`,
  fullCatalogue: 'See the full catalogue',
  ask: 'Ask on WhatsApp',
  askAbout: (n: number) => (n === 1 ? 'Ask about 1 on WhatsApp' : `Ask about ${n} on WhatsApp`),
  clear: 'Clear',
  tickHint: 'Tick the ones you want, then ask about them all in one message.',
  greeting: (company: string) => `Hello ${company}, I'd like to ask about:`,
  andMore: (n: number) => `+ ${n} more`,
  missingTitle: "This link isn't working",
  missingBody: 'Ask whoever sent it to send it again.',
  problem: "We couldn't load this just now. Check your connection and try again.",
  retry: 'Try again',
  through: 'Shared through Procure Paddy',
}

/** One card: a group's options together, or a product on its own. */
interface Card {
  key: string
  title: string
  imageUrl?: string
  category?: string
  options: { product: PublicProduct; label: string }[]
}

function cardsOf(products: PublicProduct[]): Card[] {
  const cards: Card[] = []
  for (const product of products) {
    const last = cards[cards.length - 1]
    if (product.groupName && last && last.key === `group:${normaliseName(product.groupName)}`) {
      last.options.push({ product, label: optionLabel(product.name, product.groupName) })
      last.imageUrl ??= product.imageUrl
      continue
    }
    cards.push({
      key: product.groupName ? `group:${normaliseName(product.groupName)}` : product.id,
      title: product.groupName ?? product.name,
      imageUrl: product.imageUrl,
      category: product.category,
      options: [{ product, label: product.groupName ? optionLabel(product.name, product.groupName) : product.name }],
    })
  }
  return cards
}

function moneyIn(currency: string) {
  let format: Intl.NumberFormat
  try {
    format = new Intl.NumberFormat('en-NG', { style: 'currency', currency, currencyDisplay: 'narrowSymbol', maximumFractionDigits: 2, minimumFractionDigits: 0 })
  } catch {
    format = new Intl.NumberFormat('en-NG', { maximumFractionDigits: 2 })
  }
  return (amount: number) => format.format(amount)
}

/**
 * A shop's catalogue link, /s/<name> (GADGET_SELLERS_PLAN.md §9.2): no account, no customer details kept. The customer
 * ticks what they want and sends one WhatsApp message; the sale carries on in the chat. A company that doesn't record
 * sales shows its products only: no prices, no stock, nothing to tick (§9.6).
 */
export function PublicCataloguePage() {
  const { name = '', code } = useParams<{ name: string; code?: string }>()
  // A link to picked products (§9.2): its own prices, an end, and "Updated" when changed after it was sent.
  const [picked, setPicked] = useState<PublicSharedLink | null>(null)
  const [catalogue, setCatalogue] = useState<PublicCatalogue | null>(null)
  const [products, setProducts] = useState<PublicProduct[]>([])
  const [state, setState] = useState<'loading' | 'ready' | 'missing' | 'problem'>('loading')
  const [loadingMore, setLoadingMore] = useState(false)
  const [typed, setTyped] = useState('')
  const [query, setQuery] = useState('')
  const [ticked, setTicked] = useState<Map<string, PublicProduct>>(new Map())
  const [attempt, setAttempt] = useState(0)

  // Search as they type, a moment after they stop.
  useEffect(() => {
    const timer = window.setTimeout(() => setQuery(typed.trim()), 300)
    return () => window.clearTimeout(timer)
  }, [typed])

  useEffect(() => {
    let live = true
    if (code) {
      shareApi
        .openPicked(name, code)
        .then((found) => {
          if (!live) return
          setPicked(found)
          setCatalogue(found.catalogue)
          setProducts(found.catalogue.products)
          setState('ready')
        })
        .catch((error) => {
          if (live) setState(isAppError(error) && error.status === 404 ? 'missing' : 'problem')
        })
      return () => {
        live = false
      }
    }
    shareApi
      .open(name, 0, query)
      .then((first) => {
        if (!live) return
        setCatalogue(first)
        setProducts(first.products)
        setState('ready')
      })
      .catch((error) => {
        if (!live) return
        setState(isAppError(error) && error.status === 404 ? 'missing' : 'problem')
      })
    return () => {
      live = false
    }
  }, [name, code, query, attempt])

  useEffect(() => {
    if (catalogue) document.title = catalogue.branchName ? `${catalogue.companyName} · ${catalogue.branchName}` : catalogue.companyName
  }, [catalogue])

  // A shop's own window, sent to its customers: kept out of search engines.
  useEffect(() => {
    const meta = document.createElement('meta')
    meta.name = 'robots'
    meta.content = 'noindex'
    document.head.appendChild(meta)
    return () => meta.remove()
  }, [])

  const money = useMemo(() => moneyIn(catalogue?.currency ?? 'NGN'), [catalogue?.currency])
  const cards = useMemo(() => cardsOf(products), [products])
  const canAsk = catalogue?.whatsapp != null
  const pageUrl = code ? `${window.location.origin}/s/${name}/${code}` : catalogue ? catalogueUrl(catalogue.name) : ''

  async function showMore() {
    if (!catalogue) return
    setLoadingMore(true)
    try {
      const next = await shareApi.open(name, catalogue.page + 1, query)
      setCatalogue(next)
      setProducts((current) => [...current, ...next.products.filter((p) => !current.some((c) => c.id === p.id))])
    } catch {
      setState('problem')
    } finally {
      setLoadingMore(false)
    }
  }

  function toggle(product: PublicProduct) {
    setTicked((current) => {
      const next = new Map(current)
      if (next.has(product.id)) next.delete(product.id)
      else next.set(product.id, product)
      return next
    })
  }

  if (state === 'missing') {
    return (
      <Shell>
        <div className="mx-auto mt-16 max-w-sm text-center">
          <h1 className="text-lg font-semibold text-neutral-900">{words.missingTitle}</h1>
          <p className="mt-2 text-sm text-neutral-600">{words.missingBody}</p>
        </div>
      </Shell>
    )
  }

  if (state === 'problem' && !catalogue) {
    return (
      <Shell>
        <div className="mx-auto mt-16 max-w-sm text-center">
          <p className="text-sm text-neutral-700">{words.problem}</p>
          <Button className="mt-4" onClick={() => { setState('loading'); setAttempt((n) => n + 1) }}>
            {words.retry}
          </Button>
        </div>
      </Shell>
    )
  }

  if (picked?.ended && catalogue) {
    return (
      <Shell>
        <div className="mx-auto mt-16 max-w-sm text-center">
          <h1 className="text-lg font-semibold text-neutral-900">{words.endedTitle}</h1>
          <p className="mt-2 text-sm text-neutral-600">{words.endedBody(catalogue.companyName)}</p>
          <div className="mt-5 flex flex-col items-center gap-2">
            {catalogue.whatsapp && (
              <a
                href={whatsappLink(catalogue.whatsapp, words.greeting(catalogue.companyName).replace(' about:', ' about a new link.'))}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-11 items-center justify-center gap-2 rounded-md bg-primary-600 px-4 text-sm font-semibold text-white hover:bg-primary-700"
              >
                <MessageCircle className="h-4 w-4" aria-hidden="true" />
                {words.message(catalogue.companyName)}
              </a>
            )}
            {picked.catalogueName && (
              <a href={`/s/${picked.catalogueName}`} className="text-sm font-medium text-primary-700 hover:underline">
                {words.fullCatalogue}
              </a>
            )}
          </div>
        </div>
      </Shell>
    )
  }

  return (
    <Shell bottomPadding={ticked.size > 0}>
      <header className="flex items-center gap-3">
        {catalogue?.logoUrl ? (
          <img src={catalogue.logoUrl} alt="" className="h-12 w-12 rounded-lg border border-neutral-200 object-cover" />
        ) : (
          <div aria-hidden="true" className="flex h-12 w-12 items-center justify-center rounded-lg bg-primary-50 text-lg font-semibold text-primary-700">
            {catalogue?.companyName.slice(0, 1).toUpperCase() ?? ''}
          </div>
        )}
        <div className="min-w-0">
          {catalogue ? (
            <>
              <h1 className="truncate text-lg font-semibold text-neutral-900">{catalogue.companyName}</h1>
              {catalogue.branchName && <p className="truncate text-sm text-neutral-600">{catalogue.branchName}</p>}
            </>
          ) : (
            <Skeleton className="h-6 w-40" />
          )}
        </div>
      </header>

      {picked && catalogue && (
        <p className="mt-4 rounded-md bg-primary-50 px-3 py-2 text-sm text-primary-900" data-picked-banner>
          <b className="font-semibold">{words.pickedFor}</b>
          {' · '}
          {words.goodUntil(endsText(picked.endsAt), catalogue.showsPrices)}
          {picked.changedAt &&
            ` · ${words.updated(new Date(picked.changedAt).toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true }).replace(' ', ''))}`}
        </p>
      )}

      <div className={picked ? 'hidden' : 'relative mt-4'}>
        <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-neutral-500" aria-hidden="true" />
        <input
          type="search"
          aria-label={words.search}
          placeholder={words.search}
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
          className="w-full rounded-md border border-neutral-200 bg-white py-2.5 pr-3 pl-9 text-sm placeholder:text-neutral-500 focus:border-primary-500 focus:ring-2 focus:ring-primary-100 focus:outline-none"
        />
      </div>

      {canAsk && cards.length > 1 && ticked.size === 0 && <p className="mt-3 text-sm text-neutral-600">{words.tickHint}</p>}

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {state === 'loading' && !catalogue
          ? [0, 1, 2, 3].map((n) => <Skeleton key={n} className="h-32 w-full rounded-lg" />)
          : cards.map((card) => (
              <article key={card.key} className="flex gap-3 rounded-lg border border-neutral-200 bg-white p-3" aria-label={card.title}>
                {card.imageUrl ? (
                  <img src={card.imageUrl} alt="" loading="lazy" className="h-20 w-20 shrink-0 rounded-md bg-neutral-100 object-cover" />
                ) : (
                  <div aria-hidden="true" className="h-20 w-20 shrink-0 rounded-md bg-neutral-100" />
                )}
                <div className="min-w-0 flex-1">
                  <h2 className="text-sm font-semibold text-neutral-900">{card.title}</h2>
                  {card.category && <p className="text-xs text-neutral-500">{card.category}</p>}
                  <ul className="mt-2 flex flex-col gap-1.5">
                    {card.options.map(({ product, label }) => {
                      const isTicked = ticked.has(product.id)
                      const body = (
                        <>
                          <span className="min-w-0 flex-1">
                            {card.options.length > 1 || label !== card.title ? (
                              <span className="block text-sm text-neutral-800">{label}</span>
                            ) : null}
                            <span className="flex flex-wrap items-center gap-x-2 text-sm">
                              {catalogue?.showsPrices && product.price != null && (
                                <span className="font-semibold text-neutral-900">
                                  {money(product.price)}
                                  <span className="font-normal text-neutral-500">{perUnit(product.priceUnit)}</span>
                                </span>
                              )}
                              {product.stock && (
                                <span
                                  className={
                                    product.stock === 'SOLD_OUT'
                                      ? 'text-xs font-medium text-neutral-500'
                                      : product.stock === 'FEW_LEFT'
                                        ? 'text-xs font-medium text-warning-700'
                                        : 'text-xs text-accent-700'
                                  }
                                >
                                  {product.stock === 'SOLD_OUT' ? words.soldOut : product.stock === 'FEW_LEFT' ? words.fewLeft : words.inStock}
                                </span>
                              )}
                            </span>
                          </span>
                        </>
                      )
                      return (
                        <li key={product.id}>
                          {canAsk ? (
                            <label className="flex cursor-pointer items-start gap-2 rounded-md p-1 -m-1 hover:bg-neutral-50">
                              <input
                                type="checkbox"
                                checked={isTicked}
                                onChange={() => toggle(product)}
                                aria-label={`Tick ${product.name}`}
                                className="mt-0.5 h-5 w-5 shrink-0 rounded border-neutral-300 text-primary-600 focus:ring-primary-500"
                              />
                              {body}
                            </label>
                          ) : (
                            <div className="flex items-start gap-2">{body}</div>
                          )}
                        </li>
                      )
                    })}
                  </ul>
                  {canAsk && catalogue && ticked.size === 0 && (
                    <a
                      href={whatsappLink(catalogue.whatsapp!, askMessage(catalogue, card.options.map((o) => o.product), money, pageUrl))}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-2 inline-flex items-center gap-1.5 text-sm font-medium text-primary-700 hover:underline"
                    >
                      <MessageCircle className="h-4 w-4" aria-hidden="true" />
                      {words.ask}
                    </a>
                  )}
                </div>
              </article>
            ))}
      </div>

      {state === 'ready' && cards.length === 0 && (
        <p className="mt-8 text-center text-sm text-neutral-600">{query ? words.noMatch(query) : words.empty}</p>
      )}

      {catalogue?.hasMore && (
        <div className="mt-4 flex justify-center">
          <Button variant="secondary" onClick={() => void showMore()} loading={loadingMore}>
            {words.more}
          </Button>
        </div>
      )}

      {canAsk && catalogue && ticked.size > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-neutral-200 bg-white px-4 py-3 shadow-lg">
          <div className="mx-auto flex max-w-3xl items-center gap-2">
            <a
              href={whatsappLink(catalogue.whatsapp!, askMessage(catalogue, [...ticked.values()], money, pageUrl))}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-md bg-primary-600 px-4 text-sm font-semibold text-white hover:bg-primary-700"
            >
              <Check className="h-4 w-4" aria-hidden="true" />
              {words.askAbout(ticked.size)}
            </a>
            <Button variant="secondary" onClick={() => setTicked(new Map())}>
              {words.clear}
            </Button>
          </div>
        </div>
      )}
    </Shell>
  )
}

function Shell({ children, bottomPadding = false }: { children: React.ReactNode; bottomPadding?: boolean }) {
  return (
    <div className="min-h-screen bg-neutral-50">
      <main className={`mx-auto max-w-3xl px-4 pt-6 ${bottomPadding ? 'pb-28' : 'pb-10'}`}>
        {children}
        <footer className="mt-10 flex items-center justify-center gap-2 text-xs text-neutral-500">
          <Logo size={16} variant="icon" />
          <span>{words.through}</span>
        </footer>
      </main>
    </div>
  )
}
