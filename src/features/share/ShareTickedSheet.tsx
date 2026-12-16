import { useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Button } from '@/components/Button'
import { ErrorState } from '@/components/ErrorState'
import { Sheet } from '@/components/Sheet'
import { Spinner } from '@/components/Spinner'
import { endsText, pickedUrl, shareApi } from '@/features/share/api'
import { LinkForm, ShareActions } from '@/features/share/LinkForm'
import { draftItems, itemsInput, type LinkDraft } from '@/features/share/linkDraft'
import type { SharedLinkDetail } from '@/features/share/types'
import { SHARED_LINKS_KEY } from '@/features/share/useShareSettings'
import { isAppError } from '@/types/api'

/**
 * Share the ticked products with one customer (GADGET_SELLERS_PLAN.md §9.2): a sheet from the bottom on a phone, a
 * panel on a laptop. Today's prices to start (changed for this link only), 24 hours unless 3 or 7 days are picked, then
 * the phone's share sheet. Hidden products can be picked on purpose (§9.6).
 */
export function ShareTickedSheet({
  productIds,
  branchId,
  companyName,
  sells,
  canPrice,
  onClose,
}: {
  productIds: string[]
  branchId: string
  companyName: string
  sells: boolean
  canPrice: boolean
  onClose: () => void
}) {
  const queryClient = useQueryClient()
  // The ticks as the sheet opened: unticking behind it doesn't change what's being shared.
  const [ids] = useState(productIds)
  const [draft, setDraft] = useState<LinkDraft | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [made, setMade] = useState<SharedLinkDetail | null>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let live = true
    shareApi
      .preview(branchId, ids)
      .then((items) => live && setDraft({ name: '', showsPrices: true, days: 1, items: draftItems(items) }))
      .catch((err) => live && setError(isAppError(err) ? err.message : 'We couldn’t load these products.'))
    return () => {
      live = false
    }
  }, [branchId, ids, attempt])

  async function make() {
    if (!draft) return
    setSaving(true)
    setError(null)
    try {
      const link = await shareApi.createLink({
        branchId,
        name: draft.name,
        showsPrices: draft.showsPrices,
        days: draft.days ?? 1,
        items: itemsInput(draft, canPrice),
      })
      setMade(link)
      void queryClient.invalidateQueries({ queryKey: SHARED_LINKS_KEY })
    } catch (err) {
      setError(isAppError(err) ? err.message : 'We couldn’t make the link. Check your connection and try again.')
    } finally {
      setSaving(false)
    }
  }

  const count = draft?.items.length ?? ids.length
  const title = made ? 'Your link is ready' : count === 1 ? 'Share 1 product' : `Share ${count} products`

  return (
    <Sheet
      open
      onClose={onClose}
      title={title}
      subtitle={made ? `Works until ${endsText(made.link.endsAt)}. Find it again in ⋯ › Shared links.` : 'A link for one customer, at the prices you set here.'}
      footer={
        made ? (
          <div className="flex justify-end">
            <Button variant="secondary" onClick={onClose}>
              Done
            </Button>
          </div>
        ) : (
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={onClose} disabled={saving}>
              Cancel
            </Button>
            <Button onClick={() => void make()} loading={saving} disabled={!draft || draft.items.length === 0}>
              Make the link
            </Button>
          </div>
        )
      }
    >
      {made ? (
        <div className="flex flex-col gap-3">
          <p className="text-sm break-all text-neutral-800" data-picked-address>
            {pickedUrl(made.link).replace(/^https?:\/\//, '')}
          </p>
          <ShareActions getUrl={async () => pickedUrl(made.link)} title={`Picked for you at ${companyName}`} />
        </div>
      ) : draft ? (
        <div className="flex flex-col gap-3">
          <LinkForm draft={draft} onChange={setDraft} sells={sells} canPrice={canPrice} branchId={branchId} editing={false} />
          {error && <p className="text-sm text-danger-600">{error}</p>}
        </div>
      ) : error ? (
        <ErrorState message={error} onRetry={() => { setError(null); setAttempt((n) => n + 1) }} />
      ) : (
        <div className="flex justify-center py-8">
          <Spinner />
        </div>
      )}
    </Sheet>
  )
}
