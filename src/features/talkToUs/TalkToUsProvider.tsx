import { useCallback, useMemo, useState, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import { useAuth } from '@/auth/useAuth'
import { TalkToUsContext, type TalkToUsValue } from '@/features/talkToUs/TalkToUsContext'
import { TalkToUsSheet } from '@/features/talkToUs/TalkToUsSheet'
import { pageLabelFor, whatsAppHref, TALK_TO_US_PATH, type Whereabouts } from '@/features/talkToUs/talkToUs'
import { useReplyDetails } from '@/features/talkToUs/useReplyDetails'
import { displayUsername } from '@/utils/whatsappNumber'

/**
 * Talk to us from every page of the workspace: the menu's item opens the sheet, and Search and error messages offer
 * WhatsApp with what happened already typed. The page they're on goes with it, so nobody has to explain where they
 * were.
 */
export function TalkToUsProvider({ children }: { children: ReactNode }) {
  const { user, client } = useAuth()
  const { pathname } = useLocation()
  const { data: details } = useReplyDetails()
  const [open, setOpen] = useState(false)

  const name = details?.firstName?.trim() || (user ? displayUsername(user.username) : 'a customer')
  const companyName = client?.name ?? client?.identifier ?? ''
  const businessId = client?.identifier ?? ''
  const where: Whereabouts | undefined = pathname === TALK_TO_US_PATH ? undefined : { label: pageLabelFor(pathname), path: pathname }

  const href = useCallback(
    (about?: string) => whatsAppHref({ name, companyName, businessId, where, about }),
    // where is rebuilt each render from pathname, which is what it depends on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [name, companyName, businessId, pathname],
  )
  const value = useMemo<TalkToUsValue>(() => ({ open: () => setOpen(true), whatsAppHref: href }), [href])

  return (
    <TalkToUsContext.Provider value={value}>
      {children}
      <TalkToUsSheet open={open} onClose={() => setOpen(false)} whatsAppHref={href()} where={where} />
    </TalkToUsContext.Provider>
  )
}
