import { createContext, useContext } from 'react'

export interface TalkToUsValue {
  /** Opens the Talk to us sheet over the page. */
  open: () => void
  /**
   * A WhatsApp link with who, which company and this page already typed, plus what they were doing ("I searched for
   * 'split payment' and found nothing.").
   */
  whatsAppHref: (about?: string) => string
}

/** Only inside the workspace: elsewhere (the storefront, Super Admin) there is nobody signed in to a company. */
export const TalkToUsContext = createContext<TalkToUsValue | null>(null)

export function useTalkToUs(): TalkToUsValue | null {
  return useContext(TalkToUsContext)
}
