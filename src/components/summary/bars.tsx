import type { ReactNode } from 'react'

/** Names with a bar each, longest first: what sold, what was used, where money went. */
export function RankedBars({ rows, bar = 'bg-primary-600' }: { rows: { key: string; label: ReactNode; value: number; text: string }[]; bar?: string }) {
  const most = Math.max(0, ...rows.map((row) => row.value))
  return (
    <ul className="flex flex-col gap-3">
      {rows.map((row) => (
        <li key={row.key}>
          <div className="flex justify-between gap-3 text-sm text-neutral-900">
            <span className="min-w-0 truncate">{row.label}</span>
            <span className="shrink-0 tabular-nums">{row.text}</span>
          </div>
          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-neutral-100" aria-hidden="true">
            <div className={`h-full rounded-full ${bar}`} style={{ width: `${most > 0 ? Math.max(0, Math.min(100, (row.value / most) * 100)) : 0}%` }} />
          </div>
        </li>
      ))}
    </ul>
  )
}

export interface Part {
  key: string
  label: ReactNode
  value: number
  text: string
  /** A background class: the same part is always the same colour. */
  color: string
  strong?: boolean
}

/** One whole split into its parts, drawn only: the names and amounts are beside it. */
export function PartsBar({ parts, className = 'h-3' }: { parts: Pick<Part, 'key' | 'value' | 'color'>[]; className?: string }) {
  const shown = parts.filter((part) => part.value > 0)
  if (shown.length === 0) return null
  return (
    <div className={`flex w-full gap-0.5 overflow-hidden rounded-full ${className}`} aria-hidden="true">
      {shown.map((part) => (
        <div key={part.key} className={`min-w-1 ${part.color}`} style={{ flex: `${part.value} 1 0` }} />
      ))}
    </div>
  )
}

export function PartsList({ parts }: { parts: Part[] }) {
  return (
    <dl className="flex flex-col gap-2 text-sm">
      {parts.map((part) => (
        <div key={part.key} className="flex items-center justify-between gap-3">
          <dt className="flex min-w-0 items-center gap-2 text-neutral-800">
            <span className={`h-2.5 w-2.5 shrink-0 rounded-sm ${part.color}`} aria-hidden="true" />
            {part.label}
          </dt>
          <dd className={`shrink-0 text-neutral-900 tabular-nums ${part.strong ? 'font-semibold' : ''}`}>{part.text}</dd>
        </div>
      ))}
    </dl>
  )
}
