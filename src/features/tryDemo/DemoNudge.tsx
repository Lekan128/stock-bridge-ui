import { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import { api } from '@/api/client'
import { track } from '@/marketing/analytics'
import { FIRST_MONTH_FREE } from '@/marketing/offer'

/** The card comes after this many saved changes... */
const REAL_THINGS = 2
/** ...or after this long in the demo, whichever comes first. */
const USE_MS = 5 * 60_000

/** Where the card stands for one demo, kept on this browser so a reload ("Try it as") doesn't show it again. */
interface NudgeState {
  firstAt: number
  done: number
  shown?: boolean
  closed?: boolean
}

const EVENT = 'pp:demo-nudge'
const key = (clientId: string) => `pp.demoNudge.${clientId}`

function read(clientId: string): NudgeState {
  try {
    const raw = localStorage.getItem(key(clientId))
    if (raw) return JSON.parse(raw) as NudgeState
  } catch {
    // No storage: counted for this page only.
  }
  return { firstAt: Date.now(), done: 0 }
}

function write(clientId: string, state: NudgeState) {
  try {
    localStorage.setItem(key(clientId), JSON.stringify(state))
  } catch {
    // As above.
  }
  window.dispatchEvent(new Event(EVENT))
}

/**
 * Saves that count as "a real thing": a change the visitor made. Not the app signing in, keeping the demo alive, or
 * marking a notification read or a ticket seen as pages open.
 */
const WRITES = new Set(['post', 'put', 'patch', 'delete'])
const NOT_COUNTED = [/^\/api\/(demo|auth|public)\//, /^\/api\/notifications\//, /\/(read|seen)$/]

let countingFor: string | null = null

/** Counts the visitor's saved changes in this demo, once per page, whichever bar (app or quick mode) asks first. */
function countSavedChanges(clientId: string) {
  if (countingFor === clientId) return
  countingFor = clientId
  api.interceptors.response.use((response) => {
    const method = response.config.method?.toLowerCase() ?? 'get'
    const url = response.config.url ?? ''
    if (WRITES.has(method) && !NOT_COUNTED.some((pattern) => pattern.test(url))) {
      const state = read(clientId)
      if (!state.shown) write(clientId, { ...state, done: state.done + 1 })
    }
    return response
  })
}

/**
 * The once-per-demo card (TRY_THE_DEMO_PLAN.md, version 3; owner, 2026-12-04): after the visitor has done 2 real things
 * or used the demo for 5 minutes, a card in the corner asks them to start their own. It covers nothing they're working
 * on, never comes back once closed, and isn't drawn in quick mode (`visible`), though changes made there still count.
 * Signup opens in a new tab so the demo stays open while they fill it in.
 */
export function DemoNudge({ clientId, visible }: { clientId: string; visible: boolean }) {
  const [state, setState] = useState<NudgeState>(() => read(clientId))
  const [entered, setEntered] = useState(false)

  useEffect(() => {
    countSavedChanges(clientId)
    const first = read(clientId)
    write(clientId, first)
    const refresh = () => setState(read(clientId))
    window.addEventListener(EVENT, refresh)
    // The 5 minutes: checked now and then, not to the second.
    const timer = window.setInterval(refresh, 15_000)
    return () => {
      window.removeEventListener(EVENT, refresh)
      window.clearInterval(timer)
    }
  }, [clientId])

  const due = !state.closed && (state.shown || state.done >= REAL_THINGS || Date.now() - state.firstAt >= USE_MS)

  useEffect(() => {
    if (!due || !visible || state.shown) return
    write(clientId, { ...read(clientId), shown: true })
    track('demo_nudge_shown', { after: state.done >= REAL_THINGS ? 'changes' : 'time' })
  }, [due, visible, state.shown, state.done, clientId])

  // Slides in on the next frame, so the move is drawn.
  useEffect(() => {
    if (!due || !visible) return
    const frame = requestAnimationFrame(() => setEntered(true))
    return () => cancelAnimationFrame(frame)
  }, [due, visible])

  if (!due || !visible) return null

  function close(how: 'closed' | 'tapped') {
    write(clientId, { ...read(clientId), shown: true, closed: true })
    track(how === 'closed' ? 'demo_nudge_closed' : 'demo_nudge_tapped')
  }

  return (
    <aside
      aria-labelledby="demo-nudge-title"
      className={`fixed inset-x-0 bottom-0 z-40 flex flex-col gap-2.5 border-t border-neutral-200 bg-white px-4 pt-3.5 pb-[calc(1rem+env(safe-area-inset-bottom))] shadow-[0_-8px_24px_rgba(8,32,91,0.12)] transition duration-300 ease-out motion-reduce:transition-none sm:inset-x-auto sm:right-6 sm:bottom-6 sm:w-[22.5rem] sm:gap-3 sm:rounded-xl sm:border sm:p-5 sm:shadow-[0_12px_32px_rgba(8,32,91,0.16)] ${
        entered ? 'translate-y-0 opacity-100' : 'translate-y-4 opacity-0'
      }`}
    >
      <div className="flex items-start gap-2">
        <h2 id="demo-nudge-title" className="flex-1 text-base leading-snug font-semibold text-neutral-900 sm:text-lg">
          Like it? Try it with your own products
        </h2>
        <button
          type="button"
          aria-label="Close"
          onClick={() => close('closed')}
          className="-mt-2.5 -mr-2.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-neutral-600 hover:bg-neutral-100 focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:outline-none"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>
      <p className="hidden text-sm text-neutral-700 sm:block">
        Your own company, your staff on their own phones. Add your own products, or send us your list and we’ll put them
        in for you.
      </p>
      <p className="text-sm text-neutral-600">{FIRST_MONTH_FREE}</p>
      <div className="flex flex-wrap items-center gap-4">
        <a
          href="/signup?from=demo"
          target="_blank"
          rel="noopener"
          onClick={() => close('tapped')}
          className="inline-flex min-h-11 flex-1 items-center justify-center rounded-lg bg-action px-4 font-semibold text-white hover:bg-action-hover focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2 focus-visible:outline-none sm:flex-none"
        >
          Start my own free
        </a>
        <a href="/pricing" target="_blank" rel="noopener" className="text-sm font-medium text-primary-700 hover:underline">
          See prices
        </a>
      </div>
    </aside>
  )
}
