import { useQueryClient } from '@tanstack/react-query'
import { Check, Plus, Store, UtensilsCrossed, X } from 'lucide-react'
import { useEffect, useId, useState, type ReactNode } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { buttonClassName } from '@/components/Button'
import { Sheet } from '@/components/Sheet'
import { Switch } from '@/components/Switch'
import { setupApi, type BusinessKind, type SetupFeatures, type SetupState } from '@/features/setup/setupApi'
import { isAppError } from '@/types/api'

const STEP_NAMES = ['Your business', 'Your branches', "What you'll use"] as const
const HOME = '/app'

/**
 * Set-up after signup (SIGNUP_SETUP_PLAN.md step 3, mock-up BcZVd4mV1XPasg81kDz89V): a full page straight after Create
 * account, no popup. Three steps, each one skippable: 1 Your business, 2 Your branches, 3 What you'll use. "Finish
 * later" keeps the answers and leaves for the dashboard, where the checklist's "Finish setting up" brings them back to
 * the same step. Nothing in the company changes until the last step: "Start with these" (or skipping it) applies every
 * answer at once.
 */
export function SetupPage() {
  const [state, setState] = useState<SetupState | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    setupApi
      .get()
      .then((next) => {
        if (!cancelled) setState(next)
      })
      .catch((err) => {
        if (!cancelled) setLoadError(isAppError(err) ? err.message : "Couldn't open set-up. Check your connection.")
      })
    return () => {
      cancelled = true
    }
  }, [])

  if (loadError) {
    return (
      <Page>
        <p className="text-sm text-danger-700">{loadError}</p>
        <a href={HOME} className="text-sm font-medium text-primary-600 hover:underline">
          Go to your dashboard
        </a>
      </Page>
    )
  }
  if (!state) {
    return (
      <Page>
        <p className="text-sm text-neutral-500">Opening set-up…</p>
      </Page>
    )
  }
  // A company from before set-up, or one that has finished it: changes go through Settings.
  if (state.step == null || state.step > 3) return <Navigate to={HOME} replace />
  return <SetupSteps start={state} />
}

function SetupSteps({ start }: { start: SetupState }) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [step, setStep] = useState(start.step ?? 1)
  const [kind, setKind] = useState<BusinessKind | null>(start.kind ?? null)
  const [changing, setChanging] = useState(false)
  const [many, setMany] = useState(start.branches.length > 1)
  const [names, setNames] = useState<string[]>(
    start.branches.length > 1 ? start.branches : [start.branches[0] ?? 'Head Office', ''],
  )
  // Null until step 3 is touched: it then follows the kind picked in step 1.
  const [chosen, setChosen] = useState<SetupFeatures | null>(start.features ?? null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [namesError, setNamesError] = useState<string | null>(null)

  const features: SetupFeatures = chosen ?? start.suggested[kind ?? 'NONE']
  const branches = many ? names.map((name) => name.trim()).filter(Boolean) : []

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [step])

  async function run(action: () => Promise<void>) {
    setBusy(true)
    setError(null)
    try {
      await action()
    } catch (err) {
      setError(isAppError(err) ? err.message : "Couldn't save that. Check your connection and try again.")
    } finally {
      setBusy(false)
    }
  }

  /** Keeps the answers and moves to {@code next}. */
  function go(next: number, answers: { kind?: BusinessKind | null; branches?: string[] } = {}) {
    void run(async () => {
      await setupApi.save({
        step: next,
        kind: answers.kind !== undefined ? answers.kind : kind,
        branches: answers.branches ?? branches,
        features: chosen ?? undefined,
      })
      setStep(next)
    })
  }

  function finishLater() {
    void run(async () => {
      await setupApi.save({ step, kind, branches, features: chosen ?? undefined })
      navigate(HOME, { replace: true })
    })
  }

  function finish(withFeatures: SetupFeatures | null) {
    void run(async () => {
      await setupApi.finish({ kind, branches: many ? branches : null, features: withFeatures })
      // Branches, areas and selling all changed: every screen reads them again.
      await queryClient.invalidateQueries()
      navigate(HOME, { replace: true })
    })
  }

  /** Another kind: step 3 starts again from what that kind usually uses. */
  function pickKind(next: BusinessKind) {
    if (next !== kind) setChosen(null)
    setKind(next)
  }

  function nextFromBranches() {
    if (many && branches.length < 2) {
      setNamesError('Give each branch a name, or pick One.')
      return
    }
    setNamesError(null)
    go(3)
  }

  const header = (
    <div className="flex flex-col gap-2.5">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-neutral-600">
          <span className="font-semibold text-neutral-900">Step {step} of 3</span> · {STEP_NAMES[step - 1]}
        </p>
        <button
          type="button"
          onClick={finishLater}
          disabled={busy}
          className="py-2 text-sm font-medium text-primary-600 hover:underline disabled:opacity-60"
        >
          Finish later
        </button>
      </div>
      <div
        className="flex gap-1.5"
        role="progressbar"
        aria-valuemin={1}
        aria-valuemax={3}
        aria-valuenow={step}
        aria-label="Set-up progress"
      >
        {[1, 2, 3].map((n) => (
          <span key={n} className={`h-1 flex-1 rounded-full ${n <= step ? 'bg-blue-500' : 'bg-neutral-200'}`} />
        ))}
      </div>
    </div>
  )

  return (
    <Page>
      {header}

      {step === 1 && (
        <>
          <Heading title="What kind of business is it?" hint="We'll switch on what businesses like yours use. You can change anything." />
          <div className="flex flex-col gap-2.5">
            <KindCard
              picked={kind === 'RESTAURANT'}
              onPick={() => pickKind('RESTAURANT')}
              icon={<UtensilsCrossed className="h-7 w-7 text-primary-900" strokeWidth={1.8} aria-hidden="true" />}
              title="Restaurant, hotel or bar"
              detail="A kitchen, a bar and a store: menus, tables, recipes."
            />
            <KindCard
              picked={kind === 'SHOP'}
              onPick={() => pickKind('SHOP')}
              icon={<Store className="h-7 w-7 text-primary-900" strokeWidth={1.8} aria-hidden="true" />}
              title="Shop, supermarket or other business"
              detail="Pharmacies, wholesalers, distributors: anything that sells from stock."
            />
          </div>
          <Footer
            error={error}
            main={
              <button
                type="button"
                disabled={kind == null || busy}
                onClick={() => go(2)}
                className={buttonClassName('action', 'h-12 w-full text-base font-semibold')}
              >
                Next
              </button>
            }
            onSkip={() => {
              // No recommendations: step 3 starts from the plain list.
              if (kind != null) setChosen(null)
              setKind(null)
              go(2, { kind: null })
            }}
            busy={busy}
          />
        </>
      )}

      {step === 2 && (
        <>
          <Heading
            title="How many branches do you have?"
            hint="A branch is a place you keep stock or sell from, like a second shop or a warehouse."
          />
          <div className="flex gap-2" role="group" aria-label="How many branches">
            <Segment picked={!many} onPick={() => setMany(false)}>
              One
            </Segment>
            <Segment picked={many} onPick={() => setMany(true)}>
              More than one
            </Segment>
          </div>
          {many && (
            <BranchNames
              names={names}
              onChange={(next) => {
                setNames(next)
                setNamesError(null)
              }}
              error={namesError}
            />
          )}
          <Footer
            error={error}
            main={
              <button
                type="button"
                disabled={busy}
                onClick={nextFromBranches}
                className={buttonClassName('action', 'h-12 w-full text-base font-semibold')}
              >
                Next
              </button>
            }
            onBack={() => go(1)}
            onSkip={() => {
              // One branch, Head Office, as the company already is.
              setMany(false)
              go(3, { branches: [] })
            }}
            busy={busy}
          />
        </>
      )}

      {step === 3 && (
        <>
          {/* A short summary, not a list to read (owner, 2026-12-16; GADGET_SELLERS_PLAN.md §9.11): most people keep
              what's suggested, so the names of what's on, a glance at what else there is, and Start. */}
          <Heading
            title="You’re all set."
            hint={
              chosen != null
                ? 'Switched on:'
                : kind === 'RESTAURANT'
                  ? 'Switched on, from what restaurants, hotels and bars usually use:'
                  : kind === 'SHOP'
                    ? 'Switched on, from what shops and supermarkets usually use:'
                    : 'Switched on, the basics:'
            }
          />
          <OnSummary kind={kind} many={many && branches.length > 1} features={features} onMore={() => setChanging(true)} />
          <Footer
            error={error}
            main={
              <div className="flex flex-col items-center gap-1">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => finish(features)}
                  className={buttonClassName('action', 'h-12 w-full text-base font-semibold')}
                >
                  {busy ? 'Setting up…' : 'Start'}
                </button>
                <button
                  type="button"
                  onClick={() => setChanging(true)}
                  disabled={busy}
                  className="h-11 text-[15px] font-semibold text-primary-600 hover:underline disabled:opacity-60"
                >
                  Change what’s on
                </button>
              </div>
            }
            onBack={() => go(2)}
            onSkip={() => finish(null)}
            busy={busy}
          />
          {changing && (
            <Sheet
              open
              onClose={() => setChanging(false)}
              title="What’s on"
              subtitle="Change any now, or later in Settings."
              footer={
                <button
                  type="button"
                  onClick={() => setChanging(false)}
                  className={buttonClassName('action', 'h-12 w-full text-base font-semibold')}
                >
                  Done
                </button>
              }
            >
              <FeatureList kind={kind} many={many && branches.length > 1} features={features} onChange={setChosen} />
            </Sheet>
          )}
        </>
      )}
    </Page>
  )
}

// ------------------------------------------------------------------------------------------------ step 2

function BranchNames({
  names,
  onChange,
  error,
}: {
  names: string[]
  onChange: (names: string[]) => void
  error: string | null
}) {
  const baseId = useId()
  return (
    <div className="flex flex-col gap-3">
      {names.map((name, index) => {
        const id = `${baseId}-${index}`
        return (
          <div key={index} className="flex flex-col gap-1">
            <label htmlFor={id} className="text-sm font-medium text-neutral-900">
              Branch {index + 1}
            </label>
            <div className="flex items-center gap-2">
              <input
                id={id}
                value={name}
                maxLength={255}
                onChange={(e) => onChange(names.map((n, i) => (i === index ? e.target.value : n)))}
                placeholder={index === 0 ? 'Head Office' : index === 1 ? 'e.g. Yaba' : ''}
                className="h-11 w-full rounded-md border border-neutral-300 bg-white px-3 text-base text-neutral-900 focus:border-primary-500 focus:ring-1 focus:ring-primary-500 focus:outline-none"
              />
              {index > 1 && (
                <button
                  type="button"
                  onClick={() => onChange(names.filter((_, i) => i !== index))}
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-neutral-500 hover:bg-neutral-100"
                  aria-label={`Remove branch ${index + 1}`}
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        )
      })}
      {error && (
        <p className="text-sm text-danger-700" role="alert">
          {error}
        </p>
      )}
      {names.length < 20 && (
        <button
          type="button"
          onClick={() => onChange([...names, ''])}
          className="inline-flex items-center gap-1.5 self-start py-2 text-sm font-medium text-primary-600 hover:underline"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Add another branch
        </button>
      )}
      <p className="text-sm text-neutral-500">Just the names for now. Addresses and staff come later, from Branches.</p>
    </div>
  )
}

// ------------------------------------------------------------------------------------------------ step 3

interface Line {
  key: keyof SetupFeatures
  title: string
  detail: string
  /** Part of selling: off, and can't be switched on, while Record sales is off. */
  needsSales?: boolean
  /** A shorter name for the summary's tags. */
  tag?: string
}

function lines(kind: BusinessKind | null, many: boolean): Line[] {
  const list: Line[] = [
    {
      key: 'recordSales',
      title: 'Record sales',
      detail: 'Ring up sales on any phone. Stock goes down by itself.',
    },
    {
      key: 'areas',
      title: 'Areas',
      detail:
        kind === 'RESTAURANT'
          ? 'Store, Kitchen and Bar kept apart. Move stock between them.'
          : 'Store and Shop floor kept apart. Move stock between them.',
    },
    {
      key: 'madeHere',
      title: 'Sell things you make',
      detail: 'Items made from your stock, like a meal or a gift box.',
      needsSales: true,
    },
    // Side by side, not one under the other (owner, 2026-12-07): a table has a bill, a person has a tab.
    { key: 'tables', title: 'Tables', detail: 'Each table keeps its bill while people order.', needsSales: true },
    {
      key: 'bills',
      title: 'Tabs (pay later)',
      tag: 'Tabs',
      detail: 'A bill for someone not at a table, paid when they’re done.',
      needsSales: true,
    },
    {
      key: 'tickets',
      title: 'Kitchen and bar tickets',
      tag: 'Kitchen tickets',
      detail: 'Each order goes to the kitchen or bar that makes it.',
      needsSales: true,
    },
    {
      key: 'charges',
      title: 'Charges and taxes',
      detail: 'VAT or service charge on every sale, once you set the rate.',
      needsSales: true,
    },
    {
      key: 'countCash',
      title: 'Count cash at open and close',
      tag: 'Cash counts',
      detail: 'Cashiers count the drawer at open and close, so any difference shows.',
      needsSales: true,
    },
    // Not about selling: a company that only keeps stock can share or group its products too.
    { key: 'shareProducts', title: 'Share products', detail: 'Send customers a link to your products, to ask on WhatsApp.' },
    { key: 'groups', title: 'Groups', detail: 'The same item in sizes or colours, kept together.' },
  ]
  if (many) {
    list.push({
      key: 'branchPrices',
      title: 'Different prices at each branch',
      tag: 'Branch prices',
      detail: 'Off: one price list for every branch. On: each branch sets its own.',
    })
  }
  return list
}

/** Part of the app for everyone, so never a switch: shown as tags so nobody thinks what's on is all there is. */
const ALWAYS_INCLUDED = ['Stock counts', 'Suppliers', 'Purchase orders', 'Staff and roles']
const ALSO_INCLUDED = ['Branches', 'Low-stock alerts', 'Stock movements', 'Price sheets']

function isOn(line: Line, features: SetupFeatures): boolean {
  return !(line.needsSales && features.recordSales !== true) && features[line.key] === true
}

/** Step 3's summary: the names of what's on, then "Also in Procure Paddy" as tags, ending "+ N more". */
function OnSummary({
  kind,
  many,
  features,
  onMore,
}: {
  kind: BusinessKind | null
  many: boolean
  features: SetupFeatures
  onMore: () => void
}) {
  const all = lines(kind, many)
  const on = all.filter((line) => isOn(line, features))
  const also = [...ALWAYS_INCLUDED, ...all.filter((line) => !isOn(line, features)).map((line) => line.tag ?? line.title), ...ALSO_INCLUDED]
  // Fewer tags when more is on, so Start stays in reach on a phone.
  const shown = also.slice(0, on.length >= 6 ? 5 : 7)
  return (
    <div className="flex flex-col gap-5">
      {on.length > 0 ? (
        <ul className="overflow-hidden rounded-lg border border-neutral-200 bg-white" aria-label="Switched on">
          {on.map((line, index) => (
            <li
              key={line.key}
              className={`flex items-center gap-2.5 px-4 py-3 text-[15px] font-medium text-neutral-900 ${index > 0 ? 'border-t border-neutral-100' : ''}`}
            >
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-accent-50 text-accent-700">
                <Check className="h-3 w-3" strokeWidth={3} aria-hidden="true" />
              </span>
              {line.title}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-neutral-600">Nothing extra. Stock, counts, suppliers and purchase orders are always there.</p>
      )}
      <div className="flex flex-col gap-2">
        <p className="text-sm text-neutral-600">Also in Procure Paddy, whenever you need it:</p>
        <ul className="flex flex-wrap gap-1.5" aria-label="Also in Procure Paddy">
          {shown.map((name) => (
            <li key={name} className="rounded-full border border-neutral-200 bg-white px-2.5 py-1 text-[13px] text-neutral-700">
              {name}
            </li>
          ))}
          {also.length > shown.length && (
            <li>
              <button
                type="button"
                onClick={onMore}
                className="rounded-full border border-primary-200 bg-primary-50 px-2.5 py-1 text-[13px] font-semibold text-primary-700 hover:bg-primary-100"
              >
                + {also.length - shown.length} more
              </button>
            </li>
          )}
        </ul>
      </div>
    </div>
  )
}

function FeatureList({
  kind,
  many,
  features,
  onChange,
}: {
  kind: BusinessKind | null
  many: boolean
  features: SetupFeatures
  onChange: (features: SetupFeatures) => void
}) {
  const baseId = useId()
  const sells = features.recordSales === true
  // What's on first, in the order it had when the sheet opened: a line doesn't jump when it's switched.
  const [order] = useState(() => {
    const all = lines(kind, many)
    return [...all.filter((line) => isOn(line, features)), ...all.filter((line) => !isOn(line, features))].map((line) => line.key)
  })
  const byKey = new Map(lines(kind, many).map((line) => [line.key, line]))
  return (
    <ul className="overflow-hidden rounded-lg border border-neutral-200 bg-white">
      {order.flatMap((key) => byKey.get(key) ?? []).map((line, index) => {
        const off = line.needsSales && !sells
        const checked = !off && features[line.key] === true
        const titleId = `${baseId}-${line.key}`
        return (
          <li
            key={line.key}
            className={`flex items-start gap-3 py-3.5 pr-4 pl-4 ${
              index > 0 ? 'border-t border-neutral-100' : ''
            }`}
          >
            <div className="min-w-0 flex-1">
              <p id={titleId} className={`text-[15px] font-semibold ${off ? 'text-neutral-500' : 'text-neutral-900'}`}>
                {line.title}
              </p>
              <p className="mt-0.5 text-sm text-neutral-600">{line.detail}</p>
              {off && <p className="mt-1 text-sm text-neutral-500">Comes with Record sales.</p>}
            </div>
            <div className="mt-0.5">
              <Switch
                checked={checked}
                disabled={off}
                label={line.title}
                labelledBy={titleId}
                onChange={(next) => {
                  onChange({ ...features, [line.key]: next })
                }}
              />
            </div>
          </li>
        )
      })}
    </ul>
  )
}

// ------------------------------------------------------------------------------------------------ pieces

function Page({ children }: { children: ReactNode }) {
  return (
    <main className="min-h-dvh bg-neutral-50">
      <div className="mx-auto flex min-h-dvh w-full max-w-lg flex-col gap-5 px-4 pt-5 pb-7">{children}</div>
    </main>
  )
}

function Heading({ title, hint }: { title: string; hint: string }) {
  return (
    <div className="flex flex-col gap-1.5">
      <h1 className="text-2xl leading-tight font-semibold text-neutral-900">{title}</h1>
      <p className="text-sm text-neutral-600">{hint}</p>
    </div>
  )
}

function KindCard({
  picked,
  onPick,
  icon,
  title,
  detail,
}: {
  picked: boolean
  onPick: () => void
  icon: ReactNode
  title: string
  detail: string
}) {
  return (
    <button
      type="button"
      aria-pressed={picked}
      onClick={onPick}
      className={`flex w-full items-center gap-3.5 rounded-lg border-2 p-3.5 text-left ${
        picked ? 'border-primary-600 bg-primary-50' : 'border-neutral-300 bg-white hover:border-neutral-400'
      }`}
    >
      {icon}
      <span className="flex flex-col gap-0.5">
        <span className="text-base font-semibold text-neutral-900">{title}</span>
        <span className="text-sm text-neutral-600">{detail}</span>
      </span>
    </button>
  )
}

function Segment({ picked, onPick, children }: { picked: boolean; onPick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={picked}
      onClick={onPick}
      className={`h-11 flex-1 rounded-md text-[15px] font-medium ${
        picked ? 'border-2 border-primary-600 bg-primary-50 text-primary-800' : 'border border-neutral-300 bg-white text-neutral-700'
      }`}
    >
      {children}
    </button>
  )
}

function Footer({
  main,
  onBack,
  onSkip,
  busy,
  error,
}: {
  main: ReactNode
  onBack?: () => void
  onSkip: () => void
  busy: boolean
  error: string | null
}) {
  return (
    <div className="mt-auto flex flex-col gap-1.5 pt-2">
      {error && (
        <p className="mb-1 text-sm text-danger-700" role="alert">
          {error}
        </p>
      )}
      {main}
      <div className="flex items-center justify-between">
        {onBack ? (
          <button
            type="button"
            onClick={onBack}
            disabled={busy}
            className="h-11 text-[15px] font-medium text-neutral-700 hover:underline disabled:opacity-60"
          >
            Back
          </button>
        ) : (
          <span />
        )}
        <button
          type="button"
          onClick={onSkip}
          disabled={busy}
          className="h-11 text-[15px] font-medium text-primary-600 hover:underline disabled:opacity-60"
        >
          Skip this step
        </button>
      </div>
    </div>
  )
}
