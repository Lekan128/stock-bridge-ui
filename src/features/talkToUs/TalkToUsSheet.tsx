import { Lock, MessageCircle, Phone } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Sheet } from '@/components/Sheet'
import {
  CALL_LINK,
  CALL_NUMBER,
  REPLY_PROMISE,
  RESPONDER,
  TALK_TO_US_PATH,
  type Whereabouts,
} from '@/features/talkToUs/talkToUs'

interface TalkToUsSheetProps {
  open: boolean
  onClose: () => void
  whatsAppHref: string
  /** The page it was opened on, carried to "Write to us" so the message says where they were. */
  where?: Whereabouts
}

/**
 * The Talk to us sheet (mock-up AWty6EejKjxNyxiDBYBqLZ, owner 2026-12-21): WhatsApp is the big green button, because
 * that's where Olalekan replies fastest; a call if the reply is late; writing in the app is a small link for people who
 * can't use WhatsApp. A bottom sheet on a phone, a side panel on a laptop: never a box in the middle.
 */
export function TalkToUsSheet({ open, onClose, whatsAppHref, where }: TalkToUsSheetProps) {
  return (
    <Sheet open={open} onClose={onClose} title="Talk to us" subtitle="Questions, problems or ideas. We read every one." size="sm">
      <div className="flex flex-col gap-4 pb-[env(safe-area-inset-bottom)]">
        <div className="flex items-center gap-3 rounded-xl border border-accent-200 bg-accent-50 p-3">
          <span
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary-100 text-lg font-bold text-primary-700"
            aria-hidden="true"
          >
            {RESPONDER[0]}
          </span>
          <p className="text-sm text-neutral-700 sm:text-[15px]">
            <strong className="font-semibold text-neutral-900">{RESPONDER}</strong> replies on WhatsApp {REPLY_PROMISE}. Text or
            voice notes, whichever is easier.
          </p>
        </div>

        <div className="flex flex-col gap-1.5">
          <a
            href={whatsAppHref}
            target="_blank"
            rel="noreferrer"
            onClick={onClose}
            className="flex min-h-14 items-center justify-center gap-2.5 rounded-xl bg-accent-700 px-4 text-lg font-bold text-white hover:bg-accent-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-700 focus-visible:ring-offset-2"
          >
            <MessageCircle className="h-6 w-6" aria-hidden="true" />
            WhatsApp us
          </a>
          <p className="text-center text-xs text-neutral-600">Opens WhatsApp with your company and this page typed in</p>
        </div>

        <p className="flex items-start gap-2 text-sm text-neutral-700">
          <Phone className="mt-0.5 h-4 w-4 shrink-0 text-neutral-500" aria-hidden="true" />
          <span>
            No reply after 2 hours? Call{' '}
            <a href={CALL_LINK} className="font-semibold whitespace-nowrap text-primary-600 hover:underline">
              {CALL_NUMBER}
            </a>
          </span>
        </p>

        <Link
          to={TALK_TO_US_PATH}
          state={where ? { from: where } : undefined}
          onClick={onClose}
          className="inline-flex min-h-11 items-center self-center text-sm text-neutral-600 underline hover:text-neutral-900"
        >
          Can’t use WhatsApp? Write to us here
        </Link>

        <div className="flex flex-col gap-1.5 border-t border-neutral-200 pt-3 text-xs text-neutral-600">
          <p className="flex items-start gap-2">
            <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            We never ask for your password or the code we text you.
          </p>
          <p className="pl-5.5">This goes to the Procurepaddy team, not to your boss.</p>
        </div>
      </div>
    </Sheet>
  )
}
