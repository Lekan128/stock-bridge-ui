import { useRef, useState } from 'react'
import { Calendar, Check, ChevronDown } from 'lucide-react'
import { buttonClassName } from '@/components/Button'
import {
  PRESET_OPTIONS,
  fromDateInputValue,
  resolvePresetRange,
  toDateInputValue,
  type DateRange,
  type DateRangePreset,
} from '@/components/analytics/dateRange'
import { formatDateRange } from '@/components/analytics/formatters'
import { useClickOutside } from '@/hooks/useClickOutside'

export interface DateRangeControlProps {
  value: DateRange
  onChange: (range: DateRange) => void
  /** Which edge the list hangs from: 'end' where the button sits at the right of the page. */
  align?: 'start' | 'end'
  /** As tall as the small dropdowns it sits in a row with. */
  small?: boolean
  /** Sits at the end of a row of one-tap choices (the dashboard): always says this, as dates would not fit a phone. */
  segment?: { label: string; on: boolean }
  /** The named choices to list; all of them unless said. */
  presets?: DateRangePreset[]
}

export function DateRangeControl({ value, onChange, align = 'start', small = false, segment, presets }: DateRangeControlProps) {
  const [open, setOpen] = useState(false)
  const [customFrom, setCustomFrom] = useState(() => toDateInputValue(value.from))
  const [customTo, setCustomTo] = useState(() => toDateInputValue(value.to))
  const ref = useRef<HTMLDivElement>(null)
  useClickOutside(ref, () => setOpen(false))

  const triggerLabel =
    segment
      ? segment.label
      : value.preset === 'custom'
      ? formatDateRange(value.from, value.to)
      : (PRESET_OPTIONS.find((option) => option.value === value.preset)?.label ?? 'Select range')

  function handlePresetSelect(preset: DateRangePreset) {
    if (preset === 'custom') {
      setCustomFrom(toDateInputValue(value.from))
      setCustomTo(toDateInputValue(value.to))
      return
    }
    onChange({ preset, ...resolvePresetRange(preset) })
    setOpen(false)
  }

  function handleApplyCustomRange() {
    const from = fromDateInputValue(customFrom)
    const to = fromDateInputValue(customTo, true)
    if (from > to) return
    onChange({ preset: 'custom', from, to })
    setOpen(false)
  }

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="true"
        aria-expanded={open}
        className={
          segment
            ? `inline-flex min-h-9 items-center gap-1 rounded-sm px-2.5 text-[13px] font-medium whitespace-nowrap focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:outline-none ${
                segment.on ? 'bg-white text-neutral-900 shadow-sm' : 'text-neutral-600 hover:text-neutral-900'
              }`
            : `inline-flex items-center gap-2 whitespace-nowrap rounded-md border border-neutral-200 bg-white font-medium text-neutral-700 hover:bg-neutral-50 ${small ? 'h-9 px-2.5 text-[13px]' : 'px-3 py-2.5 text-sm'}`
        }
      >
        {!segment && <Calendar className={`h-4 w-4 text-neutral-500 ${align === 'end' ? 'max-sm:hidden' : ''}`} />}
        {triggerLabel}
        <ChevronDown className="h-4 w-4 text-neutral-500" />
      </button>

      {open && (
        <div className={`absolute ${segment ? 'right-0' : align === 'end' ? 'right-0 max-sm:-right-14' : 'left-0'} z-20 mt-2 w-72 rounded-lg border border-neutral-200 bg-white py-1 shadow-lg`}>
          {PRESET_OPTIONS.filter((option) => option.value !== 'custom' && (!presets || presets.includes(option.value))).map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() => handlePresetSelect(option.value)}
              className="flex w-full items-center justify-between px-3 py-2 text-left text-sm text-neutral-700 hover:bg-neutral-50"
            >
              {option.label}
              {value.preset === option.value && (segment?.on ?? true) && <Check className="h-4 w-4 text-primary-600" strokeWidth={2.5} />}
            </button>
          ))}

          <div className="mt-1 border-t border-neutral-100 px-3 pt-3 pb-2">
            <button
              type="button"
              onClick={() => handlePresetSelect('custom')}
              className="flex w-full items-center justify-between text-left text-sm font-medium text-neutral-700"
            >
              Custom range
              {value.preset === 'custom' && <Check className="h-4 w-4 text-primary-600" strokeWidth={2.5} />}
            </button>

            <div className="mt-2 flex items-end gap-2">
              <label className="min-w-0 flex-1 text-xs text-neutral-500">
                From
                <input
                  type="date"
                  value={customFrom}
                  max={customTo}
                  onChange={(e) => setCustomFrom(e.target.value)}
                  className="mt-1 w-full min-w-0 rounded-md border border-neutral-200 px-2 py-1.5 text-sm text-neutral-900 focus:border-primary-500 focus:ring-2 focus:ring-primary-100 focus:outline-none"
                />
              </label>
              <label className="min-w-0 flex-1 text-xs text-neutral-500">
                To
                <input
                  type="date"
                  value={customTo}
                  min={customFrom}
                  onChange={(e) => setCustomTo(e.target.value)}
                  className="mt-1 w-full min-w-0 rounded-md border border-neutral-200 px-2 py-1.5 text-sm text-neutral-900 focus:border-primary-500 focus:ring-2 focus:ring-primary-100 focus:outline-none"
                />
              </label>
            </div>
            <button type="button" onClick={handleApplyCustomRange} className={`${buttonClassName('primary')} mt-3 w-full`}>
              Apply
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
