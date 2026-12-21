import { useEffect, useState } from 'react'

/** A line just added ("+ Same again", Undo), kept while it grows in and is lit (bandMotion, .animate-just-added), then let go. */
export function useJustAdded(): [string | null, (key: string) => void] {
  const [key, setKey] = useState<string | null>(null)
  useEffect(() => {
    if (!key) return
    const timer = window.setTimeout(() => setKey(null), 1400)
    return () => window.clearTimeout(timer)
  }, [key])
  return [key, setKey]
}
