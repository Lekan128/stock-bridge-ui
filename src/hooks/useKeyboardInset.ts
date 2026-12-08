import { useEffect, useState } from 'react'

/**
 * How much of the bottom of the window the phone's keyboard covers, in pixels (0 when it's closed). Safari, and Chrome
 * on Android since 108, leave the page its full height when the keyboard opens and only shrink the visual viewport, so
 * a bar pinned to the bottom would sit under the keyboard. A bar that follows the keyboard lifts itself by this much.
 */
export function useKeyboardInset(enabled = true): number {
  const [inset, setInset] = useState(0)
  useEffect(() => {
    const viewport = window.visualViewport
    if (!enabled || !viewport) {
      setInset(0)
      return
    }
    const measure = () => setInset(Math.max(0, Math.round(window.innerHeight - viewport.height - viewport.offsetTop)))
    measure()
    viewport.addEventListener('resize', measure)
    viewport.addEventListener('scroll', measure)
    return () => {
      viewport.removeEventListener('resize', measure)
      viewport.removeEventListener('scroll', measure)
    }
  }, [enabled])
  return inset
}
