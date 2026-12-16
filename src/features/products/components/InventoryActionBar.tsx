import { useEffect } from 'react'
import { ArrowLeftRight, ChevronDown, Gauge, Layers, MessageSquarePlus, PackagePlus, Share2, Truck } from 'lucide-react'
import { Button } from '@/components/Button'
import { OverflowMenu, type OverflowMenuItem } from '@/components/OverflowMenu'
import { InventoryActions, type InventoryBarProps } from '@/features/products/components/InventoryBar'

export interface InventoryActionBarProps extends InventoryBarProps {
  /** Selecting on a phone (long press): the bar becomes the selection's own actions. */
  selecting: boolean
  selectedCount: number
  canStockInSelected: boolean
  onStockInSelected: () => void
  /** Multiple branches: "Send" the selection to another branch (MULTI_BRANCH_UX_PLAN.md §5.4). */
  canSendSelected?: boolean
  onSendSelected?: () => void
  /** Areas: move the selection between this branch's areas (STOCK_AREAS_PART_2.md). */
  onMoveSelected?: () => void
  /** One low-stock level for the selection at this branch (Phase 4). */
  onSetLevelSelected?: () => void
  /** Share the ticked products with a customer (GADGET_SELLERS_PLAN.md §9.2): with Share products on. */
  onShareSelected?: () => void
  /** Put the ticked products in a group (§9.10): only while Groups is on. */
  onGroupSelected?: () => void
  /** Clear: unticks everything and leaves selecting (was "Done"; the laptop's word, GADGET_SELLERS_PLAN.md §9.7). */
  onDoneSelecting: () => void
  /** "3 selected": show only the ticked products (and back), so ticks a search hides can be seen. */
  showingSelected?: boolean
  onToggleShowSelected?: () => void
}

const BAR_HEIGHT = '4.5rem'

/**
 * The Inventory list's actions on a phone (C1): pinned to the bottom, in reach of the thumb —
 * Record a delivery, Add product and "⋯"; while selecting, "3 selected · Stock in · Move · ⋯ · Clear".
 * Publishes its height so toasts rise above it.
 */
export function InventoryActionBar(props: InventoryActionBarProps) {
  const {
    selecting,
    selectedCount,
    canStockInSelected,
    onStockInSelected,
    canSendSelected,
    onSendSelected,
    onMoveSelected,
    moveLabel,
    onSetLevelSelected,
    onShareSelected,
    onGroupSelected,
    onDoneSelecting,
    showingSelected = false,
    onToggleShowSelected,
  } = props

  // One action in words (Stock in, or Send where stock can't come in); Move as an icon; the rest in this bar's own
  // "⋯" (owner, 2026-12-15), so the bar fits a phone however many there are.
  const sendInWords = !canStockInSelected && !!canSendSelected && !!onSendSelected
  const more: OverflowMenuItem[] = [
    ...(onGroupSelected
      ? [{ label: 'Put in a group', icon: <Layers className="h-4 w-4 text-neutral-500" aria-hidden="true" />, onSelect: onGroupSelected, disabled: selectedCount === 0 }]
      : []),
    ...(canSendSelected && onSendSelected && !sendInWords
      ? [{ label: 'Send to another branch', icon: <Truck className="h-4 w-4 text-neutral-500" aria-hidden="true" />, onSelect: onSendSelected, disabled: selectedCount === 0 }]
      : []),
    ...(onSetLevelSelected
      ? [{ label: 'Set low-stock level', icon: <Gauge className="h-4 w-4 text-neutral-500" aria-hidden="true" />, onSelect: onSetLevelSelected, disabled: selectedCount === 0 }]
      : []),
  ]

  useEffect(() => {
    const root = document.documentElement
    root.style.setProperty('--bottom-bar-height', BAR_HEIGHT)
    return () => {
      root.style.removeProperty('--bottom-bar-height')
    }
  }, [])

  return (
    <div
      className="fixed inset-x-0 bottom-0 z-30 flex items-center gap-2 border-t border-neutral-200 bg-white/95 px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] backdrop-blur md:hidden"
      role="region"
      aria-label={selecting ? 'Selected products' : 'Inventory actions'}
    >
      {selecting && selectedCount === 0 ? (
        // Started from ⋯ › Select products: nothing ticked yet, so nothing to do but tick (§9.9).
        <>
          <p className="min-w-0 flex-1 text-sm text-neutral-600" aria-live="polite">
            Tap products to tick them
          </p>
          <Button variant="secondary" onClick={onDoneSelecting}>
            Clear
          </Button>
        </>
      ) : selecting ? (
        <>
          {onToggleShowSelected ? (
            <button
              type="button"
              onClick={onToggleShowSelected}
              aria-pressed={showingSelected}
              className="flex min-w-0 flex-1 items-center gap-1 text-left text-sm font-medium text-primary-700 tabular-nums"
            >
              <span aria-live="polite">{selectedCount} selected</span>
              <ChevronDown className={`h-4 w-4 shrink-0 transition-transform ${showingSelected ? 'rotate-180' : ''}`} aria-hidden="true" />
              <span className="sr-only">{showingSelected ? ', showing only these. Show all products' : '. Show only these'}</span>
            </button>
          ) : (
            <p className="min-w-0 flex-1 text-sm font-medium text-neutral-900 tabular-nums" aria-live="polite">
              {selectedCount} selected
            </p>
          )}
          {canStockInSelected && (
            <Button variant="action" onClick={onStockInSelected} disabled={selectedCount === 0}>
              <PackagePlus className="h-4 w-4" aria-hidden="true" />
              Stock in
            </Button>
          )}
          {sendInWords && (
            <Button variant="action" onClick={onSendSelected} disabled={selectedCount === 0}>
              <Truck className="h-4 w-4" aria-hidden="true" />
              Send
            </Button>
          )}
          {onMoveSelected && (
            <Button
              variant="secondary"
              onClick={onMoveSelected}
              disabled={selectedCount === 0}
              aria-label={moveLabel?.label ?? 'Move to an area'}
              className="px-2.5"
            >
              {/* "Ask" for someone who mostly asks (Part 5). */}
              {moveLabel?.label.startsWith('Ask') ? (
                <MessageSquarePlus className="h-4 w-4" aria-hidden="true" />
              ) : (
                <ArrowLeftRight className="h-4 w-4" aria-hidden="true" />
              )}
            </Button>
          )}
          {onShareSelected && (
            <Button variant="secondary" onClick={onShareSelected} disabled={selectedCount === 0} aria-label="Share" className="px-2.5">
              <Share2 className="h-4 w-4" aria-hidden="true" />
            </Button>
          )}
          {more.length > 0 && <OverflowMenu label="More for the ticked products" items={more} side="above" />}
          <Button variant="secondary" onClick={onDoneSelecting}>
            Clear
          </Button>
        </>
      ) : (
        <InventoryActions {...props} compact />
      )}
    </div>
  )
}
