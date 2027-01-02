import { api } from '@/api/client'
import type { BranchTable } from '@/features/branches/types'
import type { SalePaymentMethod } from '@/features/selling/sale/paymentMethod'
import type { SaleDetail } from '@/features/selling/sales/types'

/** An open bill on the grid (API V99, selling till Step 7). */
export interface BillSummary {
  id: string
  branchId: string
  tableId?: string
  name?: string
  /** "Table 5", "Window", or the name a bill was opened for. */
  label: string
  status: 'OPEN' | 'PAID' | 'CANCELLED'
  openedAt: string
  openedByName?: string
  total: number
  items: number
  lastSentAt?: string
  /** The food and drinks plus the charges added on top, as they'd be paid now (V100). */
  toPay?: number
  /** Paid so far, in parts (V101), and what's left. */
  paid?: number
  left?: number
  /** V103, where tickets are on: the areas with something ready to take, and whether everything sent was served. */
  ready?: string[]
  allServed?: boolean
}

/** One area's part of a send (V103): where it has got to. */
export interface SendStatus {
  ticketId: string
  areaId: string
  areaName: string
  sentAt: string
  readyAt?: string
  servedAt?: string
  servedByName?: string
  movementIds: string[]
}

/** One part of a bill's payment. */
export interface BillPayment {
  method: 'CASH' | 'TRANSFER' | 'CARD'
  amount: number
  accountName?: string
  paidAt: string
  paidByName?: string
}

/** Paying a bill, or a part of it: the receipt once nothing is left, else the bill with what's left. */
export interface PayResult {
  paid: boolean
  sale?: SaleDetail
  bill?: Bill
}

/** A line already sent to a bill. */
export interface SentLine {
  movementId: string
  lineKey: string
  withKey?: string
  productId: string
  productName: string
  categoryId?: string
  /** Made here (a dish, a mixed drink) rather than kept in stock - how "can it go back?" is asked. */
  madeHere?: boolean
  quantity: number
  enteredUnit?: string
  enteredQuantity?: number
  amount?: number
  areaId?: string
  areaName?: string
  note?: string
  sentAt: string
  sentByName?: string
  takenOff?: 'NOT_MADE' | 'SENT_BACK'
  takenOffNote?: string
}

export interface Bill {
  summary: BillSummary
  lines: SentLine[]
  /** The branch's charges and taxes on this bill, with what each comes to. */
  charges?: import('@/features/selling/charges').SaleCharge[]
  /** The parts paid so far. */
  payments?: BillPayment[]
  /** Each area's part of each send, where tickets are on (V103). */
  sends?: SendStatus[]
}

/** The areas' parts of what was sent that haven't reached the table, leaving out what was taken off. */
export function unserved(bill: Bill | undefined): SendStatus[] {
  const live = new Set((bill?.lines ?? []).filter((line) => !line.takenOff).map((line) => line.movementId))
  return (bill?.sends ?? []).filter((send) => !send.servedAt && send.movementIds.some((id) => live.has(id)))
}

export const billsApi = {
  /** The open ones, and those paid with something still to serve (status PAID). */
  open: (branchId: string) => api.get<BillSummary[]>('/api/bills', { params: { branchId, toServe: true } }).then((r) => r.data),
  get: (id: string) => api.get<Bill>(`/api/bills/${id}`).then((r) => r.data),
  start: (branchId: string, target: { tableId?: string; name?: string }) =>
    api.post<BillSummary>('/api/bills', { branchId, ...target }).then((r) => r.data),
  servedFrom: (branchId: string) =>
    api.get<{ productId: string; areaId: string }[]>('/api/bills/served-from', { params: { branchId } }).then((r) => r.data),
  takeOff: (id: string, movementId: string, kind: 'NOT_MADE' | 'SENT_BACK', note: string) =>
    api.post<Bill>(`/api/bills/${id}/lines/${movementId}/take-off`, { kind, note }).then((r) => r.data),
  /** `amount`: a part; absent pays the rest. */
  pay: (id: string, method: SalePaymentMethod, accountId?: string, areaId?: string, amount?: number) =>
    api.post<PayResult>(`/api/bills/${id}/pay`, { method, accountId, areaId, amount }).then((r) => r.data),
  close: (id: string) => api.post<BillSummary>(`/api/bills/${id}/close`).then((r) => r.data),
  /** Served (V103): this area's part of a send reached the table; answers with the bill. */
  served: (ticketId: string) => api.put<Bill>(`/api/tickets/${ticketId}/served`).then((r) => r.data),
  notServed: (ticketId: string) => api.delete<Bill>(`/api/tickets/${ticketId}/served`).then((r) => r.data),
}

export const tablesApi = {
  list: (branchId: string) => api.get<BranchTable[]>(`/api/branches/${branchId}/tables`).then((r) => r.data),
  add: (branchId: string, request: { count?: number; name?: string }) =>
    api.post<BranchTable[]>(`/api/branches/${branchId}/tables`, request).then((r) => r.data),
  update: (id: string, request: { name?: string; active?: boolean }) =>
    api.patch<BranchTable[]>(`/api/tables/${id}`, request).then((r) => r.data),
  order: (branchId: string, ids: string[]) =>
    api.put<BranchTable[]>(`/api/branches/${branchId}/tables/order`, { ids }).then((r) => r.data),
}

/** "Table 5" for a number, the name as it is otherwise ("Window", "VIP"). */
export function tableLabel(name: string): string {
  return /^\d+$/.test(name) ? `Table ${name}` : name
}

/** "25 min", "1 h 10" - how long a bill has been open. */
export function openFor(since: string, now = Date.now()): string {
  const minutes = Math.max(0, Math.round((now - new Date(since).getTime()) / 60000))
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes} min`
  const hours = Math.floor(minutes / 60)
  if (hours >= 48) return `${Math.floor(hours / 24)} days`
  const rest = minutes % 60
  return rest === 0 ? `${hours} h` : `${hours} h ${rest}`
}

/** "7:41 PM" today, "8 Dec, 10:11 AM" before that: what was sent days ago says so. */
export function sentClock(iso: string | undefined): string {
  if (!iso) return ''
  const at = new Date(iso)
  const time = at.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
  if (at.toDateString() === new Date().toDateString()) return time
  return `${at.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}, ${time}`
}
