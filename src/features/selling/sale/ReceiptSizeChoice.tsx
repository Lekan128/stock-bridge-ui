import type { ReceiptSize } from '@/features/selling/types'
import { RECEIPT_SIZES } from '@/features/selling/sale/receiptSize'

const PAPER: Record<ReceiptSize, string> = { ROLL_58: 'h-9 w-4', ROLL_80: 'h-9 w-6', A4: 'h-10 w-8' }

/** The three papers, each drawn to its own width: tap one. */
export function ReceiptSizeChoice({
  value,
  disabled,
  onChange,
  label,
}: {
  value: ReceiptSize
  disabled?: boolean
  onChange: (size: ReceiptSize) => void
  label: string
}) {
  return (
    <div role="radiogroup" aria-label={label} className="grid grid-cols-1 gap-2 sm:grid-cols-3">
      {RECEIPT_SIZES.map((size) => {
        const on = size.value === value
        return (
          <button
            key={size.value}
            type="button"
            role="radio"
            aria-checked={on}
            disabled={disabled}
            onClick={() => onChange(size.value)}
            data-receipt-size={size.value}
            className={`flex min-h-14 items-center gap-3 rounded-lg border px-3 py-2 text-left focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:outline-none disabled:opacity-60 ${
              on ? 'border-primary-600 bg-primary-50' : 'border-neutral-200 bg-white hover:bg-neutral-50'
            }`}
          >
            <span className="flex w-9 shrink-0 justify-center" aria-hidden="true">
              <span className={`flex flex-col gap-1 border border-neutral-400 bg-white px-0.5 py-1 ${PAPER[size.value]}`}>
                <span className="h-0.5 w-full bg-neutral-400" />
                <span className="h-0.5 w-full bg-neutral-300" />
                <span className="h-0.5 w-2/3 bg-neutral-300" />
              </span>
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-semibold text-neutral-900">{size.name}</span>
              <span className="block text-xs text-neutral-600">{size.help}</span>
            </span>
          </button>
        )
      })}
    </div>
  )
}
