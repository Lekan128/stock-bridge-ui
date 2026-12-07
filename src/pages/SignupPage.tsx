import { zodResolver } from '@hookform/resolvers/zod'
import { ChevronDown, CircleCheck } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useForm, type UseFormRegisterReturn } from 'react-hook-form'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { authApi } from '@/api/authApi'
import { signupSchema, type SignupFormValues } from '@/auth/schemas'
import { useAuth } from '@/auth/useAuth'
import { AuthCard } from '@/components/AuthCard'
import { Button } from '@/components/Button'
import { FormError } from '@/components/FormError'
import { PasswordField } from '@/components/PasswordField'
import { TextField } from '@/components/TextField'
import { track } from '@/marketing/analytics'
import { FOUNDING_OFFER } from '@/marketing/config'
import { isAppError } from '@/types/api'
import { SETUP_PATH } from '@/utils/redirectTarget'
import { slugify } from '@/utils/slugify'
import { welcomeStorage } from '@/utils/storage'
import { defaultCurrency, guessCountry, PHONE_COUNTRIES, phoneCountry } from '@/utils/country'
import { PricesInLine } from '@/pages/PricesInLine'
import { normaliseWhatsApp } from '@/utils/whatsappNumber'
import type { BusinessIdCheck } from '@/types/auth'
import { existingBrowserKey, visitorDemoMark } from '@/features/tryDemo/tryDemoApi'
import { clearFromThisBrowser } from '@/features/tryDemo/leaveDemo'
import { WHATSAPP_NUMBER } from '@/marketing/site'

const KNOWN_FIELDS = new Set<keyof SignupFormValues>(['name', 'clientIdentifier', 'phone', 'adminEmail', 'password'])

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * Sign-up (LANDING_PAGE_PLAN.md §4, step two: "the account, one field left").
 *
 * Arriving from the landing page's "Create your password", the business name and WhatsApp number
 * are already filled in (`?setup=&business=&whatsapp=`) and only the password is left. The Business
 * ID is generated from the name and shown, not asked for; the owner can change it. It is checked as
 * they type (about half a second after they stop), and a taken one shows free ones to pick: the ID
 * the form shows is the one they get, never a "-2" (owner, 2026-12-07). The WhatsApp number takes
 * a country, guessed from the phone's time zone (SIGNUP_SETUP_PLAN.md). An email is
 * optional: the owner logs in with the phone number, or with the email if they add one.
 */
export function SignupPage() {
  const { signup } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [formError, setFormError] = useState<string | null>(null)
  // The honeypot (see the hidden field below). Uncontrolled and outside the form schema on
  // purpose: people never see it, so it has no validation or state of its own to manage.
  const honeypotRef = useRef<HTMLInputElement>(null)

  const setupId = params.get('setup')
  const setupRequestId = setupId && UUID_PATTERN.test(setupId) ? setupId : undefined
  const fromSetup = setupRequestId != null
  const founding = params.get('offer') === 'founding'
  const prefilledName = params.get('business')?.slice(0, 120) ?? ''
  const prefilledPhone = params.get('whatsapp')?.slice(0, 24) ?? ''

  const [editingId, setEditingId] = useState(false)
  const [identifierEdited, setIdentifierEdited] = useState(false)
  // What the server said about the ID the form shows: null until it answers (or when it can't).
  const [idCheck, setIdCheck] = useState<BusinessIdCheck | null>(null)
  const [country] = useState(guessCountry)
  // The currencies on at signup (V116). Only Naira (or no answer): no currency line, and the company is in Naira.
  const [offered, setOffered] = useState<string[]>(['NGN'])
  const [pickedCurrency, setPickedCurrency] = useState<string | null>(null)
  const currency = pickedCurrency ?? defaultCurrency(offered, country.currency)
  useEffect(() => {
    let live = true
    authApi
      .signupCurrencies()
      .then((codes) => {
        if (live && Array.isArray(codes) && codes.length > 0) setOffered(codes)
      })
      .catch(() => {
        // No answer: Naira, which is always on.
      })
    return () => {
      live = false
    }
  }, [])

  const {
    register,
    handleSubmit,
    setValue,
    setError,
    setFocus,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<SignupFormValues>({
    resolver: zodResolver(signupSchema),
    defaultValues: {
      name: prefilledName,
      clientIdentifier: slugify(prefilledName),
      phone: prefilledPhone,
      phoneCountry: country.code,
      adminEmail: '',
      password: '',
    },
  })

  const clientIdentifier = watch('clientIdentifier')
  const phoneCountryCode = watch('phoneCountry')
  const idTaken = idCheck != null && !idCheck.available && idCheck.id === clientIdentifier

  // Is the ID the form shows free? Asked once the typing stops, never at the end. A check that fails
  // (offline, too many) says nothing: Create account asks the server again anyway.
  useEffect(() => {
    const id = clientIdentifier.trim()
    if (!id) return
    let current = true
    const timer = window.setTimeout(() => {
      authApi
        .checkBusinessId({ id, country: country.code })
        .then((answer) => {
          if (current) setIdCheck(answer)
        })
        .catch(() => undefined)
    }, 500)
    return () => {
      current = false
      window.clearTimeout(timer)
    }
  }, [clientIdentifier, country.code])

  function pickId(id: string) {
    setValue('clientIdentifier', id, { shouldValidate: true })
    setIdentifierEdited(true)
    setIdCheck({ id, available: true, suggestions: [] })
  }

  async function onSubmit(values: SignupFormValues) {
    setFormError(null)
    try {
      const tenantUser = await signup({
        name: values.name,
        // The Business ID the form showed, chosen or made from the name: a taken one is refused with
        // free ones to pick, never given an ending the owner didn't see.
        clientIdentifier: values.clientIdentifier || undefined,
        phone: normaliseWhatsApp(values.phone, values.phoneCountry) ?? values.phone,
        adminEmail: values.adminEmail,
        password: values.password,
        setupRequestId,
        website: honeypotRef.current?.value || undefined,
        demoBrowserKey: existingBrowserKey(),
        // Sent only when the form showed the line: otherwise the company is in Naira.
        currency: offered.length > 1 ? currency : undefined,
      })
      // Lead to signup (plan §4, what we measure). Same visitor id as the landing page's events.
      track('signup_completed', { fromSetup, founding })
      welcomeStorage.set({
        clientIdentifier: tenantUser.clientIdentifier,
        username: tenantUser.username,
        phone: normaliseWhatsApp(values.phone, values.phoneCountry) ?? undefined,
        fromSetup,
      })
      const demo = visitorDemoMark()
      if (demo != null) {
        // From the demo: the server has deleted it, so its copies leave this browser too, and the app starts afresh
        // as their own company (the demo's tab follows by itself).
        track('demo_signed_up')
        await clearFromThisBrowser(demo.clientId)
        window.location.assign(SETUP_PATH)
        return
      }
      // Set-up after signup (SIGNUP_SETUP_PLAN.md step 3): three steps you can skip, then the dashboard.
      navigate(SETUP_PATH, { replace: true })
    } catch (err) {
      if (!isAppError(err)) {
        setFormError('Something went wrong. Please try again.')
        return
      }

      let mappedAny = false
      for (const fieldError of err.errors ?? []) {
        if (fieldError.field && KNOWN_FIELDS.has(fieldError.field as keyof SignupFormValues)) {
          setError(fieldError.field as keyof SignupFormValues, { message: fieldError.message })
          mappedAny = true
        }
      }
      if (mappedAny) return

      // Too many sign-ups for this address or network. Said at the form, not pinned to the email
      // field: the email is not wrong, and the likeliest fix is logging in to the account that
      // already exists (the link is right below the form).
      if (err.status === 429) {
        setFormError(err.message)
        return
      }

      // Taken since it was checked (or never checked): the same box, with free ones to pick.
      if (err.status === 409 && err.identifier) {
        setIdCheck({ id: err.identifier, available: false, suggestions: err.suggestions ?? [] })
        setFocus(editingId ? 'clientIdentifier' : 'name')
        return
      }

      const lower = err.message.toLowerCase()
      if (lower.includes('identifier')) {
        setEditingId(true)
        setError('clientIdentifier', { message: 'Another business has this Business ID. Choose a different one.' })
        setFocus('clientIdentifier')
      } else if (lower.includes('whatsapp') || lower.includes('mobile number')) {
        setError('phone', { message: err.message })
      } else if (lower.includes('email')) {
        setError('adminEmail', { message: err.message })
      } else if (err.status === 400 && err.message === 'Something went wrong. Please try again.') {
        // A refusal with no reason (an API older than this form would answer a phone-only sign-up
        // this way): say what can be done instead of "something went wrong".
        setFormError(
          `We couldn't create the account with these details. Check them and try again, or WhatsApp us on ${WHATSAPP_NUMBER} and we'll set it up with you.`,
        )
      } else {
        setFormError(err.message)
      }
    }
  }

  return (
    <AuthCard
      showcase
      title={fromSetup ? 'Create your password' : 'Create your account'}
      subtitle={
        fromSetup
          ? 'Your setup is booked. Set a password to see your stock as we load it.'
          : FOUNDING_OFFER
            ? 'Free for 12 months. No card.'
            : 'Free to start. No card.'
      }
      footer={
        <div className="flex flex-col gap-2">
          <span className="text-neutral-500">
            Already have an account?{' '}
            <Link to="/login" className="font-medium text-primary-600 hover:underline">
              Log in
            </Link>
          </span>
          {/* Deliberately NOT "Sign up as a vendor". This page creates a BUYING company account
              immediately; the vendor route creates nothing at all — it puts a business on a
              waitlist a super admin reviews by hand. Wording the two as sibling kinds of signup is
              what would make an applicant expect a login and then go looking for one that does not
              exist, which is the single most likely support ticket this feature can produce. */}
          {!fromSetup && (
            <span className="border-t border-neutral-100 pt-2 text-neutral-500">
              Want to sell on ProcurePal?{' '}
              <Link to="/vendor-application" className="font-medium text-primary-600 hover:underline">
                Apply to become a vendor
              </Link>
            </span>
          )}
        </div>
      }
    >
      {founding && (
        <ul className="mb-5 flex flex-col gap-1.5 rounded-md bg-primary-50 px-3 py-2.5 text-sm text-primary-900">
          {['Free for 12 months, every feature', 'We load your products within 24 hours', 'Then ₦5,000 a month for life'].map(
            (line) => (
              <li key={line} className="flex items-start gap-2">
                <CircleCheck className="mt-0.5 h-4 w-4 shrink-0 text-accent-700" aria-hidden="true" />
                {line}
              </li>
            ),
          )}
        </ul>
      )}
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-4">
        <div>
          <TextField
            label="Business name"
            autoComplete="organization"
            error={errors.name?.message}
            {...register('name', {
              onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
                if (!identifierEdited) {
                  setValue('clientIdentifier', slugify(e.target.value), { shouldValidate: editingId })
                }
              },
            })}
          />
          {!editingId &&
            (idTaken ? (
              <TakenId id={clientIdentifier} suggestions={idCheck.suggestions} onPick={pickId} onTypeOwn={() => setEditingId(true)} />
            ) : (
              <p className="mt-1.5 text-xs text-neutral-500">
                {clientIdentifier ? (
                  <>
                    Your Business ID will be <span className="font-mono font-medium text-neutral-800">{clientIdentifier}</span>
                    . Your staff type it to log in.{' '}
                  </>
                ) : (
                  'Your Business ID is made from this name. Your staff type it to log in. '
                )}
                <button
                  type="button"
                  onClick={() => setEditingId(true)}
                  className="font-medium text-primary-600 hover:underline"
                >
                  Change
                </button>
              </p>
            ))}
        </div>
        {editingId && (
          <div>
            <TextField
              label="Business ID"
              hint="Your staff type this to log in. Lowercase letters, numbers and hyphens."
              autoFocus
              autoCapitalize="none"
              spellCheck={false}
              error={errors.clientIdentifier?.message}
              {...register('clientIdentifier', { onChange: () => setIdentifierEdited(true) })}
            />
            {idTaken && <TakenId id={clientIdentifier} suggestions={idCheck.suggestions} onPick={pickId} />}
          </div>
        )}
        {offered.length > 1 && <PricesInLine offered={offered} value={currency} onChange={setPickedCurrency} />}
        <TextField
          label="Email"
          type="email"
          autoComplete="email"
          hint="Receipts and account messages come here. You can log in with it."
          error={errors.adminEmail?.message}
          {...register('adminEmail')}
        />
        <WhatsAppNumberField
          countryField={register('phoneCountry')}
          phoneField={register('phone')}
          countryCode={phoneCountryCode}
          error={errors.phone?.message}
        />
        <PasswordField
          label="Password"
          autoComplete="new-password"
          hint="At least 8 characters."
          error={errors.password?.message}
          {...register('password')}
        />
        {/* Honeypot. Off-screen, out of the tab order and hidden from assistive tech, so a person
            never fills it in - and a form-filling bot that fills every field gets refused by the
            server without the address it typed being mailed. Not display:none, which some bots
            skip; not type="hidden", which they all skip. */}
        <div aria-hidden="true" className="pointer-events-none absolute -left-[10000px] h-px w-px overflow-hidden">
          <label htmlFor="signup-website">Website</label>
          <input id="signup-website" ref={honeypotRef} type="text" name="website" tabIndex={-1} autoComplete="off" />
        </div>
        <FormError message={formError} />
        <Button type="submit" loading={isSubmitting} className="w-full">
          {fromSetup ? 'Create my account' : 'Create account'}
        </Button>
      </form>
    </AuthCard>
  )
}

/**
 * A Business ID that another business has (owner, 2026-12-07): said under the name, with free ones
 * to tap. None of them end in a number; the server checked each one.
 */
function TakenId({
  id,
  suggestions,
  onPick,
  onTypeOwn,
}: {
  id: string
  suggestions: string[]
  onPick: (id: string) => void
  onTypeOwn?: () => void
}) {
  return (
    <div role="status" className="mt-2 flex flex-col gap-2 rounded-md border border-warning-200 bg-warning-50 px-3 py-2.5">
      <p className="text-sm text-warning-800">
        <span className="font-mono font-semibold">{id}</span> is already another business’s ID.{' '}
        {suggestions.length > 0 ? 'Pick one of these' : 'Type a different one'}
        {onTypeOwn && suggestions.length > 0 && (
          <>
            , or{' '}
            <button type="button" onClick={onTypeOwn} className="font-medium text-primary-700 underline">
              type your own
            </button>
          </>
        )}
        {onTypeOwn && suggestions.length === 0 && (
          <>
            {' '}
            <button type="button" onClick={onTypeOwn} className="font-medium text-primary-700 underline">
              here
            </button>
          </>
        )}
        .
      </p>
      {suggestions.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {suggestions.map((suggestion) => (
            <button
              key={suggestion}
              type="button"
              onClick={() => onPick(suggestion)}
              className="min-h-9 rounded-md border border-neutral-300 bg-white px-3 font-mono text-sm font-medium text-neutral-900 hover:border-primary-600 focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:outline-none"
            >
              {suggestion}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

/**
 * The WhatsApp number with its country beside it: guessed from the phone's time zone, changeable,
 * and a number typed with + is read as it is whatever the country says.
 */
function WhatsAppNumberField({
  countryField,
  phoneField,
  countryCode,
  error,
}: {
  countryField: UseFormRegisterReturn<'phoneCountry'>
  phoneField: UseFormRegisterReturn<'phone'>
  countryCode: string
  error?: string
}) {
  const country = phoneCountry(countryCode)
  const example = country.example
  const describedBy = error ? 'signup-phone-error' : 'signup-phone-hint'
  return (
    <div>
      <label htmlFor="signup-phone" className="mb-1.5 block text-sm font-medium text-neutral-700">
        WhatsApp number
      </label>
      <div className="flex gap-2">
        {/* The code alone shows ("+250"); the country names are in the list it opens. */}
        <div className="relative flex shrink-0 items-center gap-1 rounded-md border border-neutral-200 bg-white px-3 text-sm text-neutral-900 focus-within:border-primary-500 focus-within:ring-2 focus-within:ring-primary-100">
          <span aria-hidden="true">+{country.callingCode}</span>
          <ChevronDown className="h-4 w-4 text-neutral-500" aria-hidden="true" />
          <select aria-label="Country" className="absolute inset-0 cursor-pointer opacity-0" {...countryField}>
            {PHONE_COUNTRIES.map((option) => (
              <option key={option.code} value={option.code}>
                {option.name} +{option.callingCode}
              </option>
            ))}
          </select>
        </div>
        <input
          id="signup-phone"
          type="tel"
          inputMode="tel"
          autoComplete="tel-national"
          placeholder={example}
          aria-invalid={!!error || undefined}
          aria-describedby={describedBy}
          className={`w-full min-w-0 rounded-md border px-3 py-2 text-sm text-neutral-900 placeholder:text-neutral-400 focus:ring-2 focus:outline-none ${
            error
              ? 'border-danger-300 focus:border-danger-500 focus:ring-danger-100'
              : 'border-neutral-200 focus:border-primary-500 focus:ring-primary-100'
          }`}
          {...phoneField}
        />
      </div>
      {error ? (
        <p id="signup-phone-error" role="alert" className="mt-1.5 text-xs text-danger-600">
          {error}
        </p>
      ) : (
        <p id="signup-phone-hint" className="mt-1.5 text-xs text-neutral-500">
          We message you here to load your products. You can log in with it too.
        </p>
      )}
    </div>
  )
}
