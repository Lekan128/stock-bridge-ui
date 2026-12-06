import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { MessageCircle, Store, UtensilsCrossed } from 'lucide-react'
import { Button, buttonClassName } from '@/components/Button'
import { Logo } from '@/components/Logo'
import { Spinner } from '@/components/Spinner'
import { useAuth } from '@/auth/useAuth'
import { DEMO } from '@/marketing/demo'
import { track } from '@/marketing/analytics'
import { WHATSAPP_NUMBER, whatsAppUs } from '@/marketing/site'
import {
  TURNSTILE_SITE_KEY,
  setVisitorDemoMark,
  tryDemoApi,
  visitorDemoMark,
  formatMinutes,
  kindWord,
  type DemoKind,
  type DemoState,
} from '@/features/tryDemo/tryDemoApi'

/** How often the waiting page asks whether the demo is ready (owner, 2026-12-03: 3 seconds was too often). */
const POLL_MS = 10_000

declare global {
  interface Window {
    turnstile?: {
      render: (element: HTMLElement, options: Record<string, unknown>) => string
      reset: (id?: string) => void
      remove: (id?: string) => void
    }
  }
}

const ENDED: Record<string, string> = {
  VISITOR: 'You ended your demo, and everything in it has been cleared.',
  IDLE: 'Your demo ended because it wasn’t used for a while, and everything in it has been cleared.',
  DAY: 'Demos last a day at most, so yours has ended and everything in it has been cleared.',
  LEFT: 'You left before your demo was ready.',
  GONE: 'Your demo has ended.',
  SIGNED_UP: 'You made your own company, so your demo has been cleared.',
}

/** Typed for them in WhatsApp when they'd rather not wait (version 3); they can change it before sending. */
const WAITING_MESSAGE = 'Hi Procurepaddy, I was waiting for the demo. Can you show me how it works for my business?'

/** The two choices (version 4; owner, 2026-12-05), in the words the owner chose. */
const CHOICES: { kind: DemoKind; title: string; line: string; Icon: typeof Store }[] = [
  { kind: 'RESTAURANT', title: 'Restaurant, hotel or bar', line: 'A kitchen, a bar and a store: menus, tables, recipes.', Icon: UtensilsCrossed },
  {
    kind: 'SHOP',
    title: 'Shop, supermarket or other business',
    line: 'Pharmacies, wholesalers, distributors: anything that sells from stock.',
    Icon: Store,
  },
]

/** What to try first, by kind, while they wait. */
const THINGS_TO_TRY: Record<DemoKind, string[]> = {
  RESTAURANT: [
    'Record today’s delivery and watch the stock go up',
    'Ring up a table’s bill at the till and see the ingredients go down',
    'Count the store and see what’s short',
    'Order from a supplier, or compare two suppliers’ prices',
  ],
  SHOP: [
    'Sell at the till and watch the shelf go down',
    'Move stock from the warehouse to the shop floor',
    'Receive the delivery on its way to Yaba',
    'Approve the branch manager’s order, or order what’s low',
  ],
}

/**
 * `/try` - "Try the demo" (TRY_THE_DEMO_PLAN.md). No signup: the visitor taps the kind of business closer to theirs
 * (version 4) and is signed in as the owner of a demo of their own. Cloudflare's check runs as the page opens and
 * shows only when it wants a tick, so for most people getting in is that one tap. If none is ready they wait here,
 * with the app's video to watch, and the demo opens by itself. Going back to their own demo needs no check.
 */
export function TryDemoPage() {
  const { isAuthenticated, isBootstrapping, client, adoptTenantSession, logout } = useAuth()
  const navigate = useNavigate()
  const [state, setState] = useState<DemoState | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [token, setToken] = useState<string | null>(null)
  const [starting, setStarting] = useState(false)
  /** Tapped before the check was done: opened as soon as it is. */
  const [chosen, setChosen] = useState<DemoKind | null>(null)
  const [params] = useSearchParams()
  // A link from an ad or a chat can put the shop first (/try?for=shop); both are always there.
  const choices = params.get('for') === 'shop' ? [...CHOICES].reverse() : CHOICES
  const waitingSince = useRef<number | null>(null)
  const [idleMinutes, setIdleMinutes] = useState<number | null>(null)

  useEffect(() => {
    tryDemoApi
      .info()
      .then((info) => setIdleMinutes(info.idleMinutes))
      .catch(() => {
        // Only for the words below.
      })
  }, [])

  const mark = visitorDemoMark()
  const inOwnDemo = isAuthenticated && mark != null && client?.id === mark.clientId
  const signedInElsewhere = isAuthenticated && !inOwnDemo

  useEffect(() => {
    const robots = document.createElement('meta')
    robots.name = 'robots'
    robots.content = 'noindex'
    document.head.appendChild(robots)
    document.title = 'Try the demo · Procurepaddy'
    return () => robots.remove()
  }, [])

  /** Signed in: into the demo. */
  const enter = useCallback(
    (next: DemoState) => {
      if (!next.session) return
      if (waitingSince.current != null) {
        track('demo_waited', { seconds: Math.round((Date.now() - waitingSince.current) / 1000) })
        waitingSince.current = null
      }
      const claims = JSON.parse(atob(next.session.tokens.accessToken.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')))
      setVisitorDemoMark({ clientId: claims.clientId, idleMinutes: next.idleMinutes ?? 120, kind: next.kind })
      // The demo opens on all branches, with no "Which branch are you at?" first (owner, 2026-12-03: "They don't
      // have to select the branch they just open to all branches"). The same answer BranchQuestion would store.
      try {
        localStorage.setItem(`pp.working-branch.${next.session.user.id}`, 'ALL')
      } catch {
        // No storage: the question is asked, as for anyone.
      }
      adoptTenantSession(next.session)
      navigate('/app', { replace: true })
    },
    [adoptTenantSession, navigate],
  )

  const show = useCallback(
    (next: DemoState) => {
      setState(next)
      if (next.state === 'IN') enter(next)
      if (next.state === 'WAITING' && waitingSince.current == null) waitingSince.current = Date.now()
    },
    [enter],
  )

  // Where this browser's demo stands: in one, waiting, ended, or none yet.
  useEffect(() => {
    if (isBootstrapping || signedInElsewhere) return
    if (inOwnDemo) {
      navigate('/app', { replace: true })
      return
    }
    tryDemoApi
      .status()
      .then(show)
      .catch((err: Error) => setError(err.message))
  }, [isBootstrapping, signedInElsewhere, inOwnDemo, navigate, show])

  // Waiting: ask every few seconds; the demo opens by itself.
  useEffect(() => {
    if (state?.state !== 'WAITING') return
    const timer = window.setInterval(() => {
      tryDemoApi
        .status()
        .then(show)
        .catch(() => {
          // A missed answer: the next one will do.
        })
    }, POLL_MS)
    return () => window.clearInterval(timer)
  }, [state?.state, show])

  // A choice and a passed check: open it. Usually the check has passed before the tap; if not, the tap waits for it.
  useEffect(() => {
    if (chosen == null || token == null || starting) return
    const kind = chosen
    setStarting(true)
    setError(null)
    tryDemoApi
      .start(token, kind)
      .then((next) => {
        track('demo_started', { waiting: next.state === 'WAITING', kind })
        show(next)
      })
      .catch((err: Error) => {
        setError(err.message)
        // A token works once: a refused start needs a fresh check.
        window.turnstile?.reset()
      })
      .finally(() => {
        setToken(null)
        setChosen(null)
        setStarting(false)
      })
  }, [chosen, token, starting, show])

  function choose(kind: DemoKind) {
    if (starting) return
    setError(null)
    setChosen(kind)
  }

  async function signOutAndContinue() {
    await logout()
    setVisitorDemoMark(null)
  }

  return (
    <div className="min-h-screen bg-neutral-50">
      <header className="border-b border-neutral-200 bg-white">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3 sm:px-6">
          <a href="/" aria-label="Procurepaddy home">
            <Logo />
          </a>
          <a href="/signup" className="text-sm font-medium text-primary-600 hover:underline">
            Start my own free
          </a>
        </div>
      </header>
      <main className="mx-auto flex max-w-3xl flex-col gap-6 px-4 py-10 sm:px-6">
        {signedInElsewhere ? (
          <section className="flex flex-col gap-4 rounded-lg border border-neutral-200 bg-white p-6">
            <h1 className="text-xl font-semibold text-neutral-900">You’re signed in to {client?.name ?? 'your company'}</h1>
            <p className="text-neutral-700">Opening the demo signs you out of it on this browser.</p>
            <div className="flex flex-wrap gap-3">
              <Button variant="action" onClick={() => void signOutAndContinue()}>
                Sign out and open the demo
              </Button>
              <Link to="/app" className={buttonClassName('secondary')}>
                Stay in {client?.name ?? 'my company'}
              </Link>
            </div>
          </section>
        ) : state == null && error == null ? (
          <div className="flex justify-center py-16">
            <Spinner size={28} />
          </div>
        ) : state?.state === 'WAITING' ? (
          <Waiting state={state} />
        ) : state?.state === 'IN' ? (
          <div className="flex justify-center py-16">
            <Spinner size={28} />
          </div>
        ) : (
          <section className="flex flex-col gap-5 rounded-lg border border-neutral-200 bg-white p-6">
            {state?.state === 'ENDED' ? (
              <div className="flex flex-col gap-2">
                <h1 className="text-xl font-semibold text-neutral-900">Your demo has ended</h1>
                <p className="text-neutral-700">{ENDED[state.endedHow ?? 'GONE'] ?? ENDED.GONE} You can open a fresh one.</p>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                <h1 className="text-2xl font-semibold text-neutral-900">Try Procurepaddy, no signup</h1>
                <p className="text-neutral-700">
                  A demo business of your own, with 90 days of stock, sales, suppliers and staff. Try anything: it’s only
                  yours, and it clears {idleMinutes == null ? 'once you stop using it' : `${formatMinutes(idleMinutes)} after you stop using it`}.
                </p>
              </div>
            )}
            {/* Shows only when Cloudflare wants a tick; for most people it passes unseen as the page opens. */}
            <TurnstileCheck onToken={setToken} />
            <div className="flex flex-col gap-3">
              <h2 className="font-semibold text-neutral-900">Which is closer to your business?</h2>
              <div className="grid gap-3 sm:grid-cols-2">
                {choices.map(({ kind, title, line, Icon }) => {
                  const picked = chosen === kind
                  return (
                    <button
                      key={kind}
                      type="button"
                      disabled={!TURNSTILE_SITE_KEY || (starting && !picked)}
                      aria-busy={picked}
                      onClick={() => choose(kind)}
                      className={`flex min-h-22 items-center gap-4 rounded-lg border-2 p-4 text-left transition-colors focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:outline-none disabled:opacity-60 sm:min-h-33 sm:flex-col sm:items-start sm:gap-2 ${
                        picked ? 'border-primary-600 bg-primary-50' : 'border-neutral-300 bg-white hover:border-primary-600'
                      }`}
                    >
                      <Icon className="h-7 w-7 shrink-0 text-primary-900" aria-hidden="true" />
                      <span className="flex flex-col gap-1">
                        <span className="text-lg font-semibold text-neutral-900">{title}</span>
                        <span className="text-sm text-neutral-600">
                          {picked ? (
                            <span className="inline-flex items-center gap-2 font-medium text-primary-700">
                              <Spinner size={14} />
                              {token == null && !starting ? 'Opening once the check is done…' : 'Opening…'}
                            </span>
                          ) : (
                            line
                          )}
                        </span>
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>
            {error && (
              <p role="alert" className="text-sm text-danger-700">
                {error}
              </p>
            )}
          </section>
        )}
      </main>
    </div>
  )
}

/** Cloudflare's check, loaded on this page only so the landing page stays light. */
function TurnstileCheck({ onToken }: { onToken: (token: string | null) => void }) {
  const box = useRef<HTMLDivElement>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    if (!TURNSTILE_SITE_KEY) return
    let widget: string | undefined
    let cancelled = false
    function render() {
      if (cancelled || !box.current || !window.turnstile) return
      widget = window.turnstile.render(box.current, {
        sitekey: TURNSTILE_SITE_KEY,
        action: 'demo_start',
        // Seen only by the few Cloudflare isn't sure about (version 4: getting in is one tap for everyone else).
        appearance: 'interaction-only',
        callback: (token: string) => onToken(token),
        'expired-callback': () => onToken(null),
        'error-callback': () => {
          onToken(null)
          setFailed(true)
        },
      })
    }
    if (window.turnstile) {
      render()
    } else {
      const existing = document.querySelector<HTMLScriptElement>('script[data-turnstile]')
      const script = existing ?? document.createElement('script')
      if (!existing) {
        script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
        script.async = true
        script.dataset.turnstile = 'true'
        document.head.appendChild(script)
      }
      script.addEventListener('load', render)
      script.addEventListener('error', () => setFailed(true))
    }
    return () => {
      cancelled = true
      if (widget) window.turnstile?.remove(widget)
    }
  }, [onToken])

  if (!TURNSTILE_SITE_KEY) {
    return <p className="text-sm text-neutral-600">The demo isn’t open on this site yet.</p>
  }
  return (
    <div>
      <div ref={box} />
      {failed && (
        <p className="mt-2 text-sm text-danger-700">The check didn’t load. Reload the page to try again.</p>
      )}
    </div>
  )
}

function Waiting({ state }: { state: DemoState }) {
  const kind: DemoKind = state.kind ?? 'RESTAURANT'
  return (
    <section className="flex flex-col gap-5">
      <div className="flex flex-col gap-2 rounded-lg border border-neutral-200 bg-white p-6">
        <div className="flex items-center gap-3">
          <Spinner size={20} />
          <h1 className="text-xl font-semibold text-neutral-900">
            {state.busy
              ? 'Lots of people are trying it right now'
              : `Getting your demo ${kindWord(kind)} ready${state.readyInMinutes ? `, about ${state.readyInMinutes} min` : ''}`}
          </h1>
        </div>
        <p className="text-neutral-700">
          {state.busy
            ? 'You’re in line, and yours opens by itself as soon as one is free.'
            : 'It opens by itself when it’s ready. You can watch the app at work in the meantime.'}
          {state.position != null && state.position > 1 && ` ${state.position - 1} ahead of you.`}
        </p>
        {state.progress && <p className="text-sm text-neutral-500">Now: {state.progress}</p>}
        {/* Version 3 (owner, 2026-12-04): don't lose them to the wait. A chat with the team, from the start; the demo
            still opens here if they stay. The number is written out too: some in-app browsers can't open the link. */}
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-3 border-t border-neutral-200 pt-4">
          <div className="min-w-60 flex-1">
            <h2 className="font-semibold text-neutral-900">Don’t want to wait?</h2>
            <p className="text-sm text-neutral-700">
              Chat with us on WhatsApp: we’ll show you round and answer your questions.
            </p>
            <p className="mt-1 text-sm text-neutral-600">
              Or message <span className="whitespace-nowrap font-medium text-neutral-800">{WHATSAPP_NUMBER}</span>
            </p>
          </div>
          <a
            href={whatsAppUs(WAITING_MESSAGE)}
            target="_blank"
            rel="noopener"
            onClick={() => track('demo_whatsapp_clicked', { busy: state.busy === true })}
            className={buttonClassName('primary')}
          >
            <MessageCircle className="h-5 w-5" aria-hidden="true" />
            Chat on WhatsApp
          </a>
        </div>
      </div>
      <video
        className="mx-auto max-h-[70vh] rounded-lg border border-neutral-200 bg-black"
        src={DEMO.src}
        poster={DEMO.poster}
        width={DEMO.width}
        height={DEMO.height}
        controls
        muted
        playsInline
      />
      <div className="rounded-lg border border-neutral-200 bg-white p-6">
        <h2 className="font-semibold text-neutral-900">Things to try in your demo</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-neutral-700">
          {THINGS_TO_TRY[kind].map((thing) => (
            <li key={thing}>{thing}</li>
          ))}
        </ul>
      </div>
    </section>
  )
}
