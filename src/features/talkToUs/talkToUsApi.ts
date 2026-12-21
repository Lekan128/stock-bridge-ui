import { api } from '@/api/client'

/** Where a reply can reach the person signed in, as far as the app knows. Absent fields are unknown. */
export interface ReplyDetails {
  firstName?: string
  /** +234 form. */
  whatsapp?: string
  email?: string
}

export type ReplyOn = 'WHATSAPP' | 'EMAIL'

export interface NewMessage {
  message: string
  replyOn: ReplyOn
  replyTo: string
  pageLabel?: string
  pagePath?: string
  branchName?: string
  /** Shrunk first (shrinkPhoto): a screenshot doesn't need 12 megapixels on a data plan. */
  photo?: { blob: Blob; fileName: string } | null
}

export interface MessageSent {
  id: string
  replyOn: ReplyOn
  /** As the team will use it: a WhatsApp number in +234 form, or an email address. */
  replyTo: string
  createdAt: string
}

export const talkToUsApi = {
  replyDetails: () => api.get<ReplyDetails>('/api/talk-to-us').then((r) => r.data),
  send: (message: NewMessage) => {
    const form = new FormData()
    form.append('message', message.message)
    form.append('replyOn', message.replyOn)
    form.append('replyTo', message.replyTo)
    if (message.pageLabel) form.append('pageLabel', message.pageLabel)
    if (message.pagePath) form.append('pagePath', message.pagePath)
    if (message.branchName) form.append('branchName', message.branchName)
    if (message.photo) form.append('photo', message.photo.blob, message.photo.fileName)
    return api.post<MessageSent>('/api/talk-to-us', form).then((r) => r.data)
  },
}
