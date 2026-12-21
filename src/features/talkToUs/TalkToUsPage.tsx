import { Check, ImagePlus, MessageCircle, Phone, X } from 'lucide-react'
import { useEffect, useId, useState, type FormEvent } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Button } from '@/components/Button'
import { useOptionalWorkingBranch } from '@/features/branches/useWorkingBranch'
import { shrinkPhoto } from '@/features/onboarding/onboardingApi'
import { useReplyDetails } from '@/features/talkToUs/useReplyDetails'
import {
  CALL_LINK,
  CALL_NUMBER,
  REPLY_PROMISE,
  RESPONDER,
  whatsAppHref,
  type Whereabouts,
} from '@/features/talkToUs/talkToUs'
import { talkToUsApi, type MessageSent, type ReplyOn } from '@/features/talkToUs/talkToUsApi'
import { useAuth } from '@/auth/useAuth'
import { isAppError } from '@/types/api'
import { displayUsername, formatWhatsApp } from '@/utils/whatsappNumber'

const FIELD =
  'w-full rounded-md border border-neutral-300 px-3 py-2 text-base text-neutral-900 placeholder:text-neutral-400 focus:border-primary-500 focus:ring-2 focus:ring-primary-100 focus:outline-none'

/**
 * "Can't use WhatsApp? Write to us here" (mock-up screens 3 and 4). Still points at WhatsApp first, because that's
 * where the reply is fastest. The page they came from, their branch and their device go with the message, so they
 * don't have to explain where they were. The reply goes to them, on WhatsApp or by email, never to their company.
 */
export function TalkToUsPage() {
  const location = useLocation()
  const from = (location.state as { from?: Whereabouts } | null)?.from
  const branch = useOptionalWorkingBranch()?.working?.name
  const { user, client } = useAuth()
  const { data: details } = useReplyDetails()
  const ids = { message: useId(), whatsapp: useId(), email: useId(), photo: useId() }

  const [message, setMessage] = useState('')
  const [replyOn, setReplyOn] = useState<ReplyOn>('WHATSAPP')
  const [whatsapp, setWhatsapp] = useState('')
  const [email, setEmail] = useState('')
  const [photo, setPhoto] = useState<File | null>(null)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState<{ result: MessageSent; message: string } | null>(null)

  // What the app knows fills the boxes once; whatever they've typed stays.
  useEffect(() => {
    if (!details) return
    setWhatsapp((typed) => typed || (details.whatsapp ? formatWhatsApp(details.whatsapp) : ''))
    setEmail((typed) => typed || details.email || '')
    // Only an email on file: that's the way to reach them, until they choose otherwise.
    if (!details.whatsapp && details.email) setReplyOn('EMAIL')
  }, [details])

  const name = details?.firstName?.trim() || (user ? displayUsername(user.username) : '')
  const whatsAppLink = whatsAppHref({
    name,
    companyName: client?.name ?? client?.identifier ?? '',
    businessId: client?.identifier ?? '',
    where: from,
  })
  const context = [from?.label, client?.name, branch ? `${branch} branch` : undefined, name, deviceName()]
    .filter(Boolean)
    .join(' · ')

  async function submit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    if (!message.trim()) {
      setError('Write what’s happening first.')
      return
    }
    const replyTo = replyOn === 'WHATSAPP' ? whatsapp.trim() : email.trim()
    if (!replyTo) {
      setError(replyOn === 'WHATSAPP' ? 'Type the WhatsApp number we should reply to.' : 'Type the email address we should reply to.')
      return
    }
    setSending(true)
    try {
      const result = await talkToUsApi.send({
        message: message.trim(),
        replyOn,
        replyTo,
        pageLabel: from?.label,
        pagePath: from?.path,
        branchName: branch,
        photo: photo ? await shrinkPhoto(photo) : null,
      })
      setSent({ result, message: message.trim() })
    } catch (err) {
      setError(isAppError(err) ? err.message : 'We couldn’t send that. Check your network, or WhatsApp us instead.')
    } finally {
      setSending(false)
    }
  }

  if (sent) {
    const to = sent.result.replyOn === 'WHATSAPP' ? `on WhatsApp to ${formatWhatsApp(sent.result.replyTo)}` : `by email to ${sent.result.replyTo}`
    return (
      <div className="mx-auto flex max-w-lg flex-col gap-5 py-4">
        <span className="flex h-16 w-16 items-center justify-center rounded-full bg-accent-100 text-accent-700">
          <Check className="h-8 w-8" strokeWidth={2.5} aria-hidden="true" />
        </span>
        <div className="flex flex-col gap-2" role="status">
          <h1 className="text-2xl font-semibold text-neutral-900">Sent. We have it.</h1>
          <p className="text-base text-neutral-700">
            {RESPONDER} will reply {to} {REPLY_PROMISE}.
          </p>
          <p className="text-base text-neutral-700">
            No reply after 2 hours? Call{' '}
            <a href={CALL_LINK} className="font-semibold whitespace-nowrap text-primary-600 hover:underline">
              {CALL_NUMBER}
            </a>
          </p>
        </div>
        <div className="flex flex-col gap-2 rounded-xl border border-neutral-200 bg-white p-4">
          <div className="flex items-center justify-between gap-2 text-sm text-neutral-600">
            <span>{new Date(sent.result.createdAt).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}</span>
            <span className="rounded-full bg-warning-100 px-2.5 py-0.5 font-semibold text-warning-800">Waiting for reply</span>
          </div>
          <p className="text-[15px] whitespace-pre-line text-neutral-800">{sent.message}</p>
        </div>
        <Link
          to={from?.path ?? '/app'}
          className="flex min-h-12 items-center justify-center rounded-xl bg-primary-600 px-4 text-base font-semibold text-white hover:bg-primary-700"
        >
          Back to {from?.label ?? 'the Dashboard'}
        </Link>
      </div>
    )
  }

  return (
    <form onSubmit={submit} className="mx-auto flex max-w-lg flex-col gap-5 py-2" noValidate>
      <h1 className="text-2xl font-semibold text-neutral-900">Write to us</h1>

      <a
        href={whatsAppLink}
        target="_blank"
        rel="noreferrer"
        className="-mt-2 flex items-center gap-2.5 rounded-lg border border-accent-200 bg-accent-50 px-3 py-2.5 text-sm text-accent-900 hover:bg-accent-100"
      >
        <MessageCircle className="h-5 w-5 shrink-0 text-accent-700" aria-hidden="true" />
        <span>
          Faster on WhatsApp: {RESPONDER} replies there {REPLY_PROMISE}. <strong className="underline">WhatsApp us instead</strong>
        </span>
      </a>

      <div className="flex flex-col gap-1.5">
        <label htmlFor={ids.message} className="text-[15px] font-semibold text-neutral-900">
          What’s happening?
        </label>
        <textarea
          id={ids.message}
          rows={5}
          maxLength={4000}
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          placeholder="e.g. The till won’t let me sell Coke 50cl at our Lekki branch."
          className={`${FIELD} resize-y leading-relaxed`}
        />
      </div>

      {photo ? (
        <div className="flex items-center gap-3 rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm text-neutral-700">
          <ImagePlus className="h-5 w-5 shrink-0 text-neutral-500" aria-hidden="true" />
          <span className="min-w-0 flex-1 truncate">{photo.name}</span>
          <button
            type="button"
            onClick={() => setPhoto(null)}
            aria-label="Remove the photo"
            className="rounded-md p-2 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-800"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      ) : (
        <label
          htmlFor={ids.photo}
          className="flex min-h-12 cursor-pointer items-center gap-2.5 rounded-lg border border-dashed border-neutral-400 bg-white px-3.5 text-[15px] text-neutral-700 hover:bg-neutral-50 focus-within:ring-2 focus-within:ring-primary-100"
        >
          <ImagePlus className="h-5 w-5" aria-hidden="true" />
          Add a screenshot or photo
          <input
            id={ids.photo}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif,image/heic,image/heif"
            className="sr-only"
            onChange={(event) => setPhoto(event.target.files?.[0] ?? null)}
          />
        </label>
      )}

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-[15px] font-semibold text-neutral-900">Reply to me on</legend>
        <ReplyChoice
          id={ids.whatsapp}
          label="WhatsApp"
          chosen={replyOn === 'WHATSAPP'}
          onChoose={() => setReplyOn('WHATSAPP')}
          value={whatsapp}
          onValue={setWhatsapp}
          type="tel"
          placeholder="0803 123 4567"
        />
        <ReplyChoice
          id={ids.email}
          label="Email"
          chosen={replyOn === 'EMAIL'}
          onChoose={() => setReplyOn('EMAIL')}
          value={email}
          onValue={setEmail}
          type="email"
          placeholder="you@example.com"
        />
      </fieldset>

      <div className="rounded-lg bg-neutral-100 px-3.5 py-3 text-sm text-neutral-600">
        <p className="font-semibold text-neutral-700">We’ll see this with your message, so you don’t have to explain</p>
        <p>{context}</p>
      </div>

      {error && (
        <p role="alert" className="rounded-md border border-danger-200 bg-danger-50 px-3 py-2 text-sm text-danger-700">
          {error}
        </p>
      )}

      <Button type="submit" loading={sending} className="min-h-12 w-full text-base">
        Send
      </Button>

      <p className="flex items-start gap-2 text-sm text-neutral-600">
        <Phone className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <span>
          Rather talk? Call{' '}
          <a href={CALL_LINK} className="font-semibold whitespace-nowrap text-primary-600 hover:underline">
            {CALL_NUMBER}
          </a>
        </span>
      </p>
    </form>
  )
}

interface ReplyChoiceProps {
  id: string
  label: string
  chosen: boolean
  onChoose: () => void
  value: string
  onValue: (value: string) => void
  type: 'tel' | 'email'
  placeholder: string
}

/** One way to reply: the choice, and under it the number or address to use, which they can change. */
function ReplyChoice({ id, label, chosen, onChoose, value, onValue, type, placeholder }: ReplyChoiceProps) {
  return (
    <div className={`rounded-lg border px-3.5 py-2.5 ${chosen ? 'border-2 border-primary-600 bg-primary-50' : 'border-neutral-300 bg-white'}`}>
      <label className="flex min-h-8 cursor-pointer items-center gap-3 text-[15px] font-medium text-neutral-900">
        <input type="radio" name="reply-on" checked={chosen} onChange={onChoose} className="h-4.5 w-4.5 accent-primary-600" />
        {label}
      </label>
      {chosen && (
        <div className="mt-2">
          <label htmlFor={id} className="sr-only">
            {label === 'WhatsApp' ? 'Your WhatsApp number' : 'Your email address'}
          </label>
          <input
            id={id}
            type={type}
            inputMode={type === 'tel' ? 'tel' : 'email'}
            autoComplete={type === 'tel' ? 'tel' : 'email'}
            value={value}
            onChange={(event) => onValue(event.target.value)}
            placeholder={placeholder}
            className={FIELD}
          />
        </div>
      )}
    </div>
  )
}

/** "Android phone" or "iPhone": the page says what goes with the message; the server reads the full detail itself. */
function deviceName(): string | undefined {
  if (typeof navigator === 'undefined') return undefined
  const ua = navigator.userAgent
  if (/iPhone/.test(ua)) return 'iPhone'
  if (/iPad/.test(ua)) return 'iPad'
  if (/Android/.test(ua)) return /Mobile/.test(ua) ? 'Android phone' : 'Android tablet'
  if (/Windows/.test(ua)) return 'Windows computer'
  if (/Macintosh/.test(ua)) return 'Mac'
  return undefined
}
