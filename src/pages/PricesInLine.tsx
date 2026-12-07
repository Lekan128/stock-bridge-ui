import { useId, useState } from 'react'
import { WHATSAPP_URL } from '@/marketing/site'
import { currencyDecimals, currencyName, currencySign } from '@/utils/money'
import { PHONE_COUNTRIES } from '@/utils/country'

/**
 * Signup's "Prices in" line (SIGNUP_SETUP_PLAN.md step 2, owner 2026-12-07). Shown only when SuperAdmin has more than
 * Naira on; already filled in from the phone's time zone. "Change" opens the short list right here, no popup: a plain
 * list while it is short, with a search box past about 12. The currency is fixed after signup.
 */
export function PricesInLine({
  offered,
  value,
  onChange,
}: {
  offered: string[]
  value: string
  onChange: (code: string) => void
}) {
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState('')
  const listId = useId()
  const searchable = offered.length > 12
  const typed = search.trim().toLowerCase()
  const shown = searchable && typed
    ? offered.filter((code) => `${code} ${currencyName(code)} ${countriesOf(code)}`.toLowerCase().includes(typed))
    : offered

  return (
    <div className="text-sm">
      <p className="text-neutral-700">
        Prices in: <span className="font-medium text-neutral-900">{currencyName(value)} ({currencySign(value)})</span>
        {!open && (
          <>
            {' · '}
            <button
              type="button"
              onClick={() => setOpen(true)}
              aria-expanded={false}
              aria-controls={listId}
              className="font-medium text-primary-600 hover:underline"
            >
              Change
            </button>
          </>
        )}
      </p>
      {open && (
        <div id={listId} className="mt-2 rounded-lg border border-neutral-200 p-3">
          {searchable && (
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search currencies"
              aria-label="Search currencies"
              className="mb-2 w-full rounded-md border border-neutral-300 px-3 py-2 text-sm focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500"
            />
          )}
          <fieldset>
            <legend className="sr-only">Prices in</legend>
            <ul className="flex max-h-72 flex-col gap-1 overflow-y-auto">
              {shown.map((code) => (
                <li key={code}>
                  <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-md px-2 py-2 hover:bg-neutral-50">
                    <input
                      type="radio"
                      name={`${listId}-currency`}
                      value={code}
                      checked={code === value}
                      onChange={() => {
                        onChange(code)
                        setOpen(false)
                        setSearch('')
                      }}
                      className="mt-0.5 h-4 w-4 accent-[#08205B]"
                    />
                    <span>
                      <span className="block font-medium text-neutral-900">
                        {currencyName(code)} ({currencySign(code)})
                      </span>
                      <span className="block text-xs text-neutral-500">{subtitle(code)}</span>
                    </span>
                  </label>
                </li>
              ))}
              {shown.length === 0 && <li className="px-2 py-2 text-neutral-500">No currency matches that.</li>}
            </ul>
          </fieldset>
          <p className="mt-2 text-xs text-neutral-500">
            Your prices, sales and reports are kept in it, so it stays the same after signup.
          </p>
          <p className="mt-1 text-xs text-neutral-500">
            Using another currency?{' '}
            <a href={WHATSAPP_URL} target="_blank" rel="noreferrer" className="font-medium text-primary-600 hover:underline">
              Tell us on WhatsApp
            </a>{' '}
            and we&rsquo;ll add it.
          </p>
        </div>
      )}
    </div>
  )
}




function countriesOf(code: string): string {
  return PHONE_COUNTRIES.filter((country) => country.currency === code).map((country) => country.name).join(', ')
}

/** "Nigeria · with kobo", "Rwanda · whole francs, no cents". */
function subtitle(code: string): string {
  const where = countriesOf(code)
  const how =
    code === 'NGN'
      ? 'with kobo'
      : code === 'RWF'
        ? 'whole francs, no cents'
        : currencyDecimals(code) === 0
          ? 'whole amounts, no cents'
          : 'with cents'
  return where ? `${where} · ${how}` : how
}
