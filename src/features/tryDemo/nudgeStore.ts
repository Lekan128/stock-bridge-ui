/** Where the card stands for one demo, kept on this browser so a reload ("Try it as") doesn't show it again. */
export interface NudgeState {
  firstAt: number
  done: number
  shown?: boolean
  closed?: boolean
}

export const NUDGE_EVENT = 'pp:demo-nudge'
const key = (clientId: string) => `pp.demoNudge.${clientId}`

export function readNudge(clientId: string): NudgeState {
  try {
    const raw = localStorage.getItem(key(clientId))
    if (raw) return JSON.parse(raw) as NudgeState
  } catch {
    // No storage: counted for this page only.
  }
  return { firstAt: Date.now(), done: 0 }
}

export function writeNudge(clientId: string, state: NudgeState) {
  try {
    localStorage.setItem(key(clientId), JSON.stringify(state))
  } catch {
    // As above.
  }
  window.dispatchEvent(new Event(NUDGE_EVENT))
}

/** The guide's list has ended with the same offer (version 5): the card isn't shown on top of it, now or later. */
export function settleDemoNudge(clientId: string) {
  const state = readNudge(clientId)
  if (!state.closed) writeNudge(clientId, { ...state, shown: true, closed: true })
}

