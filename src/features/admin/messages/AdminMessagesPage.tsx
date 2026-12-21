import { Bell, BellOff, ExternalLink, ImageIcon, Mail, MessageCircle } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Button } from '@/components/Button'
import { EmptyState } from '@/components/EmptyState'
import { ErrorState } from '@/components/ErrorState'
import { Pagination } from '@/components/Pagination'
import { Skeleton } from '@/components/Skeleton'
import { useToast } from '@/components/useToast'
import { formatWait } from '@/features/admin/setupRequests/setupRequestsApi'
import { messagesApi, type MessageCounts, type MessageStatus, type TeamMessage } from '@/features/admin/messages/messagesApi'
import {
  sendTeamTestAlert,
  teamPushState,
  turnTeamPushOff,
  turnTeamPushOn,
  type TeamPushState,
} from '@/features/admin/messages/teamPush'
import { formatDateTime } from '@/features/marketplace/formatters'
import type { PageResponse } from '@/features/products/types'
import { RESPONDER } from '@/features/talkToUs/talkToUs'
import { isAppError } from '@/types/api'
import { formatWhatsApp, whatsAppLink } from '@/utils/whatsappNumber'

const PAGE_SIZE = 20
/** How often an open inbox checks for new messages. */
const POLL_MS = 30_000
/** The promise on the Talk to us sheet. */
const PROMISE_MINUTES = 120

type Tab = MessageStatus | 'ALL'

const TABS: { key: Tab; label: string }[] = [
  { key: 'WAITING', label: 'Waiting' },
  { key: 'REPLIED', label: 'Replied' },
  { key: 'DONE', label: 'Done' },
  { key: 'IDEA', label: 'Ideas' },
  { key: 'ALL', label: 'All' },
]

const STATUS_LABELS: Record<MessageStatus, string> = {
  WAITING: 'Waiting for a reply',
  REPLIED: 'Replied',
  DONE: 'Done',
  IDEA: 'An idea',
}

/**
 * Super Admin › Messages (V124): what customers wrote from Talk to us when they couldn't use WhatsApp. Waiting is a
 * queue, oldest first, against the promise on the sheet: Olalekan replies in under 2 hours. Replies go out on the
 * customer's own WhatsApp or email in one tap; "Mark replied" stops the clock. The team's phones are told the moment
 * a message arrives, once this phone's alerts are on.
 */
export function AdminMessagesPage() {
  const [params, setParams] = useSearchParams()
  const openId = params.get('open')
  const [tab, setTab] = useState<Tab>('WAITING')
  const [page, setPage] = useState(0)
  const [data, setData] = useState<PageResponse<TeamMessage> | null>(null)
  const [counts, setCounts] = useState<MessageCounts | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadToken, setReloadToken] = useState(0)
  const [selectedId, setSelectedId] = useState<string | null>(openId)
  const [now, setNow] = useState(() => Date.now())

  const refetch = useCallback(() => setReloadToken((token) => token + 1), [])

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(null)
    Promise.all([messagesApi.list({ tab: tab === 'ALL' ? undefined : tab, page, size: PAGE_SIZE }), messagesApi.counts()])
      .then(([nextPage, nextCounts]) => {
        if (cancelled) return
        setData(nextPage)
        setCounts(nextCounts)
        setNow(Date.now())
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(isAppError(err) ? err.message : 'We could not load the messages.')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [tab, page, reloadToken])

  // Left open all day: new messages show without a reload, and the waiting times keep counting.
  useEffect(() => {
    const timer = window.setInterval(refetch, POLL_MS)
    return () => window.clearInterval(timer)
  }, [refetch])

  // A tapped alert opens its message: on Waiting if it's still there, else in All.
  useEffect(() => {
    if (!openId) return
    setSelectedId(openId)
    if (data && !data.content.some((message) => message.id === openId) && tab !== 'ALL') {
      setTab('ALL')
      setPage(0)
    }
  }, [openId, data, tab])

  const messages = useMemo(() => data?.content ?? [], [data])
  const selected = messages.find((message) => message.id === selectedId) ?? null

  function choose(id: string) {
    setSelectedId(id)
    if (openId) {
      setParams((current) => {
        const next = new URLSearchParams(current)
        next.delete('open')
        return next
      }, { replace: true })
    }
  }

  function switchTab(next: Tab) {
    setTab(next)
    setPage(0)
  }

  function changed(message: TeamMessage) {
    setData((current) =>
      current ? { ...current, content: current.content.map((row) => (row.id === message.id ? message : row)) } : current,
    )
    refetch()
  }

  const tabCount = (key: Tab) =>
    counts == null
      ? undefined
      : { WAITING: counts.waiting, REPLIED: counts.replied, DONE: counts.done, IDEA: counts.ideas, ALL: counts.all }[key]
  const showSkeleton = loading && !data

  return (
    <div>
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-bold text-neutral-900">
            <MessageCircle className="h-5 w-5 text-primary-600" aria-hidden="true" />
            Messages
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-neutral-600">
            What customers wrote from Talk to us when they couldn’t use WhatsApp. The promise: {RESPONDER} replies in under 2
            hours. Reply on their WhatsApp or email, then mark it replied so the clock stops.
          </p>
        </div>
        <div className="flex flex-wrap items-stretch gap-2">
          {counts && (
            <>
              <div className="rounded-lg border border-neutral-200 bg-white px-4 py-2 text-center">
                <p className="text-2xl font-bold text-neutral-900 tabular-nums">{counts.waiting}</p>
                <p className="text-xs text-neutral-600">waiting for a reply</p>
              </div>
              <div className="rounded-lg border border-neutral-200 bg-white px-4 py-2 text-center">
                <p className="text-2xl font-bold text-neutral-900 tabular-nums">
                  {counts.medianMinutesToReply == null ? '–' : formatWait(counts.medianMinutesToReply)}
                </p>
                <p className="text-xs text-neutral-600">
                  median reply, 30 days
                  {counts.percentWithinPromise != null && ` · ${counts.percentWithinPromise}% in 2 hours`}
                </p>
              </div>
            </>
          )}
          <PhoneAlerts />
        </div>
      </header>

      <div className="mt-5 flex flex-wrap gap-1 rounded-lg border border-neutral-200 bg-white p-1">
        {TABS.map((entry) => {
          const count = tabCount(entry.key)
          return (
            <button
              key={entry.key}
              type="button"
              onClick={() => switchTab(entry.key)}
              aria-current={tab === entry.key ? 'page' : undefined}
              className={`rounded-md px-3 py-1.5 text-sm font-medium focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:outline-none ${
                tab === entry.key ? 'bg-primary-600 text-white' : 'text-neutral-600 hover:bg-neutral-50 hover:text-neutral-900'
              }`}
            >
              {entry.label}
              {count !== undefined && <span className="ml-1.5 text-xs opacity-75">{count}</span>}
            </button>
          )
        })}
      </div>

      <div className="mt-4">
        {error && (
          <ErrorState
            variant={messages.length > 0 ? 'inline' : 'block'}
            title="We could not load the messages"
            message={error}
            onRetry={refetch}
            className={messages.length > 0 ? 'mb-4' : ''}
          />
        )}

        {showSkeleton && (
          <div className="space-y-3">
            {Array.from({ length: 3 }).map((_, index) => (
              <Skeleton key={index} className="h-24 w-full rounded-lg" />
            ))}
          </div>
        )}

        {!showSkeleton && !error && messages.length === 0 && (
          <EmptyState
            title={tab === 'WAITING' ? 'Nobody is waiting' : 'Nothing here yet'}
            description={
              tab === 'WAITING'
                ? 'Every message has a reply. New ones show here, and on your phone once alerts are on.'
                : 'Messages land here as they move along.'
            }
          />
        )}

        {messages.length > 0 && (
          <div className="grid gap-4 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
            <ul className={`flex flex-col gap-2 transition-opacity ${loading ? 'opacity-60' : ''}`}>
              {messages.map((message) => {
                const waited = (now - new Date(message.createdAt).getTime()) / 60_000
                const late = message.status === 'WAITING' && waited > PROMISE_MINUTES
                const active = message.id === selected?.id
                return (
                  <li key={message.id}>
                    <button
                      type="button"
                      onClick={() => choose(message.id)}
                      aria-current={active || undefined}
                      className={`flex w-full flex-col gap-1 rounded-lg border bg-white px-4 py-3 text-left hover:border-primary-300 focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:outline-none ${
                        active ? 'border-primary-600 ring-1 ring-primary-600' : 'border-neutral-200'
                      }`}
                    >
                      <span className="flex items-baseline justify-between gap-3 text-sm">
                        <span className="truncate font-semibold text-neutral-900">
                          {message.companyName} · {message.senderName}
                        </span>
                        {message.status === 'WAITING' ? (
                          <span className={`shrink-0 tabular-nums ${late ? 'font-semibold text-danger-700' : 'text-neutral-600'}`}>
                            {formatWait(waited)}
                          </span>
                        ) : (
                          <span className="shrink-0 text-xs text-neutral-600">{STATUS_LABELS[message.status]}</span>
                        )}
                      </span>
                      <span className="text-xs text-neutral-600">
                        {[message.pageLabel, message.replyOn === 'WHATSAPP' ? 'reply on WhatsApp' : 'reply by email', message.hasPhoto ? '1 photo' : null]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                      <span className="line-clamp-2 text-sm text-neutral-700">{message.body}</span>
                    </button>
                  </li>
                )
              })}
            </ul>

            <div>
              {selected ? (
                <MessageDetail key={selected.id} message={selected} onChanged={changed} />
              ) : (
                <p className="rounded-lg border border-dashed border-neutral-300 px-4 py-8 text-center text-sm text-neutral-600">
                  Choose a message to read it and reply.
                </p>
              )}
            </div>
          </div>
        )}

        {data && data.totalPages > 1 && <Pagination page={page} totalPages={data.totalPages} onPageChange={setPage} className="mt-4" />}
      </div>
    </div>
  )
}

/** One message: what they wrote, where they were, and the reply in one tap. */
function MessageDetail({ message, onChanged }: { message: TeamMessage; onChanged: (message: TeamMessage) => void }) {
  const { showToast } = useToast()
  const [note, setNote] = useState(message.note ?? '')
  const [saving, setSaving] = useState<MessageStatus | 'NOTE' | null>(null)
  const [photo, setPhoto] = useState<string | null>(null)
  const [photoError, setPhotoError] = useState<string | null>(null)

  useEffect(() => () => (photo ? URL.revokeObjectURL(photo) : undefined), [photo])

  const firstName = /^[A-Za-z][A-Za-z'-]*$/.test(message.senderName.split(' ')[0]) ? message.senderName.split(' ')[0] : null
  const about = message.pageLabel ? ` about your message on ${message.pageLabel}` : ' about your message'
  const greeting = `Hi${firstName ? ` ${firstName}` : ''}, this is ${RESPONDER} from Procurepaddy${about}. `
  const replyHref =
    message.replyOn === 'WHATSAPP'
      ? whatsAppLink(message.replyTo, greeting)
      : `mailto:${message.replyTo}?subject=${encodeURIComponent('Your message to Procurepaddy')}&body=${encodeURIComponent(
          `${greeting}\n\nYou wrote: "${message.body}"\n\n`,
        )}`

  async function move(status: MessageStatus) {
    setSaving(status)
    try {
      onChanged(await messagesApi.update(message.id, { status }))
      showToast(status === 'WAITING' ? 'Back to waiting' : `Marked ${STATUS_LABELS[status].toLowerCase()}`, 'success')
    } catch (err) {
      showToast(isAppError(err) ? err.message : 'That didn’t save. Try again.', 'error')
    } finally {
      setSaving(null)
    }
  }

  async function saveNote() {
    setSaving('NOTE')
    try {
      onChanged(await messagesApi.update(message.id, { note }))
      showToast('Note saved', 'success')
    } catch (err) {
      showToast(isAppError(err) ? err.message : 'That didn’t save. Try again.', 'error')
    } finally {
      setSaving(null)
    }
  }

  async function showPhoto() {
    setPhotoError(null)
    try {
      setPhoto(await messagesApi.photoUrl(message.id))
    } catch {
      setPhotoError('The photo didn’t load. Try again.')
    }
  }

  const replyTo = message.replyOn === 'WHATSAPP' ? formatWhatsApp(message.replyTo) : message.replyTo

  return (
    <section aria-label={`Message from ${message.companyName}`} className="flex flex-col gap-4 rounded-lg border border-neutral-200 bg-white p-5">
      <div>
        <h2 className="text-lg font-semibold text-neutral-900">
          {message.senderName}, {message.companyName}
        </h2>
        <p className="text-sm text-neutral-600">
          Business ID {message.businessId} · {message.replyOn === 'WHATSAPP' ? 'WhatsApp' : 'Email'} {replyTo}
        </p>
      </div>

      <p className="rounded-lg border border-neutral-200 bg-neutral-50 p-4 text-[15px] whitespace-pre-line text-neutral-900">{message.body}</p>

      <dl className="grid grid-cols-1 gap-x-6 gap-y-1.5 text-sm text-neutral-700 sm:grid-cols-2">
        {message.pageLabel && <Fact label="Page" value={message.pageLabel} />}
        {message.branchName && <Fact label="Branch" value={message.branchName} />}
        {message.device && <Fact label="Device" value={message.device} />}
        <Fact label="Sent" value={formatDateTime(message.createdAt)} />
        {message.repliedAt && <Fact label="Replied" value={formatDateTime(message.repliedAt)} />}
      </dl>

      {message.hasPhoto &&
        (photo ? (
          <img src={photo} alt={`The photo ${message.senderName} sent`} className="max-h-96 w-auto self-start rounded-lg border border-neutral-200" />
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            <Button variant="secondary" onClick={() => void showPhoto()}>
              <ImageIcon className="h-4 w-4" aria-hidden="true" />
              Show the photo
            </Button>
            {photoError && <span className="text-sm text-danger-700">{photoError}</span>}
          </div>
        ))}

      <div className="flex flex-wrap gap-2">
        <a
          href={replyHref}
          target="_blank"
          rel="noreferrer"
          className={`inline-flex min-h-11 items-center gap-2 rounded-lg px-4 text-sm font-semibold text-white ${
            message.replyOn === 'WHATSAPP' ? 'bg-accent-700 hover:bg-accent-800' : 'bg-primary-600 hover:bg-primary-700'
          }`}
        >
          {message.replyOn === 'WHATSAPP' ? <MessageCircle className="h-4 w-4" aria-hidden="true" /> : <Mail className="h-4 w-4" aria-hidden="true" />}
          {message.replyOn === 'WHATSAPP' ? 'Reply on WhatsApp' : 'Reply by email'}
        </a>
        {message.clientId && (
          <Link
            to={`/admin/tenants/${message.clientId}`}
            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-neutral-300 px-4 text-sm font-semibold text-neutral-900 hover:bg-neutral-50"
          >
            <ExternalLink className="h-4 w-4" aria-hidden="true" />
            Open their company
          </Link>
        )}
      </div>
      <p className="-mt-2 text-xs text-neutral-600">
        Opens with “{greeting.trim()}” typed.{message.status === 'WAITING' && ' Once you’ve replied, mark it replied so the 2-hour clock stops.'}
      </p>

      <div className="flex flex-wrap gap-2">
        {message.status === 'WAITING' ? (
          <Button onClick={() => void move('REPLIED')} loading={saving === 'REPLIED'}>
            Mark replied
          </Button>
        ) : (
          <Button variant="secondary" onClick={() => void move('WAITING')} loading={saving === 'WAITING'}>
            Back to waiting
          </Button>
        )}
        {message.status !== 'IDEA' && (
          <Button variant="secondary" onClick={() => void move('IDEA')} loading={saving === 'IDEA'}>
            Mark as an idea
          </Button>
        )}
        {message.status !== 'DONE' && (
          <Button variant="secondary" onClick={() => void move('DONE')} loading={saving === 'DONE'}>
            Done
          </Button>
        )}
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor={`note-${message.id}`} className="text-sm font-semibold text-neutral-900">
          Team note (only the team sees this)
        </label>
        <textarea
          id={`note-${message.id}`}
          rows={2}
          value={note}
          onChange={(event) => setNote(event.target.value)}
          placeholder="e.g. Lekki price missing; product not marked for Lekki"
          className="w-full rounded-md border border-neutral-300 px-3 py-2 text-sm focus:border-primary-500 focus:ring-2 focus:ring-primary-100 focus:outline-none"
        />
        {note !== (message.note ?? '') && (
          <Button variant="secondary" onClick={() => void saveNote()} loading={saving === 'NOTE'} className="self-start">
            Save note
          </Button>
        )}
      </div>
    </section>
  )
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex gap-1.5">
      <dt className="font-semibold text-neutral-900">{label}</dt>
      <dd>· {value}</dd>
    </div>
  )
}

/** This phone's alerts: a notification the moment a customer writes (the app's own; no Slack or paid WhatsApp API). */
function PhoneAlerts() {
  const { showToast } = useToast()
  const [state, setState] = useState<TeamPushState | 'checking'>('checking')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let cancelled = false
    void teamPushState().then((next) => {
      if (!cancelled) setState(next)
    })
    return () => {
      cancelled = true
    }
  }, [])

  async function toggle() {
    setBusy(true)
    try {
      const next = state === 'on' ? await turnTeamPushOff() : await turnTeamPushOn()
      setState(next)
      if (next === 'on') {
        await sendTeamTestAlert()
        showToast('Alerts on for this phone. A test one is on its way.', 'success')
      } else if (next === 'blocked') {
        showToast('Notifications are blocked for this site. Allow them in the browser’s settings.', 'error')
      }
    } catch (err) {
      showToast(isAppError(err) ? err.message : 'That didn’t work. Try again.', 'error')
    } finally {
      setBusy(false)
    }
  }

  if (state === 'checking') return null
  if (state === 'unsupported' || state === 'home-screen') {
    return (
      <p className="max-w-56 self-center text-xs text-neutral-600">
        {state === 'home-screen'
          ? 'For alerts on this iPhone, add Procurepaddy to the Home Screen and open it from there.'
          : 'This browser can’t show alerts. Use Chrome on your phone.'}
      </p>
    )
  }
  return (
    <Button variant="secondary" onClick={() => void toggle()} loading={busy} aria-pressed={state === 'on'} disabled={state === 'blocked'}>
      {state === 'on' ? <Bell className="h-4 w-4" aria-hidden="true" /> : <BellOff className="h-4 w-4" aria-hidden="true" />}
      {state === 'on' ? 'Phone alerts on' : state === 'blocked' ? 'Alerts blocked' : 'Turn on phone alerts'}
    </Button>
  )
}
