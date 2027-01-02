import type { ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'

export interface SmallSelectProps {
  id?: string
  /** What it chooses; only heard, since the choice shown says it ("Any supplier"). */
  label: string
  value: string
  onChange: (value: string) => void
  children: ReactNode
}

/** A small choice in a row of filters (owner, 2027-01-01): the app's own look, only as wide as its words. */
export function SmallSelect({ id, label, value, onChange, children }: SmallSelectProps) {
  return (
    <span className="relative inline-flex max-w-full min-w-0">
      <select
        id={id}
        aria-label={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-9 max-w-full min-w-0 cursor-pointer appearance-none truncate rounded-md border border-neutral-200 bg-white pr-8 pl-2.5 text-[13px] font-medium text-neutral-700 [field-sizing:content] hover:bg-neutral-50 focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:outline-none"
      >
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute top-1/2 right-2.5 h-4 w-4 -translate-y-1/2 text-neutral-500" aria-hidden="true" />
    </span>
  )
}
