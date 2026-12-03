import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { MonitorPlay } from 'lucide-react'
import { useAuth } from '@/auth/useAuth'
import { track } from '@/marketing/analytics'
import { deleteAllDrafts } from '@/features/drafts/draftStore'
import { stopOutbox } from '@/features/outbox/outboxStore'
import { formatMinutes, setVisitorDemoMark, tryDemoApi, visitorDemoMark } from '@/features/tryDemo/tryDemoApi'

/** The page tells the server the visitor is still there at most this often. */
const SEEN_EVERY_MS = 60_000

/**
 * The bar across the top of a visitor's demo (TRY_THE_DEMO_PLAN.md, version 1): whose demo this is, how long it
 * lasts unused, "Start my own free" and "End demo". Ending asks once, in place (no popup), then deletes the demo and
 * clears it from this browser.
 */
export function DemoBar() {
  const { client, logout } = useAuth()
  const navigate = useNavigate()
  const [confirming, setConfirming] = useState(false)
  const [ending, setEnding] = useState(false)
  const lastSeen = useRef(0)
  const mark = visitorDemoMark()
  const inDemo = mark != null && client?.id === mark.clientId

  // Something the visitor did - a tap, a key - keeps the demo from ending as unused. An open tab alone doesn't.
  useEffect(() => {
    if (!inDemo) return
    function seen() {
      const now = Date.now()
      if (now - lastSeen.current < SEEN_EVERY_MS) return
      lastSeen.current = now
      void tryDemoApi.seen().catch(() => {
        // Missed: the next tap tries again.
        lastSeen.current = 0
      })
    }
    window.addEventListener('pointerdown', seen, { passive: true })
    window.addEventListener('keydown', seen)
    return () => {
      window.removeEventListener('pointerdown', seen)
      window.removeEventListener('keydown', seen)
    }
  }, [inDemo])

  if (!inDemo || mark == null) return null

  async function endDemo() {
    if (mark == null) return
    setEnding(true)
    try {
      await tryDemoApi.end()
    } catch {
      // Ended or not, it leaves this browser; the server deletes it when it runs out.
    }
    track('demo_ended', { how: 'visitor' })
    await clearFromThisBrowser(mark.clientId)
    await logout()
    window.location.assign('/try')
  }

  /** Signup is for someone signed out: this browser leaves the demo (it stays theirs, /try opens it again). */
  async function startOwn() {
    track('demo_signup_clicked')
    navigate('/try', { replace: true })
    await logout()
    window.location.assign('/signup')
  }

  return (
    <div
      role="status"
      className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 bg-primary-900 px-4 py-2 text-sm text-white sm:px-6"
    >
      <MonitorPlay className="h-4 w-4 shrink-0" aria-hidden="true" />
      {confirming ? (
        <>
          <p className="flex-1">End your demo? Everything in it is cleared and can’t be brought back.</p>
          <button
            type="button"
            disabled={ending}
            onClick={() => void endDemo()}
            className="rounded-md bg-white px-3 py-1 font-medium text-primary-900 hover:bg-white/90 focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none disabled:opacity-60"
          >
            {ending ? 'Ending…' : 'Yes, end it'}
          </button>
          <button
            type="button"
            disabled={ending}
            onClick={() => setConfirming(false)}
            className="rounded-md border border-white/40 px-3 py-1 font-medium hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none"
          >
            Keep going
          </button>
        </>
      ) : (
        <>
          <p className="flex-1">
            <strong>Your demo restaurant.</strong> Try anything: it’s only yours, and it clears{' '}
            {formatMinutes(mark.idleMinutes)} after you stop using it.
          </p>
          <button
            type="button"
            onClick={() => void startOwn()}
            className="rounded-md bg-action px-3 py-1 font-medium text-white hover:bg-action-hover focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none"
          >
            Start my own free
          </button>
          <button
            type="button"
            onClick={() => setConfirming(true)}
            className="rounded-md border border-white/40 px-3 py-1 font-medium hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none"
          >
            End demo
          </button>
        </>
      )}
    </div>
  )
}

/** Nothing of the demo stays in this browser: changes waiting to send, drafts, the on-device copies. */
async function clearFromThisBrowser(clientId: string): Promise<void> {
  setVisitorDemoMark(null)
  await Promise.all([stopOutbox({ deleteData: true }), deleteAllDrafts()]).catch(() => undefined)
  try {
    const databases = (await indexedDB.databases?.()) ?? []
    for (const database of databases) {
      if (database.name?.includes(clientId)) indexedDB.deleteDatabase(database.name)
    }
  } catch {
    // Browsers without databases(): the copies are deleted with the session on sign-out.
  }
}
