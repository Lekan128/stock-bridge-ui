import { ChevronRight, Search } from 'lucide-react'
import { Link } from 'react-router-dom'

/**
 * Under a page's own box when it finds nothing: "Look everywhere for “mama”" opens Search with it typed
 * (SEARCH_PLAN.md §1). People who search the wrong page don't give up there, and no page needs a second box.
 * One part, so every page says it the same way.
 */
export function LookEverywhere({ query }: { query: string }) {
  const typed = query.trim()
  if (!typed) return null
  return (
    <Link
      to={`/app/search?q=${encodeURIComponent(typed)}`}
      className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-primary-700 hover:underline"
    >
      <Search className="h-4 w-4" aria-hidden="true" />
      Look everywhere for “{typed}”
      <ChevronRight className="h-4 w-4" aria-hidden="true" />
    </Link>
  )
}
