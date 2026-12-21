import { formatNumber } from '@/features/products/unitCopy'

/** A meal a side can go with: a line of the sale or bill, sent already or not. */
export interface Meal {
  key: string
  name: string
  /** A new line of several: choosing it makes one of them its own plate. */
  quantity: number
  sent: boolean
  note?: string
  /** The add-ons already with it: what tells two plates of the same apart (owner, 2026-12-21: "1st, 2nd" confused). */
  withs?: string[]
}

/**
 * "Banana chips goes with" (V99; on the counter too, V109): each plate in the sale or on the bill, or "On its own".
 * Shown in place of the product buttons, never a popup. Each plate says what is with it already ("with chips", "nothing
 * with it yet"); a line of several is one button, "one of 2", and choosing it makes one of them its own plate.
 */
export function SidePicker({ side, meals, onPick, onBack }: { side: string; meals: Meal[]; onPick: (meal: Meal | null) => void; onBack: () => void }) {
  const named = new Map<string, number>()
  for (const meal of meals) named.set(meal.name, (named.get(meal.name) ?? 0) + 1)
  const describe = (meal: Meal) => {
    const many = (named.get(meal.name) ?? 1) > 1 || meal.quantity > 1
    const withs = meal.withs ?? []
    return [
      meal.quantity > 1 ? `one of ${formatNumber(meal.quantity)}` : null,
      withs.length > 0 ? `with ${withs.join(', ')}` : many ? 'nothing with it yet' : null,
      meal.note,
      meal.sent ? 'sent' : null,
    ]
      .filter(Boolean)
      .join(' · ')
  }
  // Two plates that still read the same: the one added later says so.
  const said = new Map<string, number>()
  return (
    <div className="flex flex-col gap-2 rounded-xl border-2 border-primary-600 bg-primary-50 p-3" role="group" aria-label={`${side} goes with`}>
      <div className="flex items-baseline justify-between gap-3">
        <p className="font-semibold text-neutral-900">{side} goes with</p>
        <button type="button" onClick={onBack} className="text-sm font-semibold text-primary-700 hover:underline">
          Back
        </button>
      </div>
      {meals.map((meal) => {
        const detail = describe(meal)
        const same = `${meal.name}|${detail}`
        const before = said.get(same) ?? 0
        said.set(same, before + 1)
        const extra = before > 0 ? [detail, 'added later'].filter(Boolean).join(' · ') : detail
        return (
          <button
            key={meal.key}
            type="button"
            onClick={() => onPick(meal)}
            className="flex min-h-12 items-center justify-between gap-3 rounded-lg border border-neutral-200 bg-white px-3 text-left text-sm font-semibold text-neutral-900 hover:border-primary-600"
          >
            <span>{meal.name}</span>
            <span className="text-right text-xs font-normal text-neutral-500">{extra}</span>
          </button>
        )
      })}
      <button
        type="button"
        onClick={() => onPick(null)}
        className="flex min-h-12 items-center justify-between gap-3 rounded-lg border border-dashed border-neutral-300 bg-white px-3 text-left text-sm text-neutral-600"
      >
        <span>On its own</span>
        <span className="text-xs">an add-on sold by itself</span>
      </button>
    </div>
  )
}
