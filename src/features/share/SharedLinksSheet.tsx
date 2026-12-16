import { useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { ChevronLeft, ChevronRight, Copy, MessageCircle, Share2 } from 'lucide-react'
import { Button } from '@/components/Button'
import { ErrorState } from '@/components/ErrorState'
import { Sheet } from '@/components/Sheet'
import { Spinner } from '@/components/Spinner'
import { useToast } from '@/components/useToast'
import { useOnlineStatus } from '@/hooks/useOnlineStatus'
import { catalogueAddress, catalogueUrl, endsText, pickedUrl, shareApi } from '@/features/share/api'
import { LinkForm, ShareActions } from '@/features/share/LinkForm'
import { draftItems, itemsInput, type LinkDraft } from '@/features/share/linkDraft'
import type { BranchLink, SharedLinkDetail } from '@/features/share/types'
import { SHARED_LINKS_KEY, useSharedLinks, useShareSettings, withLink } from '@/features/share/useShareSettings'
import { isAppError } from '@/types/api'

/** The phone's own share sheet when there is one (research §9.1: people use it far more than our buttons). */
const canUseShareSheet = typeof navigator !== 'undefined' && typeof navigator.share === 'function'

/**
 * Inventory ⋯ › Shared links (GADGET_SELLERS_PLAN.md §9.5): a sheet from the bottom on a phone, a panel on the right on
 * a laptop. The catalogue link of the branch being worked at (every branch's, in "All branches"), with Share. The link
 * is made the first time it's shared, with a random name; its name, prices and number are changed in Settings.
 */
export function SharedLinksSheet({
  companyName,
  branchId,
  multi,
  sells,
  canChangeSettings,
  canPrice,
  openLinkId,
  onClose,
}: {
  companyName: string
  /** The branch being worked at; null shows every branch's link. */
  branchId: string | null
  multi: boolean
  /** Records sales: a company that doesn't shares products only (§9.6). */
  sells: boolean
  canChangeSettings: boolean
  /** Change selling prices: may type a link's own prices. */
  canPrice: boolean
  /** Opens straight on this link (from Search). */
  openLinkId?: string | null
  onClose: () => void
}) {
  const settings = useShareSettings()
  const links = branchId ? settings.links.filter((link) => link.branchId === branchId) : settings.links
  const picked = useSharedLinks(branchId)
  const [editingId, setEditingId] = useState<string | null>(openLinkId ?? null)

  if (editingId) {
    return (
      <LinkEditor
        id={editingId}
        companyName={companyName}
        sells={sells}
        canPrice={canPrice}
        onBack={() => {
          setEditingId(null)
          void picked.refetch()
        }}
        onClose={onClose}
      />
    )
  }

  return (
    <Sheet open onClose={onClose} title="Shared links" subtitle="Send customers a link to your products. They tick what they want and ask you on WhatsApp.">
      <div className="flex flex-col gap-3">
        {links.map((link) => (
          <CatalogueCard
            key={link.branchId}
            link={link}
            companyName={companyName}
            multi={multi}
            sells={sells}
            onSaved={(next) => settings.setData((current) => withLink(current, next))}
          />
        ))}
        {settings.loaded && links.length === 0 && <p className="text-sm text-neutral-600">There’s no branch here to share.</p>}

        <section aria-label="Links to picked products" className="mt-2">
          <h3 className="text-sm font-semibold text-neutral-900">Links to picked products</h3>
          {picked.links.length === 0 ? (
            <p className="mt-1 text-sm text-neutral-600">
              {picked.loading ? 'Loading…' : 'None working now. Tick products in Inventory, then Share, to send just those.'}
            </p>
          ) : (
            <ul className="mt-2 divide-y divide-neutral-100 rounded-lg border border-neutral-200 bg-white">
              {picked.links.map((link) => (
                <li key={link.id}>
                  <button
                    type="button"
                    onClick={() => setEditingId(link.id)}
                    data-shared-link={link.name ?? link.label}
                    className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-neutral-50"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-neutral-900">{link.name ?? link.label}</span>
                      <span className="block text-xs text-neutral-500">
                        {[
                          link.name ? (link.productCount === 1 ? '1 product' : `${link.productCount} products`) : null,
                          `ends ${endsText(link.endsAt)}`,
                          link.createdBy ? `by ${link.createdBy}` : null,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                    </span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-neutral-400" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <p className="text-sm text-neutral-600">
          {canChangeSettings ? (
            <>
              Change a catalogue link’s name, its prices or the WhatsApp number in{' '}
              <Link to="/app/settings#share-products" className="font-medium text-primary-700 hover:underline">
                Settings › Share products
              </Link>
              .
            </>
          ) : (
            'Someone who manages the company’s settings can change a catalogue link’s name, prices and number.'
          )}
        </p>
      </div>
    </Sheet>
  )
}

/** One link to picked products: change what it holds and its prices in place, share it again, or end it (§9.5). */
function LinkEditor({
  id,
  companyName,
  sells,
  canPrice,
  onBack,
  onClose,
}: {
  id: string
  companyName: string
  sells: boolean
  canPrice: boolean
  onBack: () => void
  onClose: () => void
}) {
  const { showToast } = useToast()
  const queryClient = useQueryClient()
  const [detail, setDetail] = useState<SharedLinkDetail | null>(null)
  const [draft, setDraft] = useState<LinkDraft | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<'save' | 'end' | null>(null)

  useEffect(() => {
    let live = true
    shareApi
      .link(id)
      .then((found) => {
        if (!live) return
        setDetail(found)
        setDraft({ name: found.link.name ?? '', showsPrices: found.link.showsPrices, days: null, items: draftItems(found.items) })
      })
      .catch((err) => live && setError(isAppError(err) ? err.message : 'We couldn’t load this link.'))
    return () => {
      live = false
    }
  }, [id])

  async function save() {
    if (!draft) return
    setBusy('save')
    setError(null)
    try {
      const saved = await shareApi.changeLink(id, {
        name: draft.name,
        showsPrices: draft.showsPrices,
        ...(draft.days ? { days: draft.days } : {}),
        items: itemsInput(draft, canPrice),
      })
      setDetail(saved)
      setDraft({ name: saved.link.name ?? '', showsPrices: saved.link.showsPrices, days: null, items: draftItems(saved.items) })
      void queryClient.invalidateQueries({ queryKey: SHARED_LINKS_KEY })
      showToast('Saved. The customer sees the change on the same link.', 'success')
    } catch (err) {
      setError(isAppError(err) ? err.message : 'That didn’t save. Try again.')
    } finally {
      setBusy(null)
    }
  }

  async function end() {
    setBusy('end')
    try {
      await shareApi.endLink(id)
      void queryClient.invalidateQueries({ queryKey: SHARED_LINKS_KEY })
      showToast('Link ended. Its name is deleted.', 'success')
      onBack()
    } catch (err) {
      setError(isAppError(err) ? err.message : 'That didn’t work. Try again.')
      setBusy(null)
    }
  }

  const title = detail ? (detail.link.name ?? detail.link.label) : 'Shared link'
  return (
    <Sheet
      open
      onClose={onClose}
      title={title}
      subtitle={detail ? `Ends ${endsText(detail.link.endsAt)}${detail.link.createdBy ? ` · by ${detail.link.createdBy}` : ''}` : undefined}
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button variant="secondary" onClick={onBack} disabled={busy != null}>
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            All links
          </Button>
          <Button onClick={() => void save()} loading={busy === 'save'} disabled={!draft || draft.items.length === 0 || busy === 'end'}>
            Save
          </Button>
        </div>
      }
    >
      {draft && detail ? (
        <div className="flex flex-col gap-5">
          <div>
            <p className="text-sm break-all text-neutral-700">{pickedUrl(detail.link).replace(/^https?:\/\//, '')}</p>
            <div className="mt-2">
              <ShareActions getUrl={async () => pickedUrl(detail.link)} title={`Picked for you at ${companyName}`} />
            </div>
          </div>
          <LinkForm draft={draft} onChange={setDraft} sells={sells} canPrice={canPrice} branchId={detail.link.branchId} editing />
          {error && <p className="text-sm text-danger-600">{error}</p>}
          <div className="border-t border-neutral-100 pt-4">
            <p className="text-sm text-neutral-600">Ending it stops the link at once and deletes its name.</p>
            <Button variant="danger" className="mt-2" onClick={() => void end()} loading={busy === 'end'} disabled={busy === 'save'}>
              End this link now
            </Button>
          </div>
        </div>
      ) : error ? (
        <ErrorState message={error} onRetry={onBack} />
      ) : (
        <div className="flex justify-center py-8">
          <Spinner />
        </div>
      )}
    </Sheet>
  )
}

function CatalogueCard({
  link,
  companyName,
  multi,
  sells,
  onSaved,
}: {
  link: BranchLink
  companyName: string
  multi: boolean
  sells: boolean
  onSaved: (link: BranchLink) => void
}) {
  const { showToast } = useToast()
  const online = useOnlineStatus()
  const [busy, setBusy] = useState(false)

  /** The link, made (or turned back on) first when needed. */
  async function ready(): Promise<BranchLink | null> {
    if (link.name && link.linkOn) return link
    setBusy(true)
    try {
      const made = await shareApi.share(link.branchId)
      onSaved(made)
      return made
    } catch (error) {
      showToast(isAppError(error) ? error.message : 'We couldn’t make the link. Check your connection and try again.', 'error')
      return null
    } finally {
      setBusy(false)
    }
  }

  const title = multi ? `${companyName} · ${link.branchName}` : companyName
  const message = (name: string) => `See what we have at ${title}: ${catalogueUrl(name)}`

  async function share() {
    const made = await ready()
    if (!made?.name) return
    try {
      await navigator.share({ title, text: `See what we have at ${title}`, url: catalogueUrl(made.name) })
    } catch {
      // Closed without sharing: nothing to say.
    }
  }

  async function copy() {
    const made = await ready()
    if (!made?.name) return
    try {
      await navigator.clipboard.writeText(catalogueUrl(made.name))
      showToast('Link copied.', 'success')
    } catch {
      showToast(catalogueUrl(made.name), 'info')
    }
  }

  async function whatsapp() {
    const made = await ready()
    if (!made?.name) return
    window.open(`https://wa.me/?text=${encodeURIComponent(message(made.name))}`, '_blank', 'noopener,noreferrer')
  }

  return (
    <section aria-label={`${link.branchName} catalogue`} className="rounded-lg border border-neutral-200 bg-white p-4">
      <h3 className="text-sm font-semibold text-neutral-900">{multi ? `${link.branchName} catalogue` : 'Your catalogue'}</h3>
      <p className="mt-0.5 text-sm break-all text-neutral-700" data-link-address>
        {link.name ? catalogueAddress(link.name) : 'Made when you first share it'}
      </p>
      <p className="mt-0.5 text-xs text-neutral-500">
        {link.name && !link.linkOn ? 'Turned off. Sharing it turns it on again.' : !sells ? 'Your products, without prices' : link.showsPrices ? 'With prices · what’s in stock' : 'Without prices · what’s in stock'}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        {canUseShareSheet ? (
          <Button onClick={() => void share()} loading={busy} disabled={!online}>
            <Share2 className="h-4 w-4" aria-hidden="true" />
            Share
          </Button>
        ) : (
          <Button onClick={() => void whatsapp()} loading={busy} disabled={!online}>
            <MessageCircle className="h-4 w-4" aria-hidden="true" />
            WhatsApp
          </Button>
        )}
        <Button variant="secondary" onClick={() => void copy()} disabled={busy || !online}>
          <Copy className="h-4 w-4" aria-hidden="true" />
          Copy link
        </Button>
      </div>
    </section>
  )
}
