import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Copy, MessageCircle, Share2 } from 'lucide-react'
import { Button } from '@/components/Button'
import { Sheet } from '@/components/Sheet'
import { useToast } from '@/components/useToast'
import { useOnlineStatus } from '@/hooks/useOnlineStatus'
import { catalogueAddress, catalogueUrl, shareApi } from '@/features/share/api'
import type { BranchLink } from '@/features/share/types'
import { useShareSettings, withLink } from '@/features/share/useShareSettings'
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
  onClose,
}: {
  companyName: string
  /** The branch being worked at; null shows every branch's link. */
  branchId: string | null
  multi: boolean
  /** Records sales: a company that doesn't shares products only (§9.6). */
  sells: boolean
  canChangeSettings: boolean
  onClose: () => void
}) {
  const settings = useShareSettings()
  const links = branchId ? settings.links.filter((link) => link.branchId === branchId) : settings.links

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
        <p className="text-sm text-neutral-600">
          {canChangeSettings ? (
            <>
              Change a link’s name, its prices or the WhatsApp number in{' '}
              <Link to="/app/settings#share-products" className="font-medium text-primary-700 hover:underline">
                Settings › Share products
              </Link>
              .
            </>
          ) : (
            'Someone who manages the company’s settings can change a link’s name, prices and number.'
          )}
        </p>
      </div>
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
