import { Check } from 'lucide-react'
import type { UseFormRegisterReturn } from 'react-hook-form'
import { TextField } from '@/components/TextField'
import { InfoTipButton, InfoTipPanel, useInfoTip } from '@/components/InfoTip'
import type { UnitOption } from '@/features/products/types'
import { formatNumber, pluraliseUnitNoun, unitNoun } from '@/features/products/unitCopy'
import { keyOf, typedMoney, workedOut } from '@/features/products/sellIn'
import { formatMoney } from '@/features/selling/money'
import { currencySign } from '@/utils/money'

/** One set of branch prices (V107) as a column: whose it is, and its typed prices. */
export interface SellInBranchColumn {
  listId: string
  names: string
}

interface SellInPricesProps {
  /** Every unit of the product: its stock unit, its pack, its own units. */
  options: UnitOption[]
  /** The ones it is sold in, the one a sale opens in first. */
  sold: UnitOption[]
  /** The unit the main price is typed per. */
  mainKey: string
  stockUnitLabel: string
  readOnly: boolean
  onToggle: (option: UnitOption) => void
  onOpenIn: (option: UnitOption) => void
  /** One price: the main row is the form's own field, the others are typed here. */
  single?: {
    mainField: UseFormRegisterReturn
    mainText: string
    mainError?: string
    hint?: string
    texts: Record<string, string>
    onText: (key: string, value: string) => void
    /** What one stock unit costs, for "₦300 profit" under a price; null when unknown. */
    costPerStockUnit: number | null
  }
  /** Prices per branch: a column for each set of prices, a row for each unit. */
  branches?: {
    columns: SellInBranchColumn[]
    textAt: (listId: string, key: string) => string
    onTextAt: (listId: string, key: string, value: string) => void
  }
}

/**
 * "Sell in" on the Price step (SELL_IN_UNITS_PLAN.md, owner 2026-12-20): a chip for each of the product's units -
 * its stock unit, its pack and its own units - and a price box for each one it is sold in. A blank box is worked out
 * from the main price, and says so. The first row is what a sale opens in; any other can be moved there.
 */
export function SellInPrices({
  options,
  sold,
  mainKey,
  stockUnitLabel,
  readOnly,
  onToggle,
  onOpenIn,
  single,
  branches,
}: SellInPricesProps) {
  const tip = useInfoTip()
  const stockOption = options.find((option) => option.isStockUnit)
  const stockNoun = stockOption ? unitNoun(stockOption) : stockUnitLabel
  const word = (option: UnitOption) => (option.isStockUnit ? stockNoun : unitNoun(option))
  const chipLabel = (option: UnitOption) => (option.isStockUnit ? stockUnitLabel : option.label)
  const sizeLine = (option: UnitOption) =>
    option.isStockUnit
      ? 'What stock is kept in'
      : `1 ${unitNoun(option)} = ${formatNumber(option.factorToStockUnit)} ${pluraliseUnitNoun(stockNoun, option.factorToStockUnit)}`
  const main = options.find((option) => keyOf(option) === mainKey) ?? null
  /**
   * What a blank box is worked out from: the main price, else the first unit with a price - the one saving makes the
   * main price.
   */
  const basisOf = (textOf: (key: string) => string): { option: UnitOption; price: number } | null => {
    const mainPrice = typedMoney(textOf(mainKey))
    if (main && mainPrice != null) return { option: main, price: mainPrice }
    const first = sold.find((option) => typedMoney(textOf(keyOf(option))) != null)
    const price = first ? typedMoney(textOf(keyOf(first))) : null
    return first && price != null ? { option: first, price } : null
  }
  const guessFor = (option: UnitOption, textOf: (key: string) => string): number | null => {
    const basis = basisOf(textOf)
    if (!basis || basis.option === option || typedMoney(textOf(keyOf(option))) != null) return null
    return workedOut(basis.price, basis.option, option)
  }
  const onlyOne = sold.length === 1

  const tag = (option: UnitOption, index: number) =>
    index === 0 ? (
      <span className="inline-flex h-7 items-center whitespace-nowrap rounded-full bg-primary-50 px-2.5 text-xs font-medium text-primary-800">
        Till opens in this
      </span>
    ) : (
      <button
        type="button"
        onClick={() => onOpenIn(option)}
        className="inline-flex min-h-8 items-center whitespace-nowrap rounded px-1 text-xs font-medium text-primary-700 hover:underline"
      >
        Open till in this
      </button>
    )

  return (
    <div className="flex flex-col gap-4" data-sell-in>
      <div>
        <div className="flex items-center gap-1">
          <span className="text-sm font-medium text-neutral-800" id="sell-in-label">
            Sell in
          </span>
          <InfoTipButton tip={tip} label="About selling in other units" />
        </div>
        <InfoTipPanel tip={tip}>
          A sale only offers the units ticked here. A blank price is worked out from the main one: if a litre is 7,500,
          a 0.2 L portion is 1,500. Type a price to sell it for something else.
        </InfoTipPanel>
        <div role="group" aria-labelledby="sell-in-label" className="mt-1.5 flex flex-wrap gap-2">
          {options.map((option) => {
            const on = sold.includes(option)
            return (
              <button
                key={keyOf(option)}
                type="button"
                aria-pressed={on}
                disabled={readOnly || (on && onlyOne)}
                onClick={() => onToggle(option)}
                className={`inline-flex h-9 items-center gap-1 rounded-full border px-3 text-sm font-medium disabled:cursor-default ${
                  on
                    ? 'border-primary-600 bg-primary-50 text-primary-800'
                    : 'border-neutral-300 bg-white text-neutral-700 hover:border-primary-400'
                }`}
              >
                {on && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                {chipLabel(option)}
              </button>
            )
          })}
        </div>
        <p className="mt-1.5 text-xs text-neutral-500">
          Your own units and packs are all here. Add more on the Units step.
        </p>
      </div>

      {single && (
        <div>
          <p id="sell-in-prices-label" className="mb-2 text-sm font-medium text-neutral-800">
            Price for one ({currencySign()})
          </p>
          <ul className="flex flex-col gap-3" aria-labelledby="sell-in-prices-label">
            {sold.map((option, index) => {
              const textOf = (other: string) => (other === mainKey ? single.mainText : (single.texts[other] ?? ''))
              const basis = basisOf(textOf)
              const key = keyOf(option)
              const isMain = key === mainKey
              const text = isMain ? single.mainText : (single.texts[key] ?? '')
              const typed = typedMoney(text)
              const guess = guessFor(option, textOf)
              const profit =
                typed != null && single.costPerStockUnit != null
                  ? typed - single.costPerStockUnit * option.factorToStockUnit
                  : null
              const hint =
                profit == null
                  ? isMain && guess == null
                    ? single.hint
                    : guess != null && basis
                      ? `Blank: worked out from the ${word(basis.option)} price.`
                      : undefined
                  : profit >= 0
                    ? `${formatMoney(profit)} profit a ${word(option)}`
                    : `${formatMoney(-profit)} less than you pay`
              const label = `${currencySign()} per ${word(option)}`
              return (
                <li key={key} className="grid grid-cols-[1fr_auto] items-start gap-x-3 gap-y-1.5 sm:grid-cols-[10rem_minmax(0,20rem)_auto]">
                  <div className="sm:pt-2">
                    <span className="block text-sm font-medium text-neutral-900">{chipLabel(option)}</span>
                    <span className="block text-xs text-neutral-500">{sizeLine(option)}</span>
                  </div>
                  {/* On a phone the tag sits beside the unit's name; wider, it follows the box. */}
                  <div className="justify-self-end sm:order-last sm:justify-self-start sm:pt-1.5">
                    {sold.length > 1 && tag(option, index)}
                  </div>
                  <div className="col-span-2 sm:col-span-1">
                    {isMain ? (
                      <TextField
                        label={label}
                        hideLabel

                        inputMode="decimal"
                        readOnly={readOnly}
                        placeholder={guess != null ? formatNumber(guess) : undefined}
                        hint={hint}
                        error={single.mainError}
                        {...single.mainField}
                      />
                    ) : (
                      <TextField
                        id={`unit-price-${key}`}
                        label={label}
                        hideLabel

                        inputMode="decimal"
                        readOnly={readOnly}
                        placeholder={guess != null ? formatNumber(guess) : undefined}
                        hint={hint}
                        value={text}
                        onChange={(event) => single.onText(key, event.target.value)}
                      />
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        </div>
      )}

      {branches && (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[20rem] border-separate border-spacing-y-2 text-sm">
            <thead>
              <tr>
                <th scope="col" className="pr-3 text-left text-xs font-medium text-neutral-500">
                  Unit
                </th>
                {branches.columns.map((column) => (
                  <th key={column.listId} scope="col" className="px-1 text-left text-xs font-medium text-neutral-500">
                    At {column.names} ({currencySign()})
                  </th>
                ))}
                <th aria-hidden="true" />
              </tr>
            </thead>
            <tbody>
              {sold.map((option, index) => {
                const key = keyOf(option)
                return (
                  <tr key={key}>
                    <th scope="row" className="pr-3 text-left align-top font-normal">
                      <span className="block font-medium text-neutral-900">{chipLabel(option)}</span>
                      <span className="block text-xs text-neutral-500">{sizeLine(option)}</span>
                    </th>
                    {branches.columns.map((column) => {
                      const guess =
                        key === mainKey
                          ? null
                          : workedOut(typedMoney(branches.textAt(column.listId, mainKey)), main, option)
                      return (
                        <td key={column.listId} className="px-1 align-top">
                          <TextField
                            id={`branch-unit-price-${column.listId}-${key}`}
                            label={`${currencySign()} per ${word(option)} at ${column.names}`}
                            hideLabel
                            inputMode="decimal"
                            readOnly={readOnly}
                            placeholder={guess != null ? formatNumber(guess) : undefined}
                            value={branches.textAt(column.listId, key)}
                            onChange={(event) => branches.onTextAt(column.listId, key, event.target.value)}
                          />
                        </td>
                      )
                    })}
                    <td className="pl-1 align-top pt-1">{sold.length > 1 && tag(option, index)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          <p className="text-xs text-neutral-500">
            A blank box is worked out from the {main ? word(main) : 'main'} price there. Branches that share their
            prices share a column.
          </p>
        </div>
      )}
    </div>
  )
}
