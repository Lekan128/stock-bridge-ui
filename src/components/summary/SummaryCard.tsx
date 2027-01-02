import { useId, type ReactNode } from 'react'
import { Link } from 'react-router-dom'

/** One card of the dashboard, or of a page's breakdown: what it is, where to see more, the figures. */
export function SummaryCard({ title, link, aside, children }: { title: string; link?: { to: string; label: string } | null; aside?: ReactNode; children: ReactNode }) {
  const id = useId()
  return (
    <section aria-labelledby={id} className="rounded-lg border border-neutral-200 bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <h2 id={id} className="text-base font-semibold text-neutral-900">
          {title}
        </h2>
        {aside}
        {link && <CardLink {...link} />}
      </div>
      <div className="mt-3">{children}</div>
    </section>
  )
}

export function CardLink({ to, label }: { to: string; label: string }) {
  return (
    <Link
      to={to}
      className="-my-2 inline-flex min-h-9 items-center rounded-sm text-sm font-medium text-primary-700 hover:underline focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:outline-none"
    >
      {label}
    </Link>
  )
}
