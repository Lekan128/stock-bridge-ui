import { useCallback, useEffect, useState } from 'react'
import { Button } from '@/components/Button'
import { ErrorState } from '@/components/ErrorState'
import { Spinner } from '@/components/Spinner'
import { Switch } from '@/components/Switch'
import { TextField } from '@/components/TextField'
import { currenciesApi, type SignupCurrency } from '@/features/admin/currencies/currenciesApi'
import { formatDateTime } from '@/features/marketplace/formatters'
import { isAppError } from '@/types/api'
import { currencyName } from '@/utils/money'

/**
 * Currencies at signup - route `/admin/currencies` (SIGNUP_SETUP_PLAN.md step 2, owner 2026-12-07). The list people
 * pick from when they sign up. Naira is always on. Another starts off when added, so how it shows can be checked
 * first. One a company uses can be turned off for new signups but never removed. With only Naira on, signup shows
 * no currency at all.
 */
export function AdminCurrenciesPage() {
  const [rows, setRows] = useState<SignupCurrency[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  const load = useCallback(() => {
    setError(null)
    currenciesApi
      .list()
      .then(setRows)
      .catch((err: unknown) => setError(isAppError(err) ? err.message : "Couldn't load the currencies."))
  }, [])

  useEffect(load, [load])

  async function run(key: string, action: () => Promise<SignupCurrency[]>) {
    setBusy(key)
    setActionError(null)
    try {
      setRows(await action())
      return true
    } catch (err) {
      setActionError(isAppError(err) ? err.message : "Couldn't save.")
      return false
    } finally {
      setBusy(null)
    }
  }

  if (error) return <ErrorState message={error} onRetry={load} />
  if (!rows) {
    return (
      <div className="flex justify-center py-16">
        <Spinner size={28} />
      </div>
    )
  }

  const on = rows.filter((row) => row.onAtSignup).length

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-xl font-semibold text-neutral-900 lg:text-2xl">Currencies at signup</h1>
        <p className="mt-1 max-w-2xl text-sm text-neutral-600">
          What a new business can price in. It is picked once at signup and stays. Naira is always on.{' '}
          {on > 1
            ? 'Signup shows a “Prices in” line, filled in from the phone’s time zone.'
            : 'With only Naira on, signup shows no currency at all.'}
        </p>
      </div>

      <div className="overflow-x-auto rounded-xl border border-neutral-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-neutral-200 bg-neutral-50 text-xs font-medium text-neutral-600">
            <tr>
              <th scope="col" className="px-4 py-2.5">Currency</th>
              <th scope="col" className="px-4 py-2.5">Code</th>
              <th scope="col" className="px-4 py-2.5">Decimals</th>
              <th scope="col" className="px-4 py-2.5 text-right">Companies</th>
              <th scope="col" className="px-4 py-2.5">At signup</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-100">
            {rows.map((row) => (
              <tr key={row.code}>
                <td className="px-4 py-3 font-medium text-neutral-900">
                  {currencyName(row.code)} ({row.sign})
                  <span className="block text-xs font-normal text-neutral-500">Added {formatDateTime(row.addedAt)}</span>
                </td>
                <td className="px-4 py-3 font-mono text-neutral-700">{row.code}</td>
                <td className="px-4 py-3 text-neutral-700">
                  {row.decimals === 0 ? 'Whole amounts' : `${row.decimals} (${example(row)})`}
                </td>
                <td className="px-4 py-3 text-right tabular-nums text-neutral-700">{row.companies}</td>
                <td className="px-4 py-3">
                  {row.code === 'NGN' ? (
                    <span className="text-neutral-600">Always on</span>
                  ) : (
                    <span className="flex items-center gap-2">
                      <Switch
                        checked={row.onAtSignup}
                        disabled={busy != null}
                        label={`${row.code} at signup`}
                        onChange={(next) => void run(row.code, () => currenciesApi.setOnAtSignup(row.code, next))}
                      />
                      <span className="text-neutral-600">{row.onAtSignup ? 'On' : 'Off'}</span>
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <form
        className="flex flex-col gap-1.5"
        onSubmit={(e) => {
          e.preventDefault()
          const typed = code.trim().toUpperCase()
          if (!typed) return
          void run('add', () => currenciesApi.add(typed)).then((ok) => {
            if (ok) setCode('')
          })
        }}
      >
        <div className="flex items-end gap-2">
          <div className="w-32">
            <TextField
              label="Add a currency"
              aria-describedby="add-currency-hint"
              value={code}
              maxLength={3}
              autoCapitalize="characters"
              spellCheck={false}
              placeholder="KES"
              onChange={(e) => setCode(e.target.value.toUpperCase())}
            />
          </div>
          <Button type="submit" variant="secondary" disabled={busy != null || code.trim().length !== 3}>
            Add
          </Button>
        </div>
        <p id="add-currency-hint" className="text-xs text-neutral-500">
          Its three-letter code, like KES or GHS. It starts off at signup.
        </p>
      </form>
      {actionError && (
        <p role="alert" className="text-sm text-red-700">
          {actionError}
        </p>
      )}
    </div>
  )
}


function example(row: SignupCurrency): string {
  return `${row.sign.length > 1 ? `${row.sign} ` : row.sign}1,500.00`
}
