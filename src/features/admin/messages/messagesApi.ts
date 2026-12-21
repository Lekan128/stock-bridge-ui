import { superAdminApi } from '@/api/superAdminClient'
import type { PageResponse } from '@/features/products/types'

/** WAITING until somebody replies; the first move out of it stops the 2-hour clock (contact_messages, V124). */
export type MessageStatus = 'WAITING' | 'REPLIED' | 'DONE' | 'IDEA'

export interface TeamMessage {
  id: string
  /** Absent once a visitor's demo company is gone; the name and Business ID stay. */
  clientId?: string
  companyName: string
  businessId: string
  senderName: string
  body: string
  pageLabel?: string
  pagePath?: string
  branchName?: string
  device?: string
  replyOn: 'WHATSAPP' | 'EMAIL'
  /** +234 form, or an email address. */
  replyTo: string
  hasPhoto: boolean
  photoName?: string
  status: MessageStatus
  note?: string
  repliedAt?: string
  createdAt: string
}

export interface MessageCounts {
  waiting: number
  replied: number
  done: number
  ideas: number
  all: number
  /** Over the last 30 days; absent until something has been replied to. */
  medianMinutesToReply?: number
  percentWithinPromise?: number
}

export const messagesApi = {
  list: (params: { tab?: MessageStatus; page?: number; size?: number }) =>
    superAdminApi.get<PageResponse<TeamMessage>>('/api/superadmin/messages', { params }).then((r) => r.data),
  counts: () => superAdminApi.get<MessageCounts>('/api/superadmin/messages/counts').then((r) => r.data),
  /** `note` replaces the note when given; blank clears it. */
  update: (id: string, payload: { status?: MessageStatus; note?: string }) =>
    superAdminApi.patch<TeamMessage>(`/api/superadmin/messages/${id}`, payload).then((r) => r.data),
  /** The photo, as a link this page can show (it needs the team's sign-in, so not a plain <img src>). */
  photoUrl: (id: string) =>
    superAdminApi.get<Blob>(`/api/superadmin/messages/${id}/photo`, { responseType: 'blob' }).then((r) => URL.createObjectURL(r.data)),
}
