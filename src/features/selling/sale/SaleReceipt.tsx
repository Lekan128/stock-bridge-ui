import { createPortal } from 'react-dom'
import { useOptionalWorkingBranch } from '@/features/branches/useWorkingBranch'
import { formatMoney } from '@/features/selling/money'
import { PaymentChip } from '@/features/selling/sale/payment'
import { paymentLabel } from '@/features/selling/sale/paymentMethod'
import { inPrices, onTop, type ReceiptData } from '@/features/selling/sale/receipt'
import { useReceiptSize } from '@/features/selling/sale/receiptSize'
import { useLetterhead } from '@/features/selling/sale/useLetterhead'
import { chargeLabel } from '@/features/selling/charges'

/**
 * A sale's receipt as a customer would read it (Step 1 fixes): the business, the number and time, what was
 * bought, the total and how it was paid. No "SYNCED" or "server": a sale still on the phone just says it
 * will send when online.
 */
export function SaleReceiptCard({ receipt }: { receipt: ReceiptData }) {
  return (
    <div
      className="flex flex-col gap-2 rounded-lg border border-neutral-200 bg-white px-4 py-4 tabular-nums"
      data-receipt={receipt.queued ? 'recorded' : 'synced'}
    >
      <p className="text-center text-base font-semibold text-neutral-900">{receipt.business}</p>
      <p className="text-center text-xs text-neutral-500">
        {receipt.branch && `${receipt.branch} · `}
        {receipt.billFor && `${receipt.billFor} · `}No. {receipt.number} · {receipt.when}
      </p>
      <dl className={`mt-1 flex flex-col border-y border-dashed border-neutral-300 py-2 ${receipt.cancelled ? 'text-neutral-500 line-through' : ''}`}>
        {receipt.rows.map((row) => (
          <div key={row.key} className={`flex justify-between gap-3 py-0.5 text-sm ${row.side ? 'pl-4' : ''}`}>
            <dt className={`min-w-0 ${row.side ? 'text-neutral-600' : 'text-neutral-800'}`}>{row.label}</dt>
            <dd className="shrink-0 text-neutral-900">{row.amount != null ? formatMoney(row.amount) : 'No price'}</dd>
          </div>
        ))}
      </dl>
      {/* Charges and taxes added on top (V100): the food and drinks, then each, then the total paid. */}
      {onTop(receipt).length > 0 && (
        <dl className="flex flex-col text-sm">
          <div className="flex justify-between gap-3 py-0.5">
            <dt className="text-neutral-600">Food and drinks</dt>
            <dd className="text-neutral-900">{formatMoney(receipt.total)}</dd>
          </div>
          {onTop(receipt).map((charge) => (
            <div key={charge.name} className="flex justify-between gap-3 py-0.5">
              <dt className="text-neutral-600">{chargeLabel(charge)}</dt>
              <dd className="text-neutral-900">{formatMoney(charge.amount)}</dd>
            </div>
          ))}
        </dl>
      )}
      <div className={`flex justify-between text-base font-semibold text-neutral-900 ${receipt.cancelled ? 'line-through' : ''}`}>
        <span>Total</span>
        <span>{formatMoney(receipt.toPay ?? receipt.total)}</span>
      </div>
      {inPrices(receipt).map((charge) => (
        <div key={charge.name} className="-mt-1 flex justify-between text-xs text-neutral-500">
          <span>Includes {chargeLabel(charge)}</span>
          <span>{formatMoney(charge.amount)}</span>
        </div>
      ))}
      {receipt.parts ? (
        <dl className="flex flex-col gap-1 text-sm text-neutral-700" aria-label="Paid in parts">
          {receipt.parts.map((part, index) => (
            <div key={index} className="flex items-center justify-between">
              <dt>
                <PaymentChip method={part.method} />
              </dt>
              <dd className="tabular-nums">{formatMoney(part.amount)}</dd>
            </div>
          ))}
        </dl>
      ) : (
        receipt.paymentMethod && (
          <div className="flex items-center justify-between text-sm text-neutral-700">
            <span>Paid by</span>
            <PaymentChip method={receipt.paymentMethod} />
          </div>
        )
      )}
      {receipt.cancelled && <p className="text-center text-sm font-semibold tracking-wider text-danger-700 uppercase">Cancelled</p>}
      {receipt.queued && <p className="text-xs text-neutral-500">Saved on this phone. It will send when you are online.</p>}
    </div>
  )
}

/**
 * The same receipt for a printer - hidden on screen, printed by `printReceipt`. On a roll: one narrow column. On a full
 * page (V125): the logo and address at the top and the items in a table.
 */
export function PrintableReceipt({ receipt }: { receipt: ReceiptData }) {
  const { size } = useReceiptSize()
  return createPortal(
    <div className="sale-print" aria-hidden="true">
      {size === 'A4' ? <FullPageTop receipt={receipt} /> : <RollTop receipt={receipt} />}
      <div className="sale-print-sums">
        {onTop(receipt).length > 0 && (
          <>
            <Line label="Food and drinks" value={formatMoney(receipt.total)} />
            {onTop(receipt).map((charge) => (
              <Line key={charge.name} label={chargeLabel(charge)} value={formatMoney(charge.amount)} />
            ))}
          </>
        )}
        <Line strong label="TOTAL" value={formatMoney(receipt.toPay ?? receipt.total)} />
        {inPrices(receipt).map((charge) => (
          <Line key={charge.name} label={`Includes ${chargeLabel(charge)}`} value={formatMoney(charge.amount)} />
        ))}
        {receipt.parts
          ? receipt.parts.map((part, index) => <Line key={index} label={paymentLabel(part.method)} value={formatMoney(part.amount)} />)
          : receipt.paymentMethod && <Line label="Paid by" value={paymentLabel(receipt.paymentMethod)} />}
      </div>
      {receipt.cancelled && <div className="sale-print-middle sale-print-strong">CANCELLED</div>}
      <div className="sale-print-rule" />
      <div className="sale-print-middle">Thank you</div>
    </div>,
    document.body,
  )
}

function Line({ label, value, strong, side }: { label: string; value: string; strong?: boolean; side?: boolean }) {
  return (
    <div className={`sale-print-line ${strong ? 'sale-print-strong' : ''} ${side ? 'sale-print-side' : ''}`}>
      <span>{label}</span>
      <span>{value}</span>
    </div>
  )
}

function RollTop({ receipt }: { receipt: ReceiptData }) {
  return (
    <>
      <div className="sale-print-middle sale-print-strong sale-print-name">{receipt.business}</div>
      {receipt.branch && <div className="sale-print-middle">{receipt.branch}</div>}
      {receipt.billFor && <div className="sale-print-middle sale-print-strong">{receipt.billFor}</div>}
      <div className="sale-print-middle">
        No. {receipt.number} · {receipt.when}
      </div>
      <div className="sale-print-rule" />
      {receipt.rows.map((row) => (
        <Line key={row.key} side={row.side} label={row.label} value={row.amount != null ? formatMoney(row.amount) : '-'} />
      ))}
      <div className="sale-print-rule" />
    </>
  )
}

function FullPageTop({ receipt }: { receipt: ReceiptData }) {
  const { data: company } = useLetterhead(true)
  const branches = useOptionalWorkingBranch()?.branches ?? []
  // The branch the sale was at; with one branch, that one.
  const place = branches.length === 1 ? branches[0] : branches.find((branch) => branch.name === receipt.branch)
  return (
    <>
      <div className="sale-print-head">
        <div>
          {company?.logoUrl != null && <img src={company.logoUrl} alt="" />}
          <div className="sale-print-strong sale-print-name">{receipt.business}</div>
          {receipt.branch && <div>{receipt.branch}</div>}
          {place?.address && <div>{place.address}</div>}
          {company?.phone && <div>{company.phone}</div>}
        </div>
        <div className="sale-print-right">
          <div className="sale-print-strong sale-print-name">Receipt</div>
          <div>No. {receipt.number}</div>
          <div>{receipt.when}</div>
          {receipt.billFor && <div>{receipt.billFor}</div>}
        </div>
      </div>
      <table className="sale-print-table">
        <thead>
          <tr>
            <th>Item</th>
            <th>Quantity</th>
            <th>Price</th>
            <th>Amount</th>
          </tr>
        </thead>
        <tbody>
          {receipt.rows.map((row) => (
            <tr key={row.key}>
              <td>{row.name ?? row.label}</td>
              <td>{row.quantity}</td>
              <td>{row.unitPrice != null ? formatMoney(row.unitPrice) : '-'}</td>
              <td>{row.amount != null ? formatMoney(row.amount) : '-'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  )
}
