import { useEffect, useState } from 'react'

/** Marks the demo's own floating things, so they don't measure themselves. */
export const DEMO_FLOAT = 'data-demo-float'

const PROBES_FROM_RIGHT = [30, 200, 380]

/**
 * How far up the demo's corner things (the version 3 card, the guide's folded line) must sit to stay clear of the
 * page's own bar at the bottom of the screen (Send stock, a purchase order, recording a delivery): they never cover the
 * page's main button. Pages don't share one bar, so it is measured: whatever fixed or sticky bar is under the corner.
 * 0 when there is none. Checked twice a second while {@code enabled}.
 */
export function useBottomBarClearance(enabled: boolean): number {
  const [clearance, setClearance] = useState(0)
  useEffect(() => {
    if (!enabled) {
      setClearance(0)
      return
    }
    const measure = () => setClearance(barHeightUnderCorner())
    measure()
    const timer = window.setInterval(measure, 500)
    window.addEventListener('resize', measure)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('resize', measure)
    }
  }, [enabled])
  return clearance
}

function barHeightUnderCorner(): number {
  const height = window.innerHeight
  let highest = 0
  for (const fromRight of PROBES_FROM_RIGHT) {
    const x = window.innerWidth - fromRight
    if (x < 0) continue
    for (const element of document.elementsFromPoint(x, height - 8)) {
      if (element.closest(`[${DEMO_FLOAT}]`)) continue
      const bar = pinnedAncestor(element)
      if (bar) highest = Math.max(highest, height - bar.getBoundingClientRect().top)
      break
    }
  }
  return Math.round(highest)
}

/** The nearest fixed or sticky ancestor that is a bar along the bottom (not a whole side panel). */
function pinnedAncestor(start: Element): Element | null {
  for (let element: Element | null = start; element && element !== document.body; element = element.parentElement) {
    const position = window.getComputedStyle(element).position
    if (position !== 'fixed' && position !== 'sticky') continue
    const rect = element.getBoundingClientRect()
    const alongTheBottom = rect.bottom >= window.innerHeight - 30 && rect.height < window.innerHeight * 0.4
    return alongTheBottom ? element : null
  }
  return null
}
