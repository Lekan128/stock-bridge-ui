import { useSyncExternalStore } from 'react'
import { useSellingPolicy } from '@/features/selling/useSellingPolicy'
import type { ReceiptSize } from '@/features/selling/types'

/**
 * The paper receipts print on (V125; owner, 2026-12-31). The company chooses one in Settings; a phone or laptop with a
 * different printer keeps its own choice, on that device only.
 */
export const RECEIPT_SIZES: { value: ReceiptSize; name: string; short: string; help: string }[] = [
  { value: 'ROLL_58', name: 'Small roll', short: 'small roll', help: '58 mm. Pocket and Bluetooth printers.' },
  { value: 'ROLL_80', name: 'Wide roll', short: 'wide roll', help: '80 mm. Most counter printers.' },
  { value: 'A4', name: 'Full page', short: 'full page', help: 'A4, with your logo. Office printers.' },
]

export const receiptSizeOf = (value: ReceiptSize) => RECEIPT_SIZES.find((size) => size.value === value) ?? RECEIPT_SIZES[1]

const KEY = 'sb.receiptSize.v1'
const listeners = new Set<() => void>()
// Kept here too, so a browser that refuses storage still prints right until it's closed.
let here: ReceiptSize | null = read()

function read(): ReceiptSize | null {
  try {
    const saved = localStorage.getItem(KEY)
    return RECEIPT_SIZES.some((size) => size.value === saved) ? (saved as ReceiptSize) : null
  } catch {
    return null
  }
}

/** This device's own size; null goes back to the company's. */
export function setDeviceReceiptSize(size: ReceiptSize | null) {
  here = size
  try {
    if (size) localStorage.setItem(KEY, size)
    else localStorage.removeItem(KEY)
  } catch {
    // Kept in memory only.
  }
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** What this device prints on, and the company's own choice. */
export function useReceiptSize(): { size: ReceiptSize; company: ReceiptSize; ownChoice: boolean } {
  const { receiptSize: company } = useSellingPolicy()
  const device = useSyncExternalStore(subscribe, () => here)
  return { size: device ?? company, company, ownChoice: device != null && device !== company }
}
