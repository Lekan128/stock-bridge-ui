export const TOUR_EVENT = 'pp:demo-tour'

/** Opens the guide's list from elsewhere (the demo bar's "Show me around"). */
export function openDemoTour() {
  window.dispatchEvent(new CustomEvent(TOUR_EVENT, { detail: 'open' }))
}
