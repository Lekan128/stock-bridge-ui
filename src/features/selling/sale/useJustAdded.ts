import { useEffect, useState } from 'react'

/** A line just added, kept for as long as its light lasts (index.css .animate-just-added), then let go. */
export function useJustAdded(): [string | null, (key: string) => void] {
  const [key, setKey] = useState<string | null>(null)
  useEffect(() => {
    if (!key) return
    const timer = window.setTimeout(() => setKey(null), 1700)
    return () => window.clearTimeout(timer)
  }, [key])
  return [key, setKey]
}
