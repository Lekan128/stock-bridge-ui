import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { DEMO_FLOAT, useBottomBarClearance } from '@/features/tryDemo/useBottomBarClearance'
import { useLocation, useNavigate } from 'react-router-dom'
import { CheckCircle2, ChevronDown, ChevronUp, X } from 'lucide-react'
import { api } from '@/api/client'
import { track } from '@/marketing/analytics'
import { FIRST_MONTH_FREE } from '@/marketing/offer'
import { kindWord, type DemoKind, type DemoPerson } from '@/features/tryDemo/tryDemoApi'
import { TOUR_EVENT as EVENT } from '@/features/tryDemo/tour/openDemoTour'
import { TASKS, tourApi, type Step, type StepContext, type Tour, type TourTask } from '@/features/tryDemo/tour/tasks'

/**
 * "Things to try" (TRY_THE_DEMO_PLAN.md, version 5; owner, 2026-12-06: "The tour is an exception for the no popups.
 * Let's go with the best practices."). A short list per person, folded in the corner; "Show me" opens the right screen
 * and a ring and a small note sit beside the real button. Nothing is dimmed or blocked, and nothing is done for the
 * visitor: a step moves on when its screen changes, and a task ticks when the server sees it done.
 */

/** Where this person's guide stands, on this device: kept per demo person, as "Try it as" reloads the page. */
interface TourState {
  open: boolean
  active?: string
  /** Look-only tasks seen on this device. */
  seen: string[]
  /** Done when last looked, so a task that has just been done is said once. */
  doneBefore: string[]
  /** The task whose "done" line to show at the top of the list. */
  told?: string
}

const EMPTY: TourState = { open: false, seen: [], doneBefore: [] }
const SAVED = 'pp:demo-saved'
const key = (clientId: string, userId: string) => `pp.demoTour.${clientId}.${userId}`

/**
 * The first time each demo person is opened, the list starts open (owner, 2026-12-06): a visitor who has just arrived
 * sees where to start. Folded or started, it stays as they left it.
 */
const FIRST: TourState = { ...EMPTY, open: true }

function read(storeKey: string): TourState {
  try {
    const raw = localStorage.getItem(storeKey)
    if (raw) return { ...EMPTY, ...(JSON.parse(raw) as Partial<TourState>) }
  } catch {
    // No storage: kept for this page only.
  }
  return FIRST
}

function write(storeKey: string, state: TourState) {
  try {
    localStorage.setItem(storeKey, JSON.stringify(state))
  } catch {
    // As above.
  }
  window.dispatchEvent(new Event(EVENT))
}

const WRITES = new Set(['post', 'put', 'patch', 'delete'])
let listening = false

/** Every save asks the server again what's done, a moment later (some saves are followed by a second call). */
function listenForSaves() {
  if (listening) return
  listening = true
  api.interceptors.response.use((response) => {
    const method = response.config.method?.toLowerCase() ?? 'get'
    const url = response.config.url ?? ''
    if (WRITES.has(method) && !/^\/api\/demo\//.test(url)) window.setTimeout(() => window.dispatchEvent(new Event(SAVED)), 400)
    return response
  })
}

function selectorOf(target: string, context: StepContext) {
  const resolved = target.replace('{ref}', context.ref ?? '')
  return resolved.startsWith('[') ? resolved : `[data-tour="${resolved}"]`
}

/** On screen and usable: drawn, not hidden from assistive tech, and not a disabled button. */
function usable(element: Element): boolean {
  if (element.closest('[aria-hidden="true"]')) return false
  if (element instanceof HTMLButtonElement && element.disabled) return false
  if (element.getAttribute('aria-disabled') === 'true') return false
  const rect = element.getBoundingClientRect()
  // Drawn, and not slid off the side (a phone's closed menu sits just off the screen).
  return rect.width > 0 && rect.height > 0 && rect.right > 0 && rect.left < window.innerWidth
}

/** The step to show: the last one whose element is on screen and usable. */
function currentStep(steps: Step[], context: StepContext): { index: number; element: Element } | null {
  for (let index = steps.length - 1; index >= 0; index--) {
    const step = steps[index]
    if (step.need && !step.need(context)) continue
    if (step.target.includes('{ref}') && !context.ref) continue
    const element = Array.from(document.querySelectorAll(selectorOf(step.target, context))).find(usable)
    if (element) return { index, element }
  }
  return null
}

/**
 * Going back a step waits this long - the next screen may still be loading, or the task just done not yet ticked - so
 * the note doesn't flick to the menu and back.
 */
const BACK_AFTER_MS = 1500
/** Nothing of the task on screen for this long after "Show me" (a screen without the menu): go to its home. */
const HOME_AFTER_MS = 1500

interface Props {
  clientId: string
  userId: string
  kind?: DemoKind
  inQuickMode: boolean
  /**
   * Told the folded line's height while it's drawn in the corner (0 when not: folded away, a step showing, a phone),
   * so the version 3 card sits above it and the guide keeps its place (owner, 2026-12-06).
   */
  onCorner: (height: number) => void
  people: DemoPerson[] | null
  onTryAs: (person: DemoPerson) => void
  /** Told whether the guide is in use (open, or a step showing), so the version 3 card keeps out of its way. */
  onBusy: (busy: boolean) => void
  /** Told when every task is done, so the card isn't shown on top: the list ends with its offer. */
  onAllDone: () => void
  /** Told the progress, for the bar's button. */
  onProgress: (done: number, total: number) => void
}

export function DemoTour({ clientId, userId, kind, inQuickMode, onCorner, people, onTryAs, onBusy, onAllDone, onProgress }: Props) {
  const storeKey = key(clientId, userId)
  const [state, setState] = useState<TourState>(() => read(storeKey))
  const [tour, setTour] = useState<Tour | null>(null)
  // Which step, and its button. Where the button is on screen, the note follows by itself (StepNote).
  const [step, setStep] = useState<{ index: number; element: Element } | null>(null)
  const { pathname, search } = useLocation()
  const navigate = useNavigate()
  const lastStepIndex = useRef<number | null>(null)
  const startedAt = useRef(0)

  const update = useCallback(
    (change: (current: TourState) => TourState) => {
      write(storeKey, change(read(storeKey)))
    },
    [storeKey],
  )

  // This page's copy follows the stored one (other tabs, the bar's button).
  useEffect(() => {
    listenForSaves()
    const refresh = (event: Event) => {
      if (event instanceof CustomEvent && event.detail === 'open') {
        update((current) => ({ ...current, open: true }))
        track('demo_tour_opened', { from: 'bar' })
        return
      }
      setState(read(storeKey))
    }
    window.addEventListener(EVENT, refresh)
    return () => window.removeEventListener(EVENT, refresh)
  }, [storeKey, update])

  // What's done, from the server: now, on each screen, after each save, and every few seconds while a task is on.
  const load = useCallback(() => {
    tourApi
      .get()
      .then(setTour)
      .catch(() => {
        // Not now: the next screen or save asks again.
      })
  }, [])
  useEffect(load, [load, pathname, search])
  useEffect(() => {
    window.addEventListener(SAVED, load)
    return () => window.removeEventListener(SAVED, load)
  }, [load])
  useEffect(() => {
    if (!state.active) return
    const timer = window.setInterval(load, 5000)
    return () => window.clearInterval(timer)
  }, [state.active, load])

  const tasks: (TourTask & { words: (typeof TASKS)[string] })[] = (tour?.tasks ?? [])
    .filter((task) => TASKS[task.id] != null)
    .map((task) => ({ ...task, done: task.done || state.seen.includes(task.id), words: TASKS[task.id] }))

  // A look-only task is seen when its page opens.
  useEffect(() => {
    for (const task of tasks) {
      if (task.words.seenAt && pathname === task.words.seenAt && !state.seen.includes(task.id)) {
        update((current) => ({ ...current, seen: [...current.seen, task.id] }))
      }
    }
  })

  // Just done: said once at the top of the list, which opens to say it if that task was the one being shown.
  useEffect(() => {
    if (tour == null) return
    const doneNow = tasks.filter((task) => task.done).map((task) => task.id)
    const fresh = doneNow.filter((id) => !state.doneBefore.includes(id))
    if (fresh.length === 0) return
    const wasActive = state.active != null && fresh.includes(state.active)
    for (const id of fresh) track('demo_tour_task_done', { task: id, guided: id === state.active })
    update((current) => ({
      ...current,
      doneBefore: [...new Set([...current.doneBefore, ...fresh])],
      active: wasActive ? undefined : current.active,
      open: wasActive ? true : current.open,
      told: wasActive ? state.active : current.told,
    }))
  })

  const total = tasks.length + 1
  const doneCount = tasks.filter((task) => task.done).length + 1
  const allDone = tour != null && tasks.length > 0 && doneCount === total
  const active = tasks.find((task) => task.id === state.active && !task.done)

  // Nobody to guide (someone the visitor added, or not loaded yet): the bar's button stays away.
  const listed = tasks.length > 0
  useEffect(() => onProgress(listed ? doneCount : 0, listed ? total : 0), [listed, doneCount, total, onProgress])
  useEffect(() => {
    if (allDone) onAllDone()
  }, [allDone, onAllDone])

  // The step: found again as the screen changes, followed as it scrolls.
  const activeId = active?.id
  const activeRef = active?.ref
  const activeFrom = active?.from
  useEffect(() => {
    if (!activeId) {
      setStep(null)
      lastStepIndex.current = null
      return
    }
    const words = TASKS[activeId]
    const context = { ref: activeRef, from: activeFrom }
    let frame = 0
    let last = 0
    let backSince = 0
    let wentHome = false
    const follow = (time: number) => {
      frame = requestAnimationFrame(follow)
      if (time - last < 120) return
      last = time
      const found = currentStep(words.steps, context)
      if (!found) {
        // A screen with none of the task's way in (quick mode's inner screens): its home, once.
        if (words.home && !wentHome && Date.now() - startedAt.current > HOME_AFTER_MS) {
          wentHome = true
          navigate(words.home)
        }
        setStep((current) => (current == null ? current : null))
        return
      }
      // Back to an earlier step only once it has held a moment: the next screen may still be loading.
      if (lastStepIndex.current != null && found.index < lastStepIndex.current) {
        if (backSince === 0) backSince = time
        if (time - backSince < BACK_AFTER_MS) return
      }
      backSince = 0
      const rect = found.element.getBoundingClientRect()
      if (lastStepIndex.current !== found.index) {
        lastStepIndex.current = found.index
        // Scrolled to, wherever it is: low on a long page, or far down the menu.
        if (rect.top < 60 || rect.bottom > window.innerHeight - 40) found.element.scrollIntoView({ block: 'center', behavior: 'smooth' })
      }
      setStep((current) =>
        current && current.index === found.index && current.element === found.element ? current : { index: found.index, element: found.element },
      )
    }
    frame = requestAnimationFrame(follow)
    return () => cancelAnimationFrame(frame)
  }, [activeId, activeRef, activeFrom, navigate])

  const busy = state.open || step != null
  useEffect(() => onBusy(busy), [busy, onBusy])
  // The folded line keeps above the page's own bottom bar, so it never covers the page's main button.
  const cornerShown = !state.open && step == null && !inQuickMode
  const clearance = useBottomBarClearance(cornerShown && tour != null && tasks.length > 0)

  // Its height, for the card above it: 0 when it isn't drawn (a phone hides it with CSS).
  const foldedRef = useRef<HTMLButtonElement>(null)
  useLayoutEffect(() => {
    const element = foldedRef.current
    if (!element) {
      onCorner(0)
      return
    }
    const tell = () => onCorner(element.offsetHeight)
    tell()
    const observer = new ResizeObserver(tell)
    observer.observe(element)
    window.addEventListener('resize', tell)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', tell)
      onCorner(0)
    }
  }, [cornerShown, tour, tasks.length, onCorner])


  if (tour == null || tasks.length === 0) return null

  function showMe(task: (typeof tasks)[number]) {
    track('demo_tour_task_started', { task: task.id })
    // No jump to the screen: the note starts at the menu and shows the way (owner, 2026-12-06).
    startedAt.current = Date.now()
    lastStepIndex.current = null
    update((current) => ({ ...current, active: task.id, open: false, told: undefined }))
  }

  function stop() {
    if (active) track('demo_tour_task_stopped', { task: active.id, step: step?.index ?? null })
    update((current) => ({ ...current, active: undefined }))
  }

  const word = kindWord(kind)
  const told = state.told ? tasks.find((task) => task.id === state.told) : undefined
  const others = (people ?? []).filter((person) => !person.current)
  const heading = `Things to try as the ${roleOf(people) ?? 'Owner'}`

  const list = state.open && (
    <aside
      {...{ [DEMO_FLOAT]: '' }}
      aria-label={heading}
      className="fixed inset-x-0 bottom-0 z-40 flex max-h-[75dvh] flex-col gap-3 overflow-y-auto border-t border-neutral-200 bg-white px-4 pt-3.5 pb-[calc(1rem+env(safe-area-inset-bottom))] shadow-[0_-8px_24px_rgba(8,32,91,0.12)] sm:inset-x-auto sm:right-6 sm:bottom-6 sm:w-[22.5rem] sm:rounded-xl sm:border sm:p-5 sm:shadow-[0_12px_32px_rgba(8,32,91,0.16)]"
    >
      <div className="flex items-start gap-2">
        <div className="flex-1">
          <h2 className="text-base font-semibold text-neutral-900">{heading}</h2>
          <p className="text-sm text-neutral-600">
            {doneCount} of {total} done{allDone ? '' : ' · about 3 minutes'}
          </p>
        </div>
        <button
          type="button"
          aria-label="Fold away"
          onClick={() => update((current) => ({ ...current, open: false, told: undefined }))}
          className="-mt-2 -mr-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-neutral-600 hover:bg-neutral-100 focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:outline-none"
        >
          <ChevronDown className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>
      <Progress done={doneCount} total={total} />
      {told && (
        <p role="status" className="flex gap-2.5 rounded-lg bg-accent-50 p-3 text-sm text-neutral-800">
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-accent-700" aria-hidden="true" />
          <span>{told.words.done}</span>
        </p>
      )}
      {allDone ? (
        <div className="flex flex-col gap-3">
          <p className="text-lg font-semibold text-neutral-900">That’s the {word} running. Like it?</p>
          <p className="text-sm text-neutral-700">Try it with your own products. {FIRST_MONTH_FREE}</p>
          <div className="flex flex-wrap items-center gap-4">
            <a
              href="/signup?from=demo"
              target="_blank"
              rel="noopener"
              onClick={() => track('demo_signup_clicked', { from: 'tour' })}
              className="inline-flex min-h-11 items-center justify-center rounded-lg bg-action px-4 font-semibold text-white hover:bg-action-hover focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2 focus-visible:outline-none"
            >
              Start my own free
            </a>
            <a href="/pricing" target="_blank" rel="noopener" className="text-sm font-medium text-primary-700 hover:underline">
              See prices
            </a>
          </div>
        </div>
      ) : (
        <ul className="flex flex-col gap-2">
          <li className="flex items-center gap-2.5 px-1 py-1 text-sm text-neutral-600">
            <CheckCircle2 className="h-5 w-5 shrink-0 text-accent-700" aria-hidden="true" />
            <span className="line-through">Open your demo {word}</span>
          </li>
          {tasks.map((task) => {
            const next = !task.done && tasks.find((other) => !other.done)?.id === task.id
            return task.done ? (
              <li key={task.id} className="flex items-center gap-2.5 px-1 py-1 text-sm text-neutral-600">
                <CheckCircle2 className="h-5 w-5 shrink-0 text-accent-700" aria-hidden="true" />
                <span className="line-through">{task.words.title}</span>
              </li>
            ) : (
              <li
                key={task.id}
                className={`flex flex-col gap-2 rounded-lg border p-3 ${next ? 'border-primary-500' : 'border-neutral-200'}`}
              >
                <span className="text-[0.9375rem] font-semibold text-neutral-900">{task.words.title}</span>
                {next && <span className="text-sm text-neutral-700">{task.words.why}</span>}
                <button
                  type="button"
                  onClick={() => showMe(task)}
                  // Never navy: the page under the list has its own one main action (DESIGN.md, "Action").
                  className={`self-start rounded-md font-semibold focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2 focus-visible:outline-none ${
                    next
                      ? 'min-h-10 border border-neutral-300 bg-white px-4 text-sm text-neutral-900 hover:bg-neutral-50'
                      : 'text-sm text-primary-700 hover:underline'
                  }`}
                >
                  Show me
                </button>
              </li>
            )
          })}
        </ul>
      )}
      {others.length > 0 && (
        <p className="border-t border-neutral-200 pt-3 text-sm text-neutral-600">
          {allDone ? 'Or keep looking: try it as ' : 'See it as someone else: '}
          {others.map((person, index) => (
            <span key={person.userId}>
              {index > 0 && (index === others.length - 1 ? ' or ' : ', ')}
              <button type="button" onClick={() => onTryAs(person)} className="font-medium text-primary-700 underline hover:text-primary-900">
                the {person.role}
                {roleCount(people, person.role) > 1 && person.where ? `, ${person.where}` : ''}
              </button>
            </span>
          ))}
          .
        </p>
      )}
    </aside>
  )

  // Folded: one line in the corner on a computer, outside quick mode (on a phone and in quick mode the bar's "Show me
  // around" is the way in, so nothing covers the till). Out of the way while a step is showing.
  const folded = cornerShown && (
    <button
      ref={foldedRef}
      type="button"
      {...{ [DEMO_FLOAT]: '' }}
      style={clearance > 0 ? { bottom: clearance + 12 } : undefined}
      onClick={() => {
        update((current) => ({ ...current, open: true }))
        track('demo_tour_opened', { from: 'corner' })
      }}
      className="fixed right-6 bottom-6 z-40 hidden min-h-13 items-center gap-3 rounded-xl border border-neutral-300 bg-white px-4 text-left shadow-[0_6px_20px_rgba(8,32,91,0.14)] hover:border-primary-500 focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:outline-none sm:flex"
    >
      <span className="flex flex-col">
        <span className="text-[0.9375rem] font-semibold text-neutral-900">{active ? active.words.title : 'Things to try'}</span>
        <span className="text-xs text-neutral-600">{active ? 'Tap to see the list' : `${doneCount} of ${total} done`}</span>
      </span>
      <span className="w-14">
        <Progress done={doneCount} total={total} />
      </span>
      <ChevronUp className="h-4 w-4 text-neutral-600" aria-hidden="true" />
    </button>
  )

  return (
    <>
      {list}
      {folded}
      {/* The open list comes first: the note steps aside (on a phone it would sit on the list) and is back when it folds. */}
      {active && step && !state.open && (
        <StepNote step={active.words.steps[step.index]} title={active.words.title} element={step.element} onStop={stop} />
      )}
    </>
  )
}

function roleOf(people: DemoPerson[] | null): string | undefined {
  const current = people?.find((person) => person.current)
  if (!current) return undefined
  return roleCount(people, current.role) > 1 && current.where ? `${current.role}, ${current.where}` : current.role
}

function roleCount(people: DemoPerson[] | null, role: string) {
  return people?.filter((person) => person.role === role).length ?? 0
}

function Progress({ done, total }: { done: number; total: number }) {
  return (
    <div className="flex h-1.5 overflow-hidden rounded-full bg-neutral-200" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done} aria-label={`${done} of ${total} done`}>
      <span className="bg-accent-600 transition-[width] duration-300 motion-reduce:transition-none" style={{ width: `${(done / total) * 100}%` }} />
    </div>
  )
}

const GAP = 12
const MARGIN = 12
const WIDTH = 280

type Side = 'below' | 'above' | 'right' | 'left'

/**
 * The part of `element` on screen: its box cut by every box around it that scrolls or clips (the app scrolls inside
 * <main>, under the top bar and the demo bar) and by the window. Null when none of it shows.
 */
function visiblePart(element: Element): DOMRect | null {
  const box = element.getBoundingClientRect()
  let top = Math.max(box.top, 0)
  let left = Math.max(box.left, 0)
  let bottom = Math.min(box.bottom, window.innerHeight)
  let right = Math.min(box.right, window.innerWidth)
  for (let parent = element.parentElement; parent && parent !== document.body; parent = parent.parentElement) {
    const style = window.getComputedStyle(parent)
    if (style.overflowX === 'visible' && style.overflowY === 'visible') continue
    const clip = parent.getBoundingClientRect()
    top = Math.max(top, clip.top)
    left = Math.max(left, clip.left)
    bottom = Math.min(bottom, clip.bottom)
    right = Math.min(right, clip.right)
  }
  return bottom - top > 4 && right - left > 4 ? new DOMRect(left, top, right - left, bottom - top) : null
}

/** A step that marks a whole area rather than a button: taller than a third of the screen and wider than a note. */
function isArea(rect: DOMRect) {
  return rect.height > window.innerHeight / 3 && rect.width > WIDTH + MARGIN * 2
}

const ARROW_BORDERS: Record<Side, string> = { below: 'border-t border-l', above: 'border-b border-r', right: 'border-b border-l', left: 'border-t border-r' }

/**
 * Where the note goes: beside the button, on the side that covers the least of what's around it - the panel or card the
 * button sits in, where the figures that go with it are (owner, 2026-12-06: the note hid the sale's total). Never on
 * the button itself, and kept on the screen.
 */
function placeNote(rect: DOMRect, element: Element, height: number) {
  const width = Math.min(WIDTH, window.innerWidth - MARGIN * 2)
  const around = surroundings(element, rect)
  const clampX = (x: number) => Math.min(Math.max(x, MARGIN), window.innerWidth - width - MARGIN)
  const clampY = (y: number) => Math.min(Math.max(y, MARGIN), window.innerHeight - height - MARGIN)
  const options: { side: Side; top: number; left: number; fits: boolean }[] = [
    { side: 'below', top: rect.bottom + GAP, left: clampX(rect.left + rect.width / 2 - width / 2), fits: rect.bottom + GAP + height + MARGIN <= window.innerHeight },
    { side: 'above', top: rect.top - GAP - height, left: clampX(rect.left + rect.width / 2 - width / 2), fits: rect.top - GAP - height >= MARGIN },
    { side: 'right', top: clampY(rect.top + rect.height / 2 - height / 2), left: rect.right + GAP, fits: rect.right + GAP + width + MARGIN <= window.innerWidth },
    { side: 'left', top: clampY(rect.top + rect.height / 2 - height / 2), left: rect.left - GAP - width, fits: rect.left - GAP - width >= MARGIN },
  ]
  const scored = options
    .filter((option) => option.fits)
    .map((option) => ({ ...option, covers: overlap({ top: option.top, left: option.left, width, height }, around) }))
  // Least covered; on a tie, the order above (under the button reads most naturally).
  const best = scored.sort((a, b) => a.covers - b.covers)[0] ?? { ...options[0], top: clampY(options[0].top), covers: 0 }
  return { ...best, width }
}

/** The panel or card the button sits in: its nearest box clearly bigger than it but well short of the whole screen. */
function surroundings(element: Element, rect: DOMRect): { top: number; left: number; width: number; height: number } {
  const screen = window.innerWidth * window.innerHeight
  const own = rect.width * rect.height
  for (let parent = element.parentElement; parent && parent !== document.body; parent = parent.parentElement) {
    const box = parent.getBoundingClientRect()
    const area = box.width * box.height
    if (area > screen * 0.5) break
    if (area >= own * 3) return { top: box.top, left: box.left, width: box.width, height: box.height }
  }
  return { top: rect.top - 80, left: rect.left - 80, width: rect.width + 160, height: rect.height + 160 }
}

function overlap(a: { top: number; left: number; width: number; height: number }, b: { top: number; left: number; width: number; height: number }) {
  const x = Math.max(0, Math.min(a.left + a.width, b.left + b.width) - Math.max(a.left, b.left))
  const y = Math.max(0, Math.min(a.top + a.height, b.top + b.height) - Math.max(a.top, b.top))
  return x * y
}

/**
 * The ring round the real button and the note beside it. Neither blocks a tap: the ring lets taps through, and the note
 * covers only itself. White, with the one shadow for things that float (DESIGN.md, "Elevation"): navy is the screen's
 * one main action, and the note must never compete with the button it points at. The ring is the bright blue that
 * marks "where you are" (DESIGN.md, "Who gets which blue").
 */
function StepNote({ step, title, element, onStop }: { step: Step; title: string; element: Element; onStop: () => void }) {
  const ringRef = useRef<HTMLDivElement>(null)
  const noteRef = useRef<HTMLDivElement>(null)
  const arrowRef = useRef<HTMLSpanElement>(null)

  // Stuck to the button while the page scrolls or moves: measured every frame and on every scroll, and moved straight on
  // the page, not through a re-render (owner, 2026-12-06: it lagged behind when scrolling). Placed again only when the
  // button has moved.
  useLayoutEffect(() => {
    let last = ''
    let frame = 0
    const place = () => {
      const ring = ringRef.current
      const note = noteRef.current
      const arrow = arrowRef.current
      if (!ring || !note || !arrow) return
      // Only the part you can see: clipped by the boxes it scrolls in, so the ring never runs over the top bar.
      const rect = visiblePart(element)
      const at = rect ? `${rect.top},${rect.left},${rect.width},${rect.height},${window.innerWidth},${window.innerHeight},${note.offsetHeight}` : 'gone'
      if (at === last) return
      last = at
      if (!rect) {
        // Scrolled right out of sight: nothing to point at until it's back.
        ring.style.visibility = 'hidden'
        note.style.visibility = 'hidden'
        return
      }
      Object.assign(ring.style, {
        top: `${rect.top - 4}px`,
        left: `${rect.left - 4}px`,
        width: `${rect.width + 8}px`,
        height: `${rect.height + 8}px`,
        visibility: 'visible',
      })
      if (isArea(rect)) {
        // A whole area (the products to tap). Beside it, level with its top, where reading starts: on the till that's the
        // sale panel, empty at this step. Where nothing fits beside it (a phone), inside it at the bottom.
        const width = Math.min(WIDTH, window.innerWidth - MARGIN * 2)
        const top = Math.max(rect.top + 16, MARGIN)
        const right = rect.right + GAP + width + MARGIN <= window.innerWidth
        const left = !right && rect.left - GAP - width >= MARGIN
        if (right || left) {
          Object.assign(note.style, {
            top: `${top}px`,
            left: `${right ? rect.right + GAP : rect.left - GAP - width}px`,
            width: `${width}px`,
            visibility: 'visible',
          })
          arrow.style.cssText = `${right ? 'left' : 'right'}:-6px;top:22px`
          arrow.className = `absolute h-3 w-3 rotate-45 border-neutral-200 bg-white ${ARROW_BORDERS[right ? 'right' : 'left']}`
          return
        }
        const inner = Math.min(width, rect.width - MARGIN * 2)
        Object.assign(note.style, {
          top: `${rect.bottom - note.offsetHeight - 16}px`,
          left: `${rect.left + rect.width / 2 - inner / 2}px`,
          width: `${inner}px`,
          visibility: 'visible',
        })
        arrow.style.cssText = 'display:none'
        return
      }
      const { side, top, left, width } = placeNote(rect, element, note.offsetHeight)
      Object.assign(note.style, { top: `${top}px`, left: `${left}px`, width: `${width}px`, visibility: 'visible' })
      // The arrow points at the button's middle, along the side the note is on.
      const across = side === 'below' || side === 'above'
      const offset = across
        ? Math.min(Math.max(rect.left + rect.width / 2 - left, 16), width - 16) - 6
        : Math.min(Math.max(rect.top + rect.height / 2 - top, 16), note.offsetHeight - 16) - 6
      arrow.style.cssText = across
        ? `${side === 'below' ? 'top' : 'bottom'}:-6px;left:${offset}px`
        : `${side === 'right' ? 'left' : 'right'}:-6px;top:${offset}px`
      arrow.className = `absolute h-3 w-3 rotate-45 border-neutral-200 bg-white ${ARROW_BORDERS[side]}`
    }
    const loop = () => {
      place()
      frame = requestAnimationFrame(loop)
    }
    loop()
    window.addEventListener('scroll', place, { capture: true, passive: true })
    window.addEventListener('resize', place)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', place, { capture: true })
      window.removeEventListener('resize', place)
    }
  }, [element, step])

  return createPortal(
    <>
      <div
        aria-hidden="true"
        {...{ [DEMO_FLOAT]: '' }}
        ref={ringRef}
        className="pointer-events-none fixed z-[60] rounded-lg"
        style={{
          boxShadow: '0 0 0 2px var(--color-primary-500), 0 0 0 6px rgba(59,130,246,0.18)',
        }}
      />
      <div
        ref={noteRef}
        {...{ [DEMO_FLOAT]: '' }}
        role="dialog"
        aria-label={title}
        className="fixed z-[60] flex flex-col gap-1 rounded-lg border border-neutral-200 bg-white px-3.5 py-3 text-neutral-900 shadow-paper"
        // Hidden until placed (first frame), so it never shows in the corner.
        style={{ top: 0, left: 0, width: Math.min(WIDTH, window.innerWidth - MARGIN * 2), visibility: 'hidden' }}
      >
        <span ref={arrowRef} aria-hidden="true" className="absolute h-3 w-3 rotate-45 border-neutral-200 bg-white" />
        <div className="flex items-start gap-2">
          <p aria-live="polite" className="flex-1 text-[0.9375rem] leading-snug font-semibold">
            {step.say}
          </p>
          <button
            type="button"
            aria-label="Stop showing me"
            onClick={onStop}
            className="-my-1.5 -mr-2 flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-neutral-500 hover:bg-neutral-100 focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:outline-none"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        {step.more && <p className="text-sm leading-snug text-neutral-600">{step.more}</p>}
        <p className="text-xs text-neutral-500">{title}</p>
      </div>
    </>,
    document.body,
  )
}
