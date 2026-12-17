import { ChevronLeft, ChevronRight } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { SETTING_LINES, type SettingLineId } from '@/features/settings/settingsLines'

/**
 * The pieces every line in Settings is made of (SETTINGS_WAYFINDING_PLAN.md §4). A line has a plain name, one sentence
 * saying what it does for the business, what's true now, and one way in: a switch, or a link named after where it goes.
 */

/** A group of lines: Stock, Selling, Buying, People. */
export function SettingsGroup({ title, children }: { title: string; children: ReactNode }) {
  const id = `group-${title.toLowerCase().replace(/\s+/g, '-')}`
  return (
    <section aria-labelledby={id} className="flex flex-col gap-2">
      <h3 id={id} className="text-xs font-semibold tracking-wide text-neutral-500 uppercase">
        {title}
      </h3>
      <ul className="divide-y divide-neutral-100 rounded-lg border border-neutral-200 bg-white">{children}</ul>
    </section>
  )
}

/**
 * One line. `aside` is its control: a switch, an On/Off pill for someone who can't change it, or Included. `muted`
 * greys out a line that waits on another (it never disappears: perceived stability, §4.5).
 *
 * Opened by a link to it ("/app/settings#only-priced", from a page or Search), the line is lit for a few seconds, so
 * it's plain which one the link meant (owner, 2026-12-17) - scrolling alone can't say, least of all near the end.
 */
export function SettingLine({
  id,
  help,
  aside,
  muted = false,
  children,
}: {
  /** The line in settingsLines.ts: its name and description come from there, which is also what Search reads. */
  id: SettingLineId
  /** Only where the description says what's true now (Different prices at each branch); else the list's. */
  help?: ReactNode
  aside?: ReactNode
  muted?: boolean
  children?: ReactNode
}) {
  const { name, help: listed } = SETTING_LINES[id]
  const linkedTo = useLocation().hash === `#${id}`
  return (
    <li
      id={id}
      className={`flex scroll-mt-20 items-start justify-between gap-4 px-4 py-3.5 ${linkedTo ? 'animate-linked-to' : ''}`}
      data-setting={id}
    >
      <div className={`min-w-0 flex-1 ${muted ? 'opacity-60' : ''}`}>
        <p id={`${id}-label`} className="text-sm font-semibold text-neutral-900">
          {name}
        </p>
        <p id={`${id}-help`} className="mt-0.5 max-w-prose text-sm text-neutral-500">
          {help ?? listed}
        </p>
        {children}
      </div>
      {aside}
    </li>
  )
}

/** The app's switch, named by its line. */
export function SettingSwitch({
  id,
  on,
  disabled,
  onChange,
}: {
  id: string
  on: boolean
  disabled?: boolean
  onChange: (next: boolean) => void
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-labelledby={`${id}-label`}
      aria-describedby={`${id}-help`}
      disabled={disabled}
      onClick={() => onChange(!on)}
      className={`relative mt-0.5 inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2 focus-visible:outline-none ${
        on ? 'bg-accent-600' : 'bg-neutral-300'
      } ${disabled ? 'cursor-not-allowed opacity-50' : ''}`}
    >
      <span
        aria-hidden="true"
        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${on ? 'translate-x-6' : 'translate-x-1'}`}
      />
    </button>
  )
}

/** On or Off, for someone who can see a setting but not change it. */
export function StatePill({ on }: { on: boolean }) {
  return (
    <span
      className={`mt-0.5 shrink-0 rounded px-2 py-0.5 text-xs font-semibold ${on ? 'bg-accent-50 text-accent-800' : 'bg-neutral-100 text-neutral-600'}`}
    >
      {on ? 'On' : 'Off'}
    </span>
  )
}

/** Always there, nothing to switch: the list still shows it, so people see everything the app does. */
export function IncludedPill() {
  return <span className="mt-0.5 shrink-0 rounded bg-accent-50 px-2 py-0.5 text-xs font-semibold whitespace-nowrap text-accent-800">Included</span>
}

/** How far a switch reaches: "Every branch" or "Only Yaba". Shown only to a company with two branches (rule 1). */
export function ReachTag({ children, every = true }: { children: ReactNode; every?: boolean }) {
  return (
    <span
      className={`inline-block rounded px-1.5 py-px text-xs font-semibold ${every ? 'bg-primary-50 text-primary-800' : 'bg-warning-50 text-warning-800'}`}
    >
      {children}
    </span>
  )
}

/**
 * A state that is also the way in: "Head Office: 12 tables ›", or just "8 categories ›" where the line opens one page
 * (its name isn't said twice). Without `to` (someone who can't open it) it's the state alone.
 */
export function StateLink({ label, state, to }: { label?: string; state: ReactNode; to?: string }) {
  const text = (
    <span className="min-w-0">
      {label && <b className="font-semibold text-neutral-800">{label}: </b>}
      {state}
    </span>
  )
  if (!to) return <p className="flex py-1 text-sm text-neutral-600">{text}</p>
  return (
    <Link
      to={to}
      className="-mx-2 flex min-h-9 items-center justify-between gap-3 rounded-md px-2 py-1 text-sm text-neutral-700 hover:bg-neutral-50 focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:outline-none"
    >
      {text}
      <ChevronRight className="h-4 w-4 shrink-0 text-neutral-400" aria-hidden="true" />
    </Link>
  )
}

export interface TrailStep {
  label: string
  to: string
}

/**
 * Where you are (§4.3): "Settings › Branches › Head Office", the page's own name last and not a link - it is the
 * page's heading, so it isn't said twice. On a phone, only the level above and this one ("‹ Branches › Head Office"),
 * on one line; the arrow goes up one.
 */
export function PageTrail({ parents, title, badges }: { parents: TrailStep[]; title: string; badges?: ReactNode }) {
  const up = parents[parents.length - 1]
  return (
    <nav aria-label="Where you are" className="flex min-w-0 flex-wrap items-center gap-x-1 gap-y-1">
      {up && (
        <Link
          to={up.to}
          aria-label={`Back to ${up.label}`}
          className="-ml-1.5 flex h-11 w-9 items-center justify-center rounded-md text-neutral-600 hover:bg-neutral-100 sm:hidden"
        >
          <ChevronLeft className="h-5 w-5" aria-hidden="true" />
        </Link>
      )}
      {parents.map((step, index) => (
        <span key={step.to} className={`items-center gap-1 ${index === parents.length - 1 ? 'flex' : 'hidden sm:flex'}`}>
          <Link
            to={step.to}
            className="flex min-h-11 items-center rounded text-sm text-neutral-500 hover:text-primary-700 hover:underline focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:outline-none sm:min-h-0"
          >
            {step.label}
          </Link>
          <ChevronRight className="h-4 w-4 shrink-0 text-neutral-400" aria-hidden="true" />
        </span>
      ))}
      <h1 aria-current="page" className="flex min-w-0 flex-wrap items-center gap-2 text-xl font-semibold text-neutral-900 lg:text-2xl">
        <span className="truncate">{title}</span>
        {badges}
      </h1>
    </nav>
  )
}
