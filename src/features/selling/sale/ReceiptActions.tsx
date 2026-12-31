import { useState } from 'react'
import { Printer, Share2 } from 'lucide-react'
import { Button } from '@/components/Button'
import { useToast } from '@/components/useToast'
import { printReceipt } from '@/features/selling/sale/printReceipt'
import { shareReceipt, type ReceiptData } from '@/features/selling/sale/receipt'
import { receiptSizeOf, setDeviceReceiptSize, useReceiptSize } from '@/features/selling/sale/receiptSize'
import { ReceiptSizeChoice } from '@/features/selling/sale/ReceiptSizeChoice'
import { PrintableReceipt } from '@/features/selling/sale/SaleReceipt'

/** Print and Share, side by side (selling till Steps 1-2), with the printable copy they print and its paper (V125). */
export function ReceiptActions({ receipt, size = 'large' }: { receipt: ReceiptData; size?: 'large' | 'small' }) {
  const { showToast } = useToast()
  const paper = useReceiptSize()
  async function share() {
    const outcome = await shareReceipt(receipt)
    if (outcome === 'copied') showToast('Receipt copied. Paste it into a chat or a message.', 'success')
    if (outcome === 'failed') showToast("Couldn't share the receipt. Try Print.", 'error')
  }
  const tall = size === 'large' ? 'min-h-12 text-base' : ''
  return (
    <>
      <PrintableReceipt receipt={receipt} />
      <div className="grid grid-cols-2 gap-3">
        <Button variant="action" onClick={() => printReceipt(paper.size)} className={tall}>
          <Printer className="h-5 w-5" aria-hidden="true" />
          Print
        </Button>
        <Button variant="action" onClick={() => void share()} className={tall}>
          <Share2 className="h-5 w-5" aria-hidden="true" />
          Share
        </Button>
      </div>
      <PaperLine />
    </>
  )
}

/** "Prints on a small roll · Change": this phone's own paper, for a printer that isn't like the company's others. */
export function PaperLine() {
  const { size, company } = useReceiptSize()
  const [changing, setChanging] = useState(false)
  return (
    <div className="flex flex-col gap-2" data-receipt-paper={size}>
      <p className="text-center text-sm text-neutral-600">
        Prints on a {receiptSizeOf(size).short} ·{' '}
        <button
          type="button"
          aria-expanded={changing}
          onClick={() => setChanging((open) => !open)}
          className="-my-2 inline-flex min-h-11 items-center rounded-sm font-medium text-primary-700 underline underline-offset-2 focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:outline-none"
        >
          {changing ? 'Close' : 'Change'}
        </button>
      </p>
      {changing && (
        <>
          <ReceiptSizeChoice
            label="Paper on this device"
            value={size}
            onChange={(next) => {
              setDeviceReceiptSize(next === company ? null : next)
              setChanging(false)
            }}
          />
          <p className="text-center text-xs text-neutral-500">Only on this device. Everyone else keeps the size in Settings.</p>
        </>
      )}
    </div>
  )
}
