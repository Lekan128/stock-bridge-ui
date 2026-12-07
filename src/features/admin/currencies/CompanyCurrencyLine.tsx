import { useState } from 'react'
import { Button } from '@/components/Button'
import { TextField } from '@/components/TextField'
import { superAdminApiClient } from '@/features/admin/api/superAdminApi'
import { currenciesApi, type SignupCurrency } from '@/features/admin/currencies/currenciesApi'
import type { SuperAdminClientDetail } from '@/features/admin/types'
import { isAppError } from '@/types/api'
import { currencyName, currencySign } from '@/utils/money'

/**
 * "Prices in Naira (₦) · Change" on a company's SuperAdmin page (SIGNUP_SETUP_PLAN.md step 2). The customer can never
 * change their currency; SuperAdmin can fix a wrong pick, but only before the company has prices, stock, sales or
 * orders. After that the line says why it is fixed. Change opens right here, no popup.
 */
export function CompanyCurrencyLine({
  client,
  onChanged,
}: {
  client: SuperAdminClientDetail
  onChanged: (client: SuperAdminClientDetail) => void
}) {
  const current = client.currency ?? 'NGN'
  const [list, setList] = useState<SignupCurrency[] | null>(null)
  const [open, setOpen] = useState(false)
  const [picked, setPicked] = useState(current)
  const [reason, setReason] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  function start() {
    setOpen(true)
    setPicked(current)
    setError(null)
    if (!list) {
      currenciesApi
        .list()
        .then(setList)
        .catch((err: unknown) => setError(isAppError(err) ? err.message : "Couldn't load the currencies."))
    }
  }

  async function save() {
    setSaving(true)
    setError(null)
    try {
      onChanged(await superAdminApiClient.changeClientCurrency(client.id, picked, reason))
      setOpen(false)
      setReason('')
    } catch (err) {
      setError(isAppError(err) ? err.message : "Couldn't change it. Try again.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="text-sm text-neutral-600">
      <p>
        Prices in{' '}
        <span className="font-medium text-neutral-900">
          {currencyName(current)} ({currencySign(current)})
        </span>
        {client.currencyFixedBecause ? (
          <> · {client.currencyFixedBecause}</>
        ) : (
          !open && (
            <>
              {' · '}
              <button type="button" onClick={start} className="font-medium text-primary-600 hover:underline">
                Change
              </button>
            </>
          )
        )}
      </p>
      {open && (
        <div className="mt-2 flex max-w-md flex-col gap-3 rounded-lg border border-neutral-200 bg-white p-3">
          <p className="text-xs text-neutral-500">
            Only to fix a wrong pick at signup. It can&rsquo;t change once the company has prices, stock, sales or orders.
          </p>
          <label className="flex flex-col gap-1">
            <span className="text-sm font-medium text-neutral-800">Currency</span>
            <select
              value={picked}
              onChange={(e) => setPicked(e.target.value)}
              disabled={!list}
              className="rounded-md border border-neutral-300 px-3 py-2 text-sm"
            >
              {(list ?? [{ code: current, sign: '' } as SignupCurrency]).map((row) => (
                <option key={row.code} value={row.code}>
                  {currencyName(row.code)} ({row.sign || row.code})
                  {row.onAtSignup ? '' : ' · off at signup'}
                </option>
              ))}
            </select>
          </label>
          <TextField
            label="Why"
            hint="Kept with the change."
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="They are in Kigali"
          />
          {error && (
            <p role="alert" className="text-sm text-red-700">
              {error}
            </p>
          )}
          <div className="flex gap-2">
            <Button onClick={() => void save()} loading={saving} disabled={picked === current || !reason.trim()}>
              Change to {currencyName(picked)}
            </Button>
            <Button variant="quiet" onClick={() => setOpen(false)} disabled={saving}>
              Cancel
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
