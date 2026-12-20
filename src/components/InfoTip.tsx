import { useId, useState, type ReactNode } from 'react'

/**
 * A small (i) beside a heading that opens a longer "why" under it (SELL_IN_UNITS_PLAN.md, owner 2026-12-20).
 *
 * A toggletip, not a tooltip: it opens on tap or Enter/Space (hover doesn't exist on a phone), stays open while the
 * field is filled in, and closes on a second tap or Escape. It opens IN the page, pushing what's below down, so it
 * never covers the field it explains. Nothing a person must know lives only in it: one short line stays on screen.
 *
 * Two parts sharing one state, so the panel can sit under the whole heading row rather than next to the icon:
 *
 * ```tsx
 * const tip = useInfoTip()
 * <h3>Stock unit <InfoTipButton tip={tip} label="About the stock unit" /></h3>
 * <InfoTipPanel tip={tip}>Pick the one that stays true …</InfoTipPanel>
 * ```
 */
export interface InfoTipState {
  open: boolean
  id: string
  toggle: () => void
  close: () => void
}

export function useInfoTip(): InfoTipState {
  const [open, setOpen] = useState(false)
  const id = useId()
  return { open, id, toggle: () => setOpen((now) => !now), close: () => setOpen(false) }
}

/** The (i): a 16 px circle inside a 32 px tap area that doesn't push the heading around. */
export function InfoTipButton({ tip, label }: { tip: InfoTipState; label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-expanded={tip.open}
      aria-controls={tip.id}
      onClick={tip.toggle}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && tip.open) {
          event.stopPropagation()
          tip.close()
        }
      }}
      className="group -my-1.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full align-middle focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:outline-none"
      data-info-tip
    >
      <span
        aria-hidden="true"
        className={`inline-flex h-4 w-4 items-center justify-center rounded-full border font-serif text-[11px] leading-none font-semibold italic ${
          tip.open
            ? 'border-primary-800 bg-primary-800 text-white'
            : 'border-neutral-500 text-neutral-600 group-hover:border-primary-600 group-hover:text-primary-700'
        }`}
      >
        i
      </span>
    </button>
  )
}

export function InfoTipPanel({ tip, children }: { tip: InfoTipState; children: ReactNode }) {
  if (!tip.open) return null
  return (
    <div id={tip.id} role="note" className="rounded-md border border-primary-200 bg-primary-50 px-3 py-2 text-xs leading-relaxed text-primary-900">
      {children}
    </div>
  )
}
