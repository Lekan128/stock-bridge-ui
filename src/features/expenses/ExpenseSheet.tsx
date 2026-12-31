import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Button, buttonClassName } from '@/components/Button'
import { Sheet } from '@/components/Sheet'
import { useToast } from '@/components/useToast'
import { toDateInputValue } from '@/components/analytics/dateRange'
import { useOptionalWorkingBranch } from '@/features/branches/useWorkingBranch'
import { EXPENSE_KINDS, expensesApi, type Expense, type ExpenseCovers, type ExpenseKind } from '@/features/expenses/expensesApi'
import { formatMoney, parseMoneyInput } from '@/features/selling/money'
import { MoneyInput, moneyText } from '@/features/selling/MoneyInput'
import { isAppError } from '@/types/api'
import { currencySign } from '@/utils/money'

const COVERS: { value: ExpenseCovers; label: string }[] = [
  { value: 'ONCE', label: 'Just once' },
  { value: 'MONTHLY', label: 'Every month' },
  { value: 'YEAR', label: 'A whole year' },
]

const WHOLE = 'whole'
const LABEL = 'mb-1.5 block text-sm font-medium text-neutral-700'
const BOX = 'h-11 w-full rounded-md border border-neutral-300 bg-white px-3 text-sm focus:border-primary-600 focus:outline-none'

/** Add or change one expense; for a cost out of the till, only what it was for (its amount and day are the drawer's). */
export function ExpenseSheet({ expense, onClose, onSaved }: { expense: Expense | null; onClose: () => void; onSaved: () => void }) {
  const { showToast } = useToast()
  const branch = useOptionalWorkingBranch()
  const [id] = useState(() => crypto.randomUUID())
  const [amount, setAmount] = useState(expense ? moneyText(expense.amount) : '')
  const [kind, setKind] = useState<ExpenseKind | 'STOCK' | null>(expense?.kind ?? null)
  const [covers, setCovers] = useState<ExpenseCovers>(expense?.covers ?? 'ONCE')
  const [paidOn, setPaidOn] = useState(expense?.paidOn ?? toDateInputValue(new Date()))
  const [note, setNote] = useState(expense?.note ?? '')
  const places = branch?.isMultiBranch ? branch.recordable : []
  const mayWhole = branch?.isMultiBranch === true && branch.seesEverywhere
  const [place, setPlace] = useState(() => {
    if (expense) return expense.branchId ?? WHOLE
    const here = branch?.working?.id
    if (here && places.some((one) => one.id === here)) return here
    return mayWhole ? WHOLE : (places[0]?.id ?? '')
  })
  const [busy, setBusy] = useState(false)
  const [removing, setRemoving] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  const fromTill = expense?.fromTill === true
  const value = parseMoneyInput(amount)
  const saidWhat = kind === 'OTHER' ? note.trim() !== '' : kind != null && kind !== 'STOCK'
  const ready = fromTill ? kind != null : saidWhat && (value ?? 0) > 0 && paidOn !== ''

  async function run(work: () => Promise<unknown>, done: string) {
    setBusy(true)
    setProblem(null)
    try {
      await work()
      showToast(done, 'success')
      onSaved()
    } catch (err) {
      setProblem(isAppError(err) ? err.message : "Couldn't save that. Try again.")
      setBusy(false)
    }
  }

  function save() {
    if (!ready || kind == null || kind === 'STOCK') return
    if (fromTill && expense) {
      void run(() => expensesApi.sayWhatFor(expense.id, kind), 'Saved.')
      return
    }
    const entry = {
      amount: value ?? 0,
      kind,
      paidOn,
      covers,
      branchId: place && place !== WHOLE ? place : undefined,
      wholeCompany: place === WHOLE,
      note: note.trim() || undefined,
    }
    void run(() => (expense ? expensesApi.change(expense.id, entry) : expensesApi.add({ id, ...entry })), expense ? 'Expense changed.' : 'Expense added.')
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title={fromTill ? 'What was this for?' : expense ? 'Change this expense' : 'Add an expense'}
      subtitle={fromTill && expense ? `${formatMoney(expense.amount)} from the till${expense.note ? ` · ${expense.note}` : ''}` : undefined}
      footer={
        <Button variant="action" onClick={save} loading={busy && !removing} disabled={!ready || busy} className="min-h-12 w-full">
          {fromTill || expense ? 'Save' : value ? `Add ${formatMoney(value)}` : 'Add'}
        </Button>
      }
    >
      <form
        className="flex flex-col gap-5"
        onSubmit={(event) => {
          event.preventDefault()
          save()
        }}
      >
        {!fromTill && (
          <div>
            <label htmlFor="expense-amount" className={LABEL}>
              How much
            </label>
            <MoneyInput
              id="expense-amount"
              placeholder={`${currencySign()}0`}
              value={amount}
              onValue={setAmount}
              className="h-12 w-full rounded-md border-2 border-neutral-300 px-3 text-xl font-semibold tabular-nums focus:border-primary-600 focus:outline-none"
            />
          </div>
        )}

        <fieldset>
          <legend className={LABEL}>What for</legend>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="What for">
            {EXPENSE_KINDS.map((option) => (
              <Chip key={option.value} on={kind === option.value} onClick={() => setKind(option.value)}>
                {option.label}
              </Chip>
            ))}
            {!expense && (
              <Chip on={kind === 'STOCK'} onClick={() => setKind('STOCK')}>
                Stock
              </Chip>
            )}
          </div>
        </fieldset>

        {kind === 'STOCK' ? (
          <div className="rounded-lg border border-neutral-200 bg-neutral-50 p-4 text-sm text-neutral-700">
            <p>Record stock as Stock in. Its cost comes off your profit as you sell it, so adding it here would count it twice.</p>
            <Link to="/app/quick?mode=in" className={`${buttonClassName('secondary')} mt-3`}>
              Go to Stock in
            </Link>
          </div>
        ) : (
          !fromTill && (
            <>
              <fieldset>
                <legend className={LABEL}>What it pays for</legend>
                <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="What it pays for">
                  {COVERS.map((option) => (
                    <Chip key={option.value} on={covers === option.value} onClick={() => setCovers(option.value)}>
                      {option.label}
                    </Chip>
                  ))}
                </div>
                {covers === 'YEAR' && (
                  <p className="mt-2 text-sm text-neutral-600" data-year-share>
                    {value ? `Counts as ${formatMoney(value / 12)} a month for 12 months.` : 'Shared over 12 months.'}
                  </p>
                )}
                {covers === 'MONTHLY' && <p className="mt-2 text-sm text-neutral-600">Next month, you add it again with one tap.</p>}
              </fieldset>

              <div className={places.length > 0 ? 'grid grid-cols-1 gap-5 sm:grid-cols-2' : ''}>
                <div>
                  <label htmlFor="expense-date" className={LABEL}>
                    Paid on
                  </label>
                  <input
                    id="expense-date"
                    type="date"
                    value={paidOn}
                    max={toDateInputValue(new Date())}
                    onChange={(event) => setPaidOn(event.target.value)}
                    className={BOX}
                  />
                </div>
                {places.length > 0 && (
                  <div>
                    <label htmlFor="expense-branch" className={LABEL}>
                      Branch
                    </label>
                    <select id="expense-branch" value={place} onChange={(event) => setPlace(event.target.value)} className={BOX}>
                      {mayWhole && <option value={WHOLE}>Whole company</option>}
                      {places.map((one) => (
                        <option key={one.id} value={one.id}>
                          {one.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <div>
                <label htmlFor="expense-note" className={LABEL}>
                  Note{kind === 'OTHER' ? '' : ' (optional)'}
                </label>
                <input
                  id="expense-note"
                  value={note}
                  maxLength={300}
                  placeholder={kind === 'OTHER' ? 'What was it for?' : ''}
                  onChange={(event) => setNote(event.target.value)}
                  className={BOX}
                />
              </div>
            </>
          )
        )}

        {problem && (
          <p role="alert" className="text-sm text-danger-700">
            {problem}
          </p>
        )}

        {expense && !fromTill && (
          <div className="border-t border-neutral-200 pt-4">
            {removing ? (
              <div className="flex flex-wrap items-center gap-2">
                <p className="w-full text-sm text-neutral-700">Remove this expense from your figures?</p>
                <Button variant="danger" loading={busy} onClick={() => void run(() => expensesApi.remove(expense.id), 'Expense removed.')}>
                  Remove
                </Button>
                <Button variant="secondary" disabled={busy} onClick={() => setRemoving(false)}>
                  Keep it
                </Button>
              </div>
            ) : (
              <Button variant="quiet" disabled={busy} onClick={() => setRemoving(true)}>
                Remove this expense
              </Button>
            )}
          </div>
        )}
        {/* Enter saves from any box. */}
        <button type="submit" className="hidden" tabIndex={-1} aria-hidden="true" />
      </form>
    </Sheet>
  )
}

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: string }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={on}
      onClick={onClick}
      className={`min-h-11 rounded-lg border px-3 text-sm font-semibold focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:outline-none ${
        on ? 'border-primary-600 bg-primary-50 text-primary-800' : 'border-neutral-200 bg-white text-neutral-800 hover:bg-neutral-50'
      }`}
    >
      {children}
    </button>
  )
}
