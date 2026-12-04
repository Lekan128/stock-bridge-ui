import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { ChevronDown, ChevronUp, MonitorPlay } from 'lucide-react'
import { useAuth } from '@/auth/useAuth'
import { track } from '@/marketing/analytics'
import { deleteAllDrafts } from '@/features/drafts/draftStore'
import { getOutboxState, processOutbox, stopOutbox } from '@/features/outbox/outboxStore'
import {
  formatMinutes,
  setVisitorDemoMark,
  tryDemoApi,
  visitorDemoMark,
  type DemoPerson,
} from '@/features/tryDemo/tryDemoApi'
import { DEFAULT_AUTHENTICATED_PATH } from '@/utils/redirectTarget'

/** The page tells the server the visitor is still there at most this often. */
const SEEN_EVERY_MS = 60_000

/**
 * The bar across the top of a visitor's demo (TRY_THE_DEMO_PLAN.md): whose demo this is, how long it lasts unused,
 * "Try it as" (version 2: use the app as any of the restaurant's people), "Start my own free" and "End demo". Ending
 * asks once and the people open, both in place under the bar (no popup).
 */
export function DemoBar({ inQuickMode = false }: { inQuickMode?: boolean }) {
  const { client, logout, replaceTenantSession } = useAuth()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [confirming, setConfirming] = useState(false)
  const [ending, setEnding] = useState(false)
  const lastSeen = useRef(0)
  const mark = visitorDemoMark()
  const inDemo = mark != null && client?.id === mark.clientId

  const [people, setPeople] = useState<DemoPerson[] | null>(null)
  const [peopleOpen, setPeopleOpen] = useState(false)
  const [switching, setSwitching] = useState<string | null>(null)
  const [unsent, setUnsent] = useState<{ person: DemoPerson; count: number } | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const current = people?.find((person) => person.current)

  // Who's who, for the button's words; asked once per page (a switch reloads the page).
  useEffect(() => {
    if (!inDemo) return
    tryDemoApi
      .people()
      .then(setPeople)
      .catch(() => setPeople(null))
  }, [inDemo])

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

  // Quick mode covers the screen and shows its own bar (QuickModePage); the one behind it steps aside.
  const quickModeOpen = pathname === '/app/quick' || pathname.startsWith('/app/quick/')
  if (!inDemo || mark == null || (quickModeOpen && !inQuickMode)) return null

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

  /**
   * "Try it as": the visitor's waiting changes go first (they belong to the person who made them, on this device), then
   * the app starts again as that person - a full reload, so nothing on screen or in memory is the last person's. Other
   * open tabs of the demo follow by themselves (AuthContext reloads a tab when the signed-in person changes).
   */
  async function tryAs(person: DemoPerson, { anyway = false } = {}) {
    setProblem(null)
    setUnsent(null)
    setSwitching(person.userId)
    if (!anyway) {
      const left = await sendWaitingChanges()
      if (left > 0) {
        setUnsent({ person, count: left })
        setSwitching(null)
        return
      }
    }
    try {
      const session = await tryDemoApi.switchTo(person.userId)
      track('demo_role_switched', { role: person.role })
      try {
        // Opens as a fresh sign-in would: a waiter set to start in quick mode lands there (StartInQuickMode), and the
        // owner opens on all branches, as when the demo first opened.
        sessionStorage.removeItem('pp.opened')
        if (person.where === 'All branches') localStorage.setItem(`pp.working-branch.${person.userId}`, 'ALL')
      } catch {
        // No storage: the app asks, as it would anyone.
      }
      replaceTenantSession(session, DEFAULT_AUTHENTICATED_PATH)
    } catch {
      setSwitching(null)
      setProblem(navigator.onLine ? 'Couldn’t switch just now. Try again.' : 'You’re offline: switching needs a connection.')
    }
  }

  /** Signup is for someone signed out: this browser leaves the demo (it stays theirs, /try opens it again). */
  async function startOwn() {
    track('demo_signup_clicked')
    navigate('/try', { replace: true })
    await logout()
    window.location.assign('/signup')
  }

  const roleCount = (role: string) => people?.filter((person) => person.role === role).length ?? 0
  const label = (person: DemoPerson) => (roleCount(person.role) > 1 && person.where ? `${person.role}, ${person.where}` : person.role)

  return (
    <div className="shrink-0">
      <div
        role="status"
        className="flex flex-wrap items-center gap-x-3 gap-y-2 bg-primary-900 px-4 py-2 text-sm text-white sm:px-6"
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
              <strong>Your demo restaurant.</strong>
              <span className="hidden sm:inline">
                {' '}
                Try anything: it’s only yours, and it clears {formatMinutes(mark.idleMinutes)} after you stop using it.
              </span>
            </p>
            {people != null && people.length > 1 && (
              <button
                type="button"
                aria-expanded={peopleOpen}
                aria-controls="demo-people"
                onClick={() => setPeopleOpen((open) => !open)}
                className={`order-last flex min-h-11 w-full items-center gap-1.5 rounded-md border px-3 py-1 focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none sm:order-none sm:min-h-0 sm:w-auto ${
                  peopleOpen ? 'border-white bg-white text-primary-900' : 'border-white/40 hover:bg-white/10'
                }`}
              >
                Try it as: <strong>{current ? label(current) : '…'}</strong>
                {peopleOpen ? <ChevronUp className="h-4 w-4" aria-hidden="true" /> : <ChevronDown className="h-4 w-4" aria-hidden="true" />}
              </button>
            )}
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
      {peopleOpen && people != null && !confirming && (
        // The bar sits above the page's own scrolling, so on a short screen the people scroll here.
        <div
          id="demo-people"
          className="max-h-[65dvh] overflow-y-auto border-b border-neutral-200 bg-white px-4 py-4 sm:px-6"
          onKeyDown={(event) => {
            if (event.key === 'Escape' && switching == null) setPeopleOpen(false)
          }}
        >
          <h2 className="text-base font-semibold text-neutral-900">Try the app as someone else in the restaurant</h2>
          <p className="mt-0.5 text-sm text-neutral-600">
            Each sees only what their role allows. Only in the demo: in your own company, nobody can sign in as someone else.
          </p>
          {unsent && (
            <div role="alert" className="mt-3 flex flex-wrap items-center gap-3 rounded-md border border-warning-200 bg-warning-50 px-3 py-2 text-sm text-warning-800">
              <p className="flex-1">
                {unsent.count === 1 ? '1 change' : `${unsent.count} changes`} made as {current ? label(current) : 'this person'}{' '}
                {unsent.count === 1 ? 'hasn’t' : 'haven’t'} been sent yet. They stay with {current ? `the ${label(current)}` : 'them'} and
                go when you switch back.
              </p>
              <button
                type="button"
                onClick={() => void tryAs(unsent.person, { anyway: true })}
                className="rounded-md bg-action px-3 py-1 font-medium text-white hover:bg-action-hover"
              >
                Switch anyway
              </button>
              <button type="button" onClick={() => setUnsent(null)} className="rounded-md border border-neutral-300 px-3 py-1 font-medium text-neutral-800 hover:bg-neutral-50">
                Wait
              </button>
            </div>
          )}
          {problem && (
            <p role="alert" className="mt-3 text-sm text-danger-700">
              {problem}
            </p>
          )}
          <ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
            {people.map((person) => (
              <li key={person.userId}>
                {person.current ? (
                  <div className="flex h-full flex-col gap-1.5 rounded-lg border-2 border-primary-600 p-3 text-sm">
                    <PersonText person={person} />
                    <span className="mt-auto text-xs font-semibold text-primary-600">You’re trying it as this</span>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={switching != null}
                    onClick={() => void tryAs(person)}
                    className="flex h-full w-full flex-col gap-1.5 rounded-lg border border-neutral-200 p-3 text-left text-sm hover:border-primary-500 hover:bg-primary-50 focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:outline-none disabled:opacity-60"
                  >
                    <PersonText person={person} />
                    <span className="mt-auto font-medium text-primary-900 underline">
                      {switching === person.userId ? 'Switching…' : `Try it as ${label(person)}`}
                    </span>
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

/** Role first, then where and what they can do; the name last and small (owner, 2026-12-04). */
function PersonText({ person }: { person: DemoPerson }) {
  return (
    <>
      <span className="flex flex-col">
        <span className="text-base font-semibold text-neutral-900">{person.role}</span>
        {person.where && <span className="text-xs text-neutral-600">{person.where}</span>}
      </span>
      <span className="text-neutral-700">{person.can}</span>
      <span className="text-xs text-neutral-500">{person.name}</span>
    </>
  )
}

/**
 * Sends what's waiting on this device before a switch. Returns how many changes are still waiting (offline, or
 * refused and waiting on the person who made them).
 */
async function sendWaitingChanges(): Promise<number> {
  if (getOutboxState().ops.length === 0) return 0
  await processOutbox({ force: true })
  const until = Date.now() + 10_000
  while (Date.now() < until && getOutboxState().ops.length > 0 && getOutboxState().sending) {
    await new Promise((resolve) => window.setTimeout(resolve, 300))
  }
  return getOutboxState().ops.length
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
