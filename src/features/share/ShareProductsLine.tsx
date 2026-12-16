import { useState, type FormEvent } from 'react'
import { ChevronRight } from 'lucide-react'
import { Button } from '@/components/Button'
import { Sheet } from '@/components/Sheet'
import { TextField } from '@/components/TextField'
import { useToast } from '@/components/useToast'
import { useOnlineStatus } from '@/hooks/useOnlineStatus'
import { catalogueAddress, shareApi } from '@/features/share/api'
import { LINK_NAME_MAX, type BranchLink } from '@/features/share/types'
import { useShareSettings, withLink } from '@/features/share/useShareSettings'
import { SettingLine, SettingSwitch } from '@/features/settings/parts'
import { isAppError } from '@/types/api'

/** What a link's row says: its address and how it shows, or that it hasn't been shared. */
function linkState(link: BranchLink, sells: boolean): string {
  if (!link.name) return 'not shared yet'
  const parts = [catalogueAddress(link.name)]
  if (!link.linkOn) parts.push('turned off')
  else if (sells) parts.push(link.showsPrices ? 'with prices' : 'without prices')
  return parts.join(' · ')
}

/**
 * Settings › Stock › Share products (GADGET_SELLERS_PLAN.md §9.8): the switch, off until turned on, and each branch's
 * catalogue link - its name, prices, the WhatsApp number customers message, and turning it off - each changed in a
 * sheet. Switching sharing off never stops a link already sent (D8): those stay listed as still working, each with its
 * own way to turn it off. Supplier links (purchase orders, price requests) are separate and never affected.
 */
export function ShareProductsLine({ canChange, sells, multi }: { canChange: boolean; sells: boolean; multi: boolean }) {
  const { showToast } = useToast()
  const online = useOnlineStatus()
  const [busy, setBusy] = useState(false)
  const [editing, setEditing] = useState<BranchLink | null>(null)
  const settings = useShareSettings()

  async function flip(next: boolean) {
    setBusy(true)
    try {
      settings.setData(await shareApi.setOn(next))
      showToast(
        next
          ? 'Share products on: share your catalogue from Inventory ⋯ › Shared links.'
          : 'Share products off. Links already sent keep working until you turn them off.',
        'success',
      )
    } catch (error) {
      showToast(isAppError(error) ? error.message : "Couldn't change that. Try again.", 'error')
    } finally {
      setBusy(false)
    }
  }

  const shown = settings.on ? settings.links : settings.links.filter((link) => link.linkOn && link.name)

  return (
    <SettingLine
      id="share-products"
      aside={canChange && settings.loaded ? <SettingSwitch id="share-products" on={settings.on} disabled={busy || !online} onChange={(next) => void flip(next)} /> : undefined}
    >
      {shown.length > 0 && (
        <div className="mt-1.5">
          {!settings.on && <p className="text-sm font-medium text-neutral-700">Still working:</p>}
          {shown.map((link) => {
            const text = (
              <span className="min-w-0">
                {multi && <b className="font-semibold text-neutral-800">{link.branchName}: </b>}
                {linkState(link, sells)}
              </span>
            )
            return canChange ? (
              <button
                key={link.branchId}
                type="button"
                onClick={() => setEditing(link)}
                aria-label={`Change ${link.branchName}’s catalogue link`}
                className="-mx-2 flex min-h-9 w-full items-center justify-between gap-3 rounded-md px-2 py-1 text-left text-sm text-neutral-700 hover:bg-neutral-50 focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:outline-none"
              >
                {text}
                <ChevronRight className="h-4 w-4 shrink-0 text-neutral-400" aria-hidden="true" />
              </button>
            ) : (
              <p key={link.branchId} className="flex py-1 text-sm text-neutral-600">
                {text}
              </p>
            )
          })}
        </div>
      )}
      {editing && (
        <LinkSheet
          link={settings.links.find((link) => link.branchId === editing.branchId) ?? editing}
          sells={sells}
          sharingOn={settings.on}
          onClose={() => setEditing(null)}
          onSaved={(link) => settings.setData((current) => withLink(current, link))}
        />
      )}
    </SettingLine>
  )
}

/** One branch's catalogue link: its name, prices, number, and on or off. A sheet, never a popup in the middle. */
function LinkSheet({
  link,
  sells,
  sharingOn,
  onClose,
  onSaved,
}: {
  link: BranchLink
  sells: boolean
  sharingOn: boolean
  onClose: () => void
  onSaved: (link: BranchLink) => void
}) {
  const { showToast } = useToast()
  const [name, setName] = useState(link.name ?? '')
  const [nameError, setNameError] = useState<string | null>(null)
  const [number, setNumber] = useState(link.whatsappOwn ? (link.whatsapp ?? '') : '')
  const [numberError, setNumberError] = useState<string | null>(null)
  const [busy, setBusy] = useState<'name' | 'number' | 'prices' | 'on' | null>(null)

  async function run(kind: NonNullable<typeof busy>, call: () => Promise<BranchLink>, done: string, onError: (message: string) => void) {
    setBusy(kind)
    try {
      onSaved(await call())
      showToast(done, 'success')
    } catch (error) {
      onError(isAppError(error) ? error.message : 'That didn’t save. Try again.')
    } finally {
      setBusy(null)
    }
  }

  function saveName(event: FormEvent) {
    event.preventDefault()
    setNameError(null)
    void run('name', () => shareApi.rename(link.branchId, name), 'Link name changed. The old one keeps working for 30 days.', setNameError)
  }

  function saveNumber(event: FormEvent) {
    event.preventDefault()
    setNumberError(null)
    void run('number', () => shareApi.change(link.branchId, { whatsapp: number }), 'WhatsApp number saved.', setNumberError)
  }

  const fail = (message: string) => showToast(message, 'error')

  return (
    <Sheet open onClose={onClose} title={`${link.branchName}’s catalogue link`} subtitle={link.name ? catalogueAddress(link.name) : 'Not shared yet'}>
      <div className="flex flex-col gap-6">
        <form onSubmit={saveName} className="flex flex-col gap-2">
          <TextField
            id="link-name"
            label="Link name"
            hint="What customers type after /s/. Letters, numbers and dashes. It can’t be your Business ID."
            maxLength={LINK_NAME_MAX}
            value={name}
            error={nameError ?? undefined}
            onChange={(event) => {
              setName(event.target.value.toLowerCase())
              setNameError(null)
            }}
          />
          <Button type="submit" variant="secondary" loading={busy === 'name'} disabled={!name.trim() || name.trim() === link.name} className="self-start">
            Save name
          </Button>
        </form>

        {sells && (
          <div className="flex items-start justify-between gap-4">
            <div>
              <p id="shows-prices-label" className="text-sm font-medium text-neutral-900">
                Show prices
              </p>
              <p className="text-sm text-neutral-600">Customers see each product’s selling price at this branch.</p>
            </div>
            <SettingSwitch
              id="shows-prices"
              on={link.showsPrices}
              disabled={busy != null}
              onChange={(next) =>
                void run('prices', () => shareApi.change(link.branchId, { showsPrices: next }), next ? 'Prices shown.' : 'Prices hidden.', fail)
              }
            />
          </div>
        )}

        {sells && (
          <form onSubmit={saveNumber} className="flex flex-col gap-2">
            <TextField
              id="link-whatsapp"
              label="WhatsApp number customers message"
              type="tel"
              placeholder={link.whatsappOwn ? undefined : (link.whatsapp ?? '+234 803 123 4567')}
              hint={
                link.whatsappOwn || !link.whatsapp
                  ? 'Leave it empty to use the branch’s phone number.'
                  : `Empty uses ${link.whatsapp}, the branch’s or company’s phone.`
              }
              value={number}
              error={numberError ?? undefined}
              onChange={(event) => {
                setNumber(event.target.value)
                setNumberError(null)
              }}
            />
            <Button type="submit" variant="secondary" loading={busy === 'number'} className="self-start">
              Save number
            </Button>
          </form>
        )}

        {link.name && (
          <div className="border-t border-neutral-100 pt-4">
            {link.linkOn ? (
              <>
                <p className="text-sm text-neutral-600">Turning it off stops this link for everyone you sent it to.</p>
                <Button
                  variant="danger"
                  className="mt-2"
                  loading={busy === 'on'}
                  onClick={() => void run('on', () => shareApi.change(link.branchId, { linkOn: false }), 'Link turned off.', fail)}
                >
                  Turn off this link
                </Button>
              </>
            ) : (
              sharingOn && (
                <Button
                  variant="secondary"
                  loading={busy === 'on'}
                  onClick={() => void run('on', () => shareApi.change(link.branchId, { linkOn: true }), 'Link turned on again.', fail)}
                >
                  Turn this link on again
                </Button>
              )
            )}
          </div>
        )}
      </div>
    </Sheet>
  )
}
