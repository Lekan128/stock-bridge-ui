import { useEffect, useState, type ReactNode } from 'react'
import { Printer } from 'lucide-react'
import { useAuth } from '@/auth/useAuth'
import { Button } from '@/components/Button'
import { useToast } from '@/components/useToast'
import { printReceipt } from '@/features/selling/sale/printReceipt'
import type { ReceiptData } from '@/features/selling/sale/receipt'
import { receiptSizeOf, setDeviceReceiptSize, useReceiptSize } from '@/features/selling/sale/receiptSize'
import { ReceiptSizeChoice } from '@/features/selling/sale/ReceiptSizeChoice'
import { PrintableReceipt } from '@/features/selling/sale/SaleReceipt'
import { sellingApi } from '@/features/selling/sellingApi'
import type { ReceiptSize, SellingSettings } from '@/features/selling/types'
import { SettingLine } from '@/features/settings/parts'
import { isAppError } from '@/types/api'

/** "Receipt size" (V125; owner, 2026-12-31): the company's paper, with a test print to see it on their own printer. */
export function ReceiptSizeLine({
  on,
  value,
  canChange,
  online,
  reach,
  onChanged,
}: {
  on: boolean
  value: ReceiptSize
  canChange: boolean
  online: boolean
  reach: ReactNode
  onChanged: (settings: SellingSettings) => void
}) {
  const { showToast } = useToast()
  const { client } = useAuth()
  const { size, ownChoice } = useReceiptSize()
  const [saving, setSaving] = useState(false)
  const [test, setTest] = useState(0)

  // Drawn first, then printed.
  useEffect(() => {
    if (test > 0) printReceipt(size)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [test])

  async function change(next: ReceiptSize) {
    if (next === value) return
    setSaving(true)
    try {
      onChanged(await sellingApi.updateReceiptSize(next))
      showToast(`Receipts now print on a ${receiptSizeOf(next).short}.`, 'success')
    } catch (err) {
      showToast(isAppError(err) ? err.message : "Couldn't change that. Try again.", 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <SettingLine id="receipt-size" muted={!on}>
      {!on && <p className="mt-1 text-xs text-neutral-500">Comes with Record sales.</p>}
      {on && (
        <div className="mt-2 flex flex-col gap-3">
          {reach}
          {canChange ? (
            <ReceiptSizeChoice label="Receipt size" value={value} disabled={saving || !online} onChange={(next) => void change(next)} />
          ) : (
            <p className="text-sm font-medium text-neutral-700">{receiptSizeOf(value).name}</p>
          )}
          {ownChoice && (
            <p className="text-sm text-neutral-600">
              This device prints on a {receiptSizeOf(size).short} instead.{' '}
              <button type="button" onClick={() => setDeviceReceiptSize(null)} className="font-medium text-primary-600 hover:underline">
                Use the company&apos;s size
              </button>
            </p>
          )}
          <div>
            <Button variant="secondary" onClick={() => setTest((n) => n + 1)}>
              <Printer className="h-4 w-4" aria-hidden="true" />
              Print a test receipt
            </Button>
          </div>
          {test > 0 && <PrintableReceipt receipt={sample(client?.name ?? 'Your business')} />}
        </div>
      )}
    </SettingLine>
  )
}

/** Names long and short and a big total, to show how the paper takes them. */
function sample(business: string): ReceiptData {
  return {
    saleId: 'test',
    business,
    number: 'TEST',
    when: new Date().toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }),
    rows: [
      { key: 'a', label: 'Test item × 2', name: 'Test item', quantity: '2', unitPrice: 1500, amount: 3000 },
      { key: 'b', label: 'Test item with a much longer name × 1', name: 'Test item with a much longer name', quantity: '1', unitPrice: 125000, amount: 125000 },
    ],
    total: 128000,
    paymentMethod: 'CASH',
  }
}
