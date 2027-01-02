import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { useUndoServed, type Served } from '@/features/selling/bills/useUndoServed'

/** As long as a toast with Undo stays up. */
const UNDO_MS = 8000

/** "Room 5 served. · Undo" above quick mode's Tabs and Tables: it covers the toasts, so the message shows here. */
export function JustServed() {
  const served = (useLocation().state as { served?: Served } | null)?.served
  return served ? <Said key={served.at} served={served} /> : null
}

function Said({ served }: { served: Served }) {
  const undo = useUndoServed()
  const left = UNDO_MS - (Date.now() - served.at)
  const [gone, setGone] = useState(left <= 0)
  useEffect(() => {
    const timer = window.setTimeout(() => setGone(true), Math.max(0, UNDO_MS - (Date.now() - served.at)))
    return () => window.clearTimeout(timer)
  }, [served.at])
  const [failed, setFailed] = useState<string | null>(null)
  if (failed) {
    return (
      <p role="alert" className="mb-3 rounded-md bg-danger-50 px-3 py-2 text-sm text-danger-800">
        {failed}
      </p>
    )
  }
  if (gone) return null
  return (
    <div role="status" data-just-served className="mb-3 flex items-center justify-between gap-3 rounded-md border border-accent-200 bg-accent-50 pl-4 text-sm text-accent-900">
      <span>{served.label} served.</span>
      <button
        type="button"
        onClick={() => {
          setGone(true)
          void undo(served).then(setFailed)
        }}
        className="inline-flex min-h-11 items-center px-4 font-semibold underline underline-offset-2"
      >
        Undo
      </button>
    </div>
  )
}
