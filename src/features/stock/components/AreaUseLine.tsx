import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { Link } from 'react-router-dom'
import { api } from '@/api/client'
import { useApiQuery } from '@/data/useApiQuery'
import { toApiDateTime, type DateRange } from '@/components/analytics/dateRange'
import { formatMoney } from '@/features/selling/money'
import { formatNumber } from '@/features/products/unitCopy'

interface AreaUseIngredient {
  productId: string
  name: string
  stockUnit?: string
  cameIn: number
  platesTook: number
  platesTookCost?: number
  counted: boolean
  usedOnTop?: number
  usedOnTopCost?: number
  left: number
  /** What was sold that used it, most first (two at most), and how many more. */
  soldItems?: { name: string; quantity: number }[]
  moreSoldItems?: number
}

/** "(4 Jollof rice & chicken, 2 Fried rice)" - where "Sales used" came from. */
function soldText(line: AreaUseIngredient): string {
  const items = line.soldItems ?? []
  if (items.length === 0) return ''
  const named = items.map((item) => `${formatNumber(item.quantity)} ${item.name}`).join(', ')
  return ` (${named}${line.moreSoldItems ? ` and ${line.moreSoldItems} more` : ''})`
}

interface AreaUse {
  areaId: string
  areaName?: string
  ingredients: AreaUseIngredient[]
  platesTookCost?: number
  counted: boolean
  usedOnTopCost?: number
  lastCountedAt?: string
}

const PERIOD_WORDS: Partial<Record<DateRange['preset'], string>> = {
  today: 'today',
  thisWeek: 'this week',
  thisMonth: 'this month',
  lastMonth: 'last month',
  thisQuarter: 'this quarter',
}

const UNIT_WORDS: Record<string, string> = { KG: 'kg', G: 'g', LITER: 'L', LITRE: 'L', ML: 'ml', CL: 'cl', PIECE: '' }
const amount = (value: number, unit?: string) => {
  const word = unit ? (UNIT_WORDS[unit] ?? unit.toLowerCase()) : ''
  return `${formatNumber(value)}${word ? ` ${word}` : ''}`
}

/**
 * "Kitchen this month" on Stock movements (selling till Step 6; owner, 2026-11-17): one line, closed until tapped,
 * for an area that makes what is sold - what the plates took of its ingredients and, once counted, what was used on
 * top. Follows the page's period. Nothing at all where the plates took nothing (the page is as before).
 */
export function AreaUseLine({ branchId, areaId, range, rangeLabel, seesMoney }: { branchId: string; areaId: string; range: DateRange; rangeLabel: string; seesMoney: boolean }) {
  const [open, setOpen] = useState(false)
  const from = toApiDateTime(range.from)
  const to = toApiDateTime(range.to)
  const query = useApiQuery<AreaUse>({
    queryKey: ['area-use', branchId, areaId, from, to],
    queryFn: () =>
      api.get<AreaUse>('/api/stock/movements/area-use', { params: { branchId, areaId, from, to } }).then((r) => r.data),
    fallbackError: "Couldn't load what the area used.",
  })
  const use = query.data
  if (!use || use.ingredients.length === 0) return null
  const period = PERIOD_WORDS[range.preset] ?? rangeLabel
  const title = `${use.areaName ?? 'This area'} ${period}`
  // Said the way it happened (owner, 2026-11-17): "Sales used", and what the count found against it.
  const summary = use.counted
    ? use.usedOnTopCost != null
      ? use.usedOnTopCost > 0
        ? `Count found ${formatMoney(use.usedOnTopCost)} more used than sales`
        : 'Count matched sales'
      : seesMoney
        ? 'Counted · some ingredients have no cost'
        : 'Counted'
    : `Sales used ${use.platesTookCost != null ? `${formatMoney(use.platesTookCost)} of ingredients` : 'its ingredients'} · not counted yet`

  // A phone has less room (owner, 2026-11-17: "the words are getting too much"): the same, in fewer words.
  const shortSummary = use.counted
    ? use.usedOnTopCost != null
      ? use.usedOnTopCost > 0
        ? `${formatMoney(use.usedOnTopCost)} more used than sales`
        : 'Count matched sales'
      : 'Counted'
    : `Sales used ${use.platesTookCost != null ? formatMoney(use.platesTookCost) : 'ingredients'} · not counted`

  return (
    <section aria-label={title} className="overflow-hidden rounded-lg border border-neutral-200 bg-white" data-area-use>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-neutral-50"
      >
        <span className="min-w-0 text-sm">
          <span className="block font-semibold text-neutral-900 md:inline">{title}</span>
          <span className="hidden text-neutral-500 md:inline"> · </span>
          <span className={`block md:inline ${use.counted && (use.usedOnTopCost ?? 0) > 0 ? 'font-medium text-warning-700' : 'text-neutral-600'}`}>
            <span className="md:hidden">{shortSummary}</span>
            <span className="hidden md:inline">{summary}</span>
          </span>
        </span>
        <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-sm font-semibold text-primary-700">
          {open ? 'Hide' : 'See'}
          <ChevronDown className={`h-4 w-4 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
        </span>
      </button>

      {open && (
        <div className="border-t border-neutral-200">
          {/* A phone: a small grid - the column names once, figures only. Tapping an ingredient opens it; its own
              movements say what was sold. */}
          <table className="w-full text-sm tabular-nums md:hidden">
            <thead className="text-xs text-neutral-500">
              <tr>
                <th scope="col" className="px-4 py-2 text-left font-medium">
                  <span className="sr-only">Ingredient</span>
                </th>
                <th scope="col" className="px-2 py-2 text-right font-medium">In</th>
                <th scope="col" className="px-2 py-2 text-right font-medium">Sales used</th>
                {use.counted && <th scope="col" className="px-2 py-2 text-right font-medium">Count</th>}
                <th scope="col" className="py-2 pl-2 pr-4 text-right font-medium">Left</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {use.ingredients.map((line) => (
                <tr key={line.productId}>
                  <th scope="row" className="max-w-[7rem] truncate px-4 py-2 text-left font-medium text-neutral-900">
                    <Link to={`/app/products/${line.productId}`} className="hover:underline">
                      {line.name}
                    </Link>
                  </th>
                  <td className="whitespace-nowrap px-2 py-2 text-right text-neutral-700">{amount(line.cameIn, line.stockUnit)}</td>
                  <td className="whitespace-nowrap px-2 py-2 text-right text-neutral-700">{amount(line.platesTook, line.stockUnit)}</td>
                  {use.counted && (
                    <td className="whitespace-nowrap px-2 py-2 text-right">
                      <CountCell line={line} />
                    </td>
                  )}
                  <td className="whitespace-nowrap py-2 pl-2 pr-4 text-right text-neutral-900">{amount(line.left, line.stockUnit)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {/* A laptop: one table. */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-sm tabular-nums">
              <thead className="bg-neutral-50 text-left text-xs uppercase tracking-wide text-neutral-500">
                <tr>
                  <th scope="col" className="px-4 py-2 font-medium">Ingredient</th>
                  <th scope="col" className="px-4 py-2 text-right font-medium">Came in</th>
                  <th scope="col" className="px-4 py-2 text-right font-medium">Sales used</th>
                  <th scope="col" className="px-4 py-2 text-right font-medium">Count found</th>
                  <th scope="col" className="px-4 py-2 text-right font-medium">Left now</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100">
                {use.ingredients.map((line) => (
                  <tr key={line.productId}>
                    <td className="px-4 py-2.5 font-medium text-neutral-900">{line.name}</td>
                    <td className="px-4 py-2.5 text-right">{amount(line.cameIn, line.stockUnit)}</td>
                    <td className="px-4 py-2.5 text-right">
                      {amount(line.platesTook, line.stockUnit)}
                      <span className="block text-xs text-neutral-500">
                        {[line.platesTookCost != null ? formatMoney(line.platesTookCost) : null, soldText(line).trim().replace(/^\(|\)$/g, '') || null]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <OnTop line={line} withCost />
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      {amount(line.left, line.stockUnit)}
                      {!line.counted && <span className="block text-xs text-neutral-500">should be</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="border-t border-neutral-100 bg-neutral-50 px-4 py-2 text-xs text-neutral-600">
            <span className="md:hidden">
              {use.counted ? 'Count: what a count found used beyond sales.' : `Count the ${use.areaName ?? 'area'} to compare.`}
            </span>
            <span className="hidden md:inline">
              {use.counted
                ? '"More used" is what a count found gone beyond what sales used.'
                : `Count the ${use.areaName ?? 'area'} to see whether it used more than sales did.`}
            </span>
          </p>
        </div>
      )}
    </section>
  )
}

/** A phone's Count cell: "+0.5 kg" more used, ✓ matched, "−0.3 kg" more than expected, "—" not counted. */
function CountCell({ line }: { line: AreaUseIngredient }) {
  if (!line.counted || line.usedOnTop == null) return <span className="text-neutral-400">—</span>
  if (line.usedOnTop === 0) return <span className="font-semibold text-accent-700" aria-label="Matched sales">✓</span>
  if (line.usedOnTop < 0) return <span className="text-neutral-700">−{amount(-line.usedOnTop, line.stockUnit)}</span>
  return <span className="font-semibold text-warning-700">+{amount(line.usedOnTop, line.stockUnit)}</span>
}

function OnTop({ line, withCost = false }: { line: AreaUseIngredient; withCost?: boolean }) {
  if (!line.counted || line.usedOnTop == null) return <span className="text-xs font-normal text-neutral-500">Not counted yet</span>
  if (line.usedOnTop === 0) return <span className="font-medium text-accent-700">Matched sales</span>
  // The count found more there than sales left: said plainly, not as a gain.
  if (line.usedOnTop < 0) return <span className="font-medium text-neutral-700">{amount(-line.usedOnTop, line.stockUnit)} more than expected</span>
  return (
    <span className="font-semibold text-warning-700">
      {amount(line.usedOnTop, line.stockUnit)} more used
      {line.usedOnTopCost != null && (withCost ? <span className="block text-xs font-normal">{formatMoney(line.usedOnTopCost)}</span> : ` · ${formatMoney(line.usedOnTopCost)}`)}
    </span>
  )
}
