import { Check, MessageCircle, Share, ShieldCheck } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { PERMISSIONS } from '@/auth/permissions'
import { useAuth } from '@/auth/useAuth'
import { buttonClassName } from '@/components/Button'
import { isInstalledHere, onboardingApi } from '@/features/onboarding/onboardingApi'
import { useOptionalWorkingBranch } from '@/features/branches/useWorkingBranch'
import { SendListSheet } from '@/features/onboarding/SendListSheet'
import { useOnboarding } from '@/features/onboarding/useOnboarding'
import { WHATSAPP_URL } from '@/marketing/site'
import { isIos, isStandalone, promptInstall, useServiceWorkerState } from '@/pwa/serviceWorker'
import { welcomeStorage } from '@/utils/storage'
import { StockUseQuestion } from '@/features/selling/components/StockUseQuestion'
import { displayUsername } from '@/utils/whatsappNumber'

const HIDDEN_KEY = 'pp.checklistHidden.'

/** "You stopped at step 2 of 3, your branches." */
const STOPPED_AT = ['your business', 'your branches', "what you'll use"]

function readHidden(companyId: string): boolean {
  try {
    return localStorage.getItem(HIDDEN_KEY + companyId) === '1'
  } catch {
    return false
  }
}

/**
 * The setup checklist (LANDING_PAGE_PLAN.md §4): the first thing an owner sees until their shop is
 * running, so a new shop goes from sign-up to its first count without leaving the app (except to
 * WhatsApp). Four things, in the order that makes the shop work:
 *
 * 1. Add your products: send us your list (we load it within 24 hours), import it, or add one.
 * 2. Record your first delivery or count: the moment it clicks.
 * 3. Put Procurepaddy on your phone: so it opens with no network.
 * 4. Add your staff: so every change has a name.
 *
 * Ticks come from the server (right on every phone, and the team loading the products ticks the
 * first one), except "on your phone", which only the phone knows. Owners only; staff never see it.
 * Open until products are in and stock has moved, then folded to the next thing to do. Gone once everything is done,
 * or whenever they hide it.
 */
export function SetupChecklist() {
  const { user, client } = useAuth()
  const isOwner = user?.permissions.includes(PERMISSIONS.MANAGE_USERS) === true
  const canManageProducts = user?.permissions.includes(PERMISSIONS.MANAGE_PRODUCTS) === true
  const companyId = client?.identifier ?? ''
  const [hiddenNow, setHiddenNow] = useState(false)
  const hidden = hiddenNow || readHidden(companyId)
  const { status, refetch } = useOnboarding(isOwner && !hidden)
  const { canInstall } = useServiceWorkerState()
  const [sheetOpen, setSheetOpen] = useState(false)
  const [opened, setOpened] = useState(false)
  const welcome = welcomeStorage.get()
  const navigate = useNavigate()
  const mainBranch = useOptionalWorkingBranch()?.branches[0] ?? null

  if (!isOwner || hidden || !status || !client) return null

  const installed = isInstalledHere(isStandalone())
  // Set-up after signup (SIGNUP_SETUP_PLAN.md step 3): its items come first, and only while there is something to do.
  const hasSetup = status.setupStep != null
  const setupOpen = hasSetup && status.setupStep! <= 3
  const chooseFeatures = hasSetup && !setupOpen && status.featuresUnchosen === true
  const setCharges = hasSetup && !setupOpen && status.chargesToSet === true
  const setupItems = [setupOpen, chooseFeatures, setCharges].filter(Boolean).length
  const steps = [
    ...Array<boolean>(setupItems).fill(false),
    status.products > 0,
    status.stockChanges > 0,
    installed,
    status.staff > 0,
  ]
  let number = setupItems
  const done = steps.filter(Boolean).length
  const allDone = done === steps.length
  const listWaiting = status.products === 0 && status.listFiles > 0
  const mine = welcome && welcome.clientIdentifier === companyId ? welcome : null
  const login = mine
    ? mine.phone
      ? `${displayUsername(mine.username)} or ${displayUsername(mine.phone)}`
      : displayUsername(mine.username)
    : null

  const chargesPath = mainBranch ? `/app/company/branches/${mainBranch.id}?tab=selling` : '/app/company/branches'

  function choose() {
    // Saved before leaving, so the checklist read on the way back doesn't still ask; offline it goes anyway.
    void onboardingApi
      .featuresSeen()
      .catch(() => undefined)
      .finally(() => navigate('/app/settings'))
  }

  function hide() {
    try {
      localStorage.setItem(HIDDEN_KEY + companyId, '1')
    } catch {
      // Hidden for this visit only.
    }
    welcomeStorage.clear()
    setHiddenNow(true)
  }

  // Goes away by itself once everything is done (owner, 2027-01-01).
  if (allDone) return null

  const canPutOnPhone = canInstall || isIos()
  const next: { title: string; action?: ReactNode } = setupOpen
    ? { title: 'Finish setting up', action: <NextLink to="/app/setup" label="Continue" /> }
    : chooseFeatures
      ? {
          title: 'Choose what you use',
          action: (
            <button type="button" onClick={choose} className={buttonClassName('secondary', 'min-h-10 whitespace-nowrap')}>
              Choose
            </button>
          ),
        }
      : setCharges
        ? { title: 'Set your charges and taxes', action: <NextLink to={chargesPath} label="Set rates" /> }
        : status.staff === 0 && (installed || !canPutOnPhone)
          ? { title: 'Add your staff', action: <NextLink to="/app/users" label="Add staff" /> }
          : {
              title: 'Put Procurepaddy on your phone',
              action: canInstall ? (
                <button type="button" onClick={() => void promptInstall()} className={buttonClassName('secondary', 'min-h-10 whitespace-nowrap')}>
                  Install
                </button>
              ) : undefined,
            }

  // Products in and stock moving: the shop runs, so the list folds to what comes next (owner, 2027-01-01).
  if (status.products > 0 && status.stockChanges > 0 && !opened) {
    return (
      <section aria-labelledby="setup-title" className="rounded-lg border border-neutral-200 bg-white" data-setup-folded>
        <div className="flex items-center justify-between gap-3 px-5 pt-4 pb-3">
          <div>
            <h2 id="setup-title" className="text-base font-semibold text-neutral-900">
              Set up your company
            </h2>
            <div className="mt-1 flex items-center gap-2">
              <ProgressBar done={done} of={steps.length} />
              <p className="text-[13px] text-neutral-600 tabular-nums">
                {done} of {steps.length} done
              </p>
            </div>
          </div>
          <button type="button" aria-expanded={false} onClick={() => setOpened(true)} className="min-h-10 text-sm font-medium text-primary-700 hover:underline">
            See all
          </button>
        </div>
        {!hasSetup && <StockUseQuestion />}
        <div className="mx-5 flex items-center justify-between gap-3 border-t border-neutral-100 py-3">
          <p className="text-sm text-neutral-800">
            Next: {next.title.charAt(0).toLowerCase() + next.title.slice(1)}
          </p>
          {next.action}
        </div>
      </section>
    )
  }

  return (
    <section aria-labelledby="setup-title" className="rounded-lg border border-neutral-200 bg-white">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-neutral-100 p-5">
        <div>
          <h2 id="setup-title" className="text-lg font-semibold text-neutral-900">
            Set up your company
          </h2>
          <p className="mt-1 text-sm text-neutral-600">
            {companyId && (
              <>
                Business ID <span className="font-mono font-semibold text-neutral-900">{companyId}</span>: your staff type it
                to log in.
              </>
            )}
            {login && (
              <>
                {' '}
                You log in with <span className="font-semibold text-neutral-900">{login}</span>.
              </>
            )}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="sm:text-right">
            <p className="text-sm font-semibold text-neutral-900 tabular-nums">
              {done} of {steps.length} done
            </p>
            <div className="mt-1">
              <ProgressBar done={done} of={steps.length} />
            </div>
          </div>
        </div>
      </div>

      {/* Set-up asks what they use; the older question stays for companies from before it. */}
      {!hasSetup && <StockUseQuestion />}

      <ol className="divide-y divide-neutral-100">
        {setupOpen && (
          <Step
            number={1}
            done={false}
            title="Finish setting up"
            detail={`You stopped at step ${status.setupStep} of 3, ${STOPPED_AT[status.setupStep! - 1]}. It takes a minute.`}
          >
            <Link to="/app/setup" className={buttonClassName('action', 'min-h-10')}>
              Continue
            </Link>
          </Step>
        )}
        {chooseFeatures && (
          <Step
            number={1}
            done={false}
            title="Choose what you use"
            detail="Switch on what you need, like recording sales, tabs and things you make."
          >
            <button
              type="button"
              onClick={choose}
              className={buttonClassName('secondary', 'min-h-10')}
            >
              Choose
            </button>
          </Step>
        )}
        {setCharges && (
          <Step
            number={chooseFeatures ? 2 : 1}
            done={false}
            title="Set your charges and taxes"
            detail="Add your VAT or service charge rate. Nothing is added to a sale until you do."
          >
            <Link
              to={chargesPath}
              className={buttonClassName('secondary', 'min-h-10')}
            >
              Set rates
            </Link>
          </Step>
        )}
        <Step
          number={++number}
          done={status.products > 0}
          title="Add your products"
          detail={
            status.products > 0
              ? `${status.products} ${status.products === 1 ? 'product' : 'products'} in.`
              : listWaiting
                ? "We have your list and we're loading it: within 24 hours. This ticks itself when they're in."
                : 'Send us your list and we load every product, pack size and opening stock within 24 hours.'
          }
        >
          {status.products === 0 && canManageProducts && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <button
                type="button"
                onClick={() => setSheetOpen(true)}
                className={buttonClassName(listWaiting ? 'secondary' : 'action', 'min-h-10')}
              >
                {listWaiting ? 'Send more' : 'Send us your list'}
              </button>
              <Link to="/app/products/import" className="text-sm font-medium text-primary-600 hover:underline">
                Import Excel yourself
              </Link>
              <Link to="/app/products/new" className="text-sm font-medium text-primary-600 hover:underline">
                Add one now
              </Link>
            </div>
          )}
          {status.supportAccess === 'ON' && status.products === 0 && (
            <p className="mt-3 flex items-start gap-2 text-sm text-neutral-600">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary-600" aria-hidden="true" />
              Procurepaddy support is in your account to load your products. Everything it adds is signed with its name,
              and you can switch it off in Users.
            </p>
          )}
        </Step>

        <Step
          number={++number}
          done={status.stockChanges > 0}
          title="Record your first delivery or count"
          detail={
            status.stockChanges > 0
              ? `${status.stockChanges} stock ${status.stockChanges === 1 ? 'change' : 'changes'} recorded.`
              : "Record today's delivery, a sale, or count one shelf. It works with no network."
          }
        >
          {status.stockChanges === 0 &&
            (status.products > 0 ? (
              <Link to="/app/quick" className={buttonClassName(steps[0] ? 'action' : 'secondary', 'min-h-10')}>
                Open quick mode
              </Link>
            ) : (
              <p className="text-sm text-neutral-500">After your products are in.</p>
            ))}
        </Step>

        <Step
          number={++number}
          done={installed}
          title="Put Procurepaddy on your phone"
          detail={installed ? 'On your home screen.' : 'It opens like an app, even when there is no network.'}
        >
          {!installed &&
            (canInstall ? (
              <button type="button" onClick={() => void promptInstall()} className={buttonClassName('secondary', 'min-h-10')}>
                Install
              </button>
            ) : isIos() ? (
              <p className="flex items-start gap-2 text-sm text-neutral-700">
                <Share className="mt-0.5 h-4 w-4 shrink-0 text-primary-600" aria-hidden="true" />
                In Safari, tap Share, then Add to Home Screen.
              </p>
            ) : (
              <p className="text-sm text-neutral-700">
                Open this page on your phone, then in the browser menu tap Install app or Add to Home screen.
              </p>
            ))}
        </Step>

        <Step
          number={++number}
          done={status.staff > 0}
          title="Add your staff"
          detail={
            status.staff > 0
              ? `${status.staff} staff ${status.staff === 1 ? 'account' : 'accounts'}.`
              : 'Each person gets their own login, so you see who recorded what, and they only do what you allow.'
          }
        >
          {status.staff === 0 && (
            <Link to="/app/users" className={buttonClassName('secondary', 'min-h-10')}>
              Add staff
            </Link>
          )}
        </Step>
      </ol>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-neutral-100 px-5 py-3 text-sm">
        <a
          href={`${WHATSAPP_URL}?text=${encodeURIComponent(`Hello Procurepaddy, this is ${client.name ?? companyId} (${companyId}). I need help setting up.`)}`}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1.5 font-medium text-primary-600 hover:underline"
        >
          <MessageCircle className="h-4 w-4" aria-hidden="true" />
          Stuck? WhatsApp us
        </a>
        <span className="flex gap-4">
          {opened && (
            <button type="button" onClick={() => setOpened(false)} className="font-medium text-neutral-600 hover:text-neutral-900 hover:underline">
              Show less
            </button>
          )}
          <button type="button" onClick={hide} className="font-medium text-neutral-600 hover:text-neutral-900 hover:underline">
            Hide this list
          </button>
        </span>
      </div>

      <SendListSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        sent={status.files}
        companyName={client.name ?? companyId}
        companyId={companyId}
        onSent={refetch}
      />
    </section>
  )
}

function ProgressBar({ done, of }: { done: number; of: number }) {
  return (
    <div className="h-1.5 w-28 overflow-hidden rounded-full bg-neutral-200" aria-hidden="true">
      <div className="h-full rounded-full bg-accent-600" style={{ width: `${(done / of) * 100}%` }} />
    </div>
  )
}

function NextLink({ to, label }: { to: string; label: string }) {
  return (
    <Link to={to} className={buttonClassName('secondary', 'min-h-10 whitespace-nowrap')}>
      {label}
    </Link>
  )
}

function Step({
  number,
  done,
  title,
  detail,
  children,
}: {
  number: number
  done: boolean
  title: string
  detail: string
  children?: ReactNode
}) {
  return (
    <li className="flex gap-4 px-5 py-4">
      <span
        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${
          done ? 'bg-accent-600 text-white' : 'border border-neutral-300 text-neutral-700'
        }`}
        aria-hidden="true"
      >
        {done ? <Check className="h-4 w-4" /> : number}
      </span>
      <div className="min-w-0 flex-1">
        <h3 className={`text-base font-semibold ${done ? 'text-neutral-600' : 'text-neutral-900'}`}>
          {title}
          <span className="sr-only">{done ? ' (done)' : ' (to do)'}</span>
        </h3>
        <p className="mt-0.5 text-sm text-neutral-600">{detail}</p>
        {children && <div className="mt-3">{children}</div>}
      </div>
    </li>
  )
}
