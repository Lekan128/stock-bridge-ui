import { useState } from 'react'
import { buttonClassName } from '@/components/Button'
import { Sheet } from '@/components/Sheet'
import { shareApi } from '@/features/share/api'
import { isAppError } from '@/types/api'

/**
 * Share products while it's off (GADGET_SELLERS_PLAN.md §9.11, owner 2026-12-16: what's off shows up where it would be
 * used). Says what it does and switches it on right here; nothing goes out until a link is shared.
 */
export function TurnOnShareSheet({ onClose, onTurnedOn }: { onClose: () => void; onTurnedOn: () => void }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function turnOn() {
    setBusy(true)
    setError(null)
    try {
      await shareApi.setOn(true)
      onTurnedOn()
    } catch (err) {
      setError(isAppError(err) ? err.message : 'Couldn’t switch it on. Check your connection and try again.')
      setBusy(false)
    }
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title="Share products"
      footer={
        <div className="flex flex-col items-center gap-1">
          <button type="button" onClick={() => void turnOn()} disabled={busy} className={buttonClassName('action', 'h-12 w-full text-base font-semibold')}>
            {busy ? 'Switching on…' : 'Turn on'}
          </button>
          <button type="button" onClick={onClose} disabled={busy} className="h-11 text-[15px] font-semibold text-primary-600 hover:underline">
            Not now
          </button>
        </div>
      }
    >
      <div className="flex flex-col gap-3 text-sm text-neutral-700">
        <p className="text-[15px]">
          Send customers a link to your products, with or without prices. They tick what they want and ask you on WhatsApp.
        </p>
        <p className="text-neutral-600">It’s off. Turning it on changes nothing until you share a link.</p>
        {error && (
          <p className="text-danger-700" role="alert">
            {error}
          </p>
        )}
      </div>
    </Sheet>
  )
}
