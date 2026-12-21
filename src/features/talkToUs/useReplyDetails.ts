import { useAuth } from '@/auth/useAuth'
import { useApiQuery } from '@/data/useApiQuery'
import { talkToUsApi, type ReplyDetails } from '@/features/talkToUs/talkToUsApi'

export const REPLY_DETAILS_KEY = ['talk-to-us', 'reply-details'] as const

/** Who is signed in, for the first line of a WhatsApp chat and the "Reply to me on" boxes. Read once, kept a while. */
export function useReplyDetails() {
  const { user } = useAuth()
  return useApiQuery<ReplyDetails>({
    queryKey: REPLY_DETAILS_KEY,
    queryFn: talkToUsApi.replyDetails,
    fallbackError: "Couldn't load your details.",
    enabled: user?.type === 'tenant',
    staleTime: 10 * 60_000,
  })
}
