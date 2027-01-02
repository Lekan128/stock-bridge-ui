import { useState, type ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'
import { useMediaQuery } from '@/hooks/useMediaQuery'

/**
 * The cards that explain a page's figures. Beside the list on a wide screen and above it on a middling one; on a phone
 * only, folded under one line so the list starts on the first screen (owner, 2027-01-01). Closed means not drawn, so
 * nothing is asked for that isn't shown.
 */
export function WithBreakdown({ breakdown, children }: { breakdown: ReactNode | null; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const isPhone = useMediaQuery('(max-width: 767px)')
  if (!breakdown) return <div className="flex min-w-0 flex-col gap-4">{children}</div>
  return (
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] xl:gap-5">
      <div className="min-w-0 xl:order-2" data-breakdown>
        {isPhone && (
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpen((was) => !was)}
            className="-my-1 inline-flex min-h-11 items-center gap-1.5 rounded-sm text-sm font-medium text-primary-700 focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:outline-none"
          >
            {open ? 'Hide the breakdown' : 'See the breakdown'}
            <ChevronDown className={`h-4 w-4 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
          </button>
        )}
        {(!isPhone || open) && <div className="grid items-start gap-3 max-md:mt-2 md:grid-cols-2 md:gap-5 xl:grid-cols-1">{breakdown}</div>}
      </div>
      <div className="flex min-w-0 flex-col gap-4 xl:order-1">{children}</div>
    </div>
  )
}
