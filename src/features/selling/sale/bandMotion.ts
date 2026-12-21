/**
 * The sale list's two moves (owner, 2026-12-21: fast - they happen hundreds of times a day): a plate copied by "+ Same
 * again" grows out from under its plate, and a plate taken off folds up into its top edge, the gap closing with it.
 * Height, padding and the band's gap move together, so nothing below jumps. None with reduced motion.
 */

/** The grey gap between bands (gap-2.5): a band that opens or closes takes it with it. */
const GAP = '-0.625rem'
const OPEN_MS = 200
const CLOSE_MS = 160

const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** The rows of a plate: its own line and its add-ons'. */
export function plateRows(key: string): HTMLElement[] {
  return Array.from(document.querySelectorAll<HTMLElement>(`[data-line-key="${CSS.escape(key)}"], [data-with-key="${CSS.escape(key)}"]`))
}

function shape(row: HTMLElement) {
  const style = getComputedStyle(row)
  return { height: `${row.offsetHeight}px`, paddingTop: style.paddingTop, paddingBottom: style.paddingBottom, marginTop: style.marginTop }
}

/** Grows a row from nothing (its band's first row brings the gap above it); then makes sure it can be seen. */
export function openRow(row: HTMLElement, first: boolean) {
  if (still()) {
    row.scrollIntoView({ block: 'nearest' })
    return
  }
  const end = shape(row)
  const start = { height: '0px', paddingTop: '0px', paddingBottom: '0px', marginTop: first ? GAP : end.marginTop, opacity: 0 }
  row.style.overflow = 'hidden'
  const motion = row.animate([start, { ...end, opacity: 1 }], { duration: OPEN_MS, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' })
  motion.onfinish = motion.oncancel = () => {
    row.style.overflow = ''
    row.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }
}

/** Folds the rows up into their top edge, the gap above going with them, then calls `done` (which takes them off). */
export function closeRows(rows: HTMLElement[], done: () => void) {
  if (still() || rows.length === 0) {
    done()
    return
  }
  const motions = rows.map((row, index) => {
    const from = shape(row)
    row.style.overflow = 'hidden'
    row.style.pointerEvents = 'none'
    return row.animate(
      [
        { ...from, opacity: 1 },
        { height: '0px', paddingTop: '0px', paddingBottom: '0px', marginTop: index === 0 ? GAP : from.marginTop, opacity: 0 },
      ],
      { duration: CLOSE_MS, easing: 'cubic-bezier(0.4, 0, 1, 1)', fill: 'forwards' },
    )
  })
  void Promise.all(motions.map((motion) => motion.finished.catch(() => undefined))).then(done)
}
