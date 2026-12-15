import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { Button } from '@/components/Button'
import { TextField } from '@/components/TextField'
import { isAppError } from '@/types/api'
import { normaliseName } from '@/utils/normaliseName'

/** One thing to pick: a category, a group. */
export interface PickerOption {
  id: string
  name: string
  /** A short line on the right, e.g. how many products are in it. */
  detail?: string
}

/** More than this many and the list gets a search box (GADGET_SELLERS_PLAN.md §4; the number can be tuned). */
export const PICKER_SEARCH_FROM = 7

/** Rows drawn at first and added each time the list is scrolled near its end. */
const PICKER_PAGE = 50

export interface SearchablePickerProps {
  /** The trigger button's id: the label points at it. */
  id: string
  label: string
  /** An option's id, or '' for none. */
  value: string
  onChange: (id: string) => void
  options: PickerOption[]
  /** What "nothing picked" is called: "No category". */
  noneLabel: string
  /** The thing in the singular and plural, lower case: "category", "categories". */
  noun: string
  nounPlural: string
  loading?: boolean
  hint?: ReactNode
  error?: string
  /** Whether "+ New …" is offered. */
  canCreate?: boolean
  /** Makes one on the server and returns it; its message is shown if it throws an app error. */
  onCreate?: (name: string) => Promise<PickerOption>
  /** The new-name box's example and limit. */
  newPlaceholder?: string
  maxNameLength?: number
}

type Row = { kind: 'none' } | { kind: 'option'; option: PickerOption } | { kind: 'new' }

/**
 * A pick-one list that stays easy when it gets long: opens in place under its button (no popup), shows a search box
 * once there are more than seven, draws 50 rows and more as you scroll, and finds names whatever their spacing,
 * dashes or capitals. "+ New …" checks for the same name first ("iPhone 13 is already a group. Use it?"), so a
 * second spelling of one name isn't made.
 *
 * It works from whatever `options` it's given, so a list kept on the phone (the query cache is saved to disk) works
 * without a connection; only making a new one needs it.
 */
export function SearchablePicker({
  id,
  label,
  value,
  onChange,
  options,
  noneLabel,
  noun,
  nounPlural,
  loading = false,
  hint,
  error,
  canCreate = false,
  onCreate,
  newPlaceholder,
  maxNameLength,
}: SearchablePickerProps) {
  const listId = useId()
  const hintId = `${id}-hint`
  const rootRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLUListElement>(null)

  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [shown, setShown] = useState(PICKER_PAGE)
  const [active, setActive] = useState(0)

  const [creating, setCreating] = useState(false)
  const [newName, setNewName] = useState('')
  const [createError, setCreateError] = useState<string | null>(null)
  const [sameAs, setSameAs] = useState<PickerOption | null>(null)
  const [saving, setSaving] = useState(false)

  const withSearch = options.length > PICKER_SEARCH_FROM
  const selected = options.find((option) => option.id === value)
  const key = normaliseName(query)

  const matches = useMemo(() => {
    if (!key) return options
    const hits = options.filter((option) => normaliseName(option.name).includes(key))
    // Names that start with what was typed come first.
    return [...hits.filter((o) => normaliseName(o.name).startsWith(key)), ...hits.filter((o) => !normaliseName(o.name).startsWith(key))]
  }, [options, key])
  const exact = key ? options.find((option) => normaliseName(option.name) === key) : undefined

  const rows: Row[] = [
    ...(key ? [] : [{ kind: 'none' } as Row]),
    ...matches.slice(0, shown).map((option) => ({ kind: 'option', option }) as Row),
    ...(canCreate && onCreate ? [{ kind: 'new' } as Row] : []),
  ]
  const more = matches.length - Math.min(matches.length, shown)

  useEffect(() => {
    if (!open) return
    function onPointerDown(event: PointerEvent) {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [open])

  useEffect(() => {
    if (!open) return
    if (withSearch) searchRef.current?.focus()
    else listRef.current?.focus()
  }, [open, withSearch])

  useEffect(() => {
    // Keep the highlighted row in view as the arrow keys move it.
    listRef.current?.querySelector<HTMLElement>(`[data-row="${active}"]`)?.scrollIntoView?.({ block: 'nearest' })
  }, [active])

  function openList() {
    setQuery('')
    setShown(PICKER_PAGE)
    const at = options.findIndex((option) => option.id === value)
    setActive(at >= 0 ? at + 1 : 0)
    setOpen(true)
  }

  function close(focusTrigger = true) {
    setOpen(false)
    if (focusTrigger) triggerRef.current?.focus()
  }

  function choose(row: Row) {
    if (row.kind === 'new') {
      startCreate(exact ? '' : query.trim())
      return
    }
    onChange(row.kind === 'none' ? '' : row.option.id)
    close()
  }

  function startCreate(name: string) {
    setOpen(false)
    setCreating(true)
    setNewName(name)
    setCreateError(null)
    setSameAs(null)
  }

  function cancelCreate() {
    setCreating(false)
    setSameAs(null)
    setCreateError(null)
    requestAnimationFrame(() => triggerRef.current?.focus())
  }

  async function create() {
    const name = newName.trim()
    if (!name) {
      setCreateError(`Type a name for the ${noun}.`)
      return
    }
    const existing = options.find((option) => normaliseName(option.name) === normaliseName(name))
    if (existing) {
      setSameAs(existing)
      setCreateError(null)
      return
    }
    if (!onCreate) return
    setSaving(true)
    setCreateError(null)
    try {
      const made = await onCreate(name)
      onChange(made.id)
      setCreating(false)
      requestAnimationFrame(() => triggerRef.current?.focus())
    } catch (err) {
      setCreateError(isAppError(err) ? err.message : `We could not add that ${noun}. Please try again.`)
    } finally {
      setSaving(false)
    }
  }

  function pickExisting(option: PickerOption) {
    onChange(option.id)
    setCreating(false)
    setSameAs(null)
    requestAnimationFrame(() => triggerRef.current?.focus())
  }

  function onListKeyDown(event: KeyboardEvent) {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setActive((at) => Math.min(rows.length - 1, at + 1))
      if (active >= rows.length - 3 && more > 0) setShown((n) => n + PICKER_PAGE)
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActive((at) => Math.max(0, at - 1))
    } else if (event.key === 'Home') {
      event.preventDefault()
      setActive(0)
    } else if (event.key === 'End') {
      event.preventDefault()
      setActive(rows.length - 1)
    } else if (event.key === 'Enter') {
      event.preventDefault()
      const row = rows[active]
      if (row) choose(row)
    } else if (event.key === 'Escape') {
      // Stop here, so Escape closes the list and not a sheet or form behind it.
      event.preventDefault()
      event.stopPropagation()
      close()
    } else if (event.key === 'Tab') {
      close(false)
    }
  }

  function onNameKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter') {
      // The picker sits inside the product form: Enter makes the new one instead of saving the product.
      event.preventDefault()
      void create()
    } else if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      cancelCreate()
    }
  }

  function onListScroll() {
    const list = listRef.current
    if (list && more > 0 && list.scrollTop + list.clientHeight >= list.scrollHeight - 48) setShown((n) => n + PICKER_PAGE)
  }

  if (creating) {
    return (
      <div>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
          <div className="flex-1 sm:max-w-xs">
            <TextField
              id={`${id}-new`}
              label={`New ${noun}`}
              placeholder={newPlaceholder}
              autoFocus
              maxLength={maxNameLength}
              value={newName}
              disabled={saving}
              error={createError ?? undefined}
              hint={sameAs ? undefined : 'Press Enter to add it.'}
              onChange={(event) => {
                setNewName(event.target.value)
                setSameAs(null)
              }}
              onKeyDown={onNameKeyDown}
            />
          </div>
          <div className="flex gap-2 sm:mt-7">
            <Button type="button" onClick={() => void create()} loading={saving} disabled={!!sameAs}>
              Add
            </Button>
            <Button type="button" variant="secondary" onClick={cancelCreate} disabled={saving}>
              Cancel
            </Button>
          </div>
        </div>
        {sameAs && (
          <div role="status" className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-md border border-primary-200 bg-primary-50 px-3 py-2 text-sm text-neutral-800 sm:max-w-md">
            <span className="flex-1">
              <strong className="font-semibold">{sameAs.name}</strong> is already a {noun}. Use it?
            </span>
            <Button type="button" onClick={() => pickExisting(sameAs)}>
              Use {sameAs.name}
            </Button>
          </div>
        )}
      </div>
    )
  }

  const activeId = open && rows[active] ? `${listId}-row-${active}` : undefined

  return (
    <div ref={rootRef}>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-neutral-700">
        {label}
      </label>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-invalid={!!error || undefined}
        aria-describedby={hint ? hintId : undefined}
        onClick={() => (open ? close() : openList())}
        onKeyDown={(event) => {
          if (!open && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
            event.preventDefault()
            openList()
          }
        }}
        className={`flex w-full items-center justify-between gap-2 rounded-md border bg-white px-3 py-2 text-left text-sm focus:border-primary-500 focus:ring-2 focus:ring-primary-100 focus:outline-none sm:max-w-xs ${
          error ? 'border-danger-500' : 'border-neutral-200'
        }`}
      >
        <span className={selected ? 'truncate text-neutral-900' : 'truncate text-neutral-500'}>
          {selected ? selected.name : value && loading ? 'Loading…' : noneLabel}
        </span>
        <svg aria-hidden="true" viewBox="0 0 20 20" className={`h-4 w-4 shrink-0 text-neutral-500 transition-transform ${open ? 'rotate-180' : ''}`}>
          <path d="M5 8l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      {open && (
        <div className="mt-1 overflow-hidden rounded-md border border-neutral-200 bg-white shadow-sm sm:max-w-xs">
          {withSearch && (
            <div className="border-b border-neutral-100 p-2">
              <input
                ref={searchRef}
                type="search"
                role="combobox"
                aria-label={`Search ${nounPlural}`}
                aria-expanded="true"
                aria-controls={listId}
                aria-activedescendant={activeId}
                aria-autocomplete="list"
                placeholder={`Search ${nounPlural}`}
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value)
                  setShown(PICKER_PAGE)
                  setActive(0)
                }}
                onKeyDown={onListKeyDown}
                className="w-full rounded-md border border-neutral-200 px-3 py-1.5 text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-primary-500 focus:ring-2 focus:ring-primary-100 focus:outline-none"
              />
            </div>
          )}
          <ul
            ref={listRef}
            id={listId}
            role="listbox"
            aria-label={label}
            tabIndex={withSearch ? -1 : 0}
            aria-activedescendant={withSearch ? undefined : activeId}
            onKeyDown={withSearch ? undefined : onListKeyDown}
            onScroll={onListScroll}
            className="max-h-72 overflow-y-auto py-1 focus:outline-none"
          >
            {rows.map((row, index) => {
              const isActive = index === active
              const base = `flex cursor-pointer items-center justify-between gap-3 px-3 py-2 text-sm ${isActive ? 'bg-primary-50' : ''}`
              if (row.kind === 'new') {
                return (
                  <li
                    key="new"
                    id={`${listId}-row-${index}`}
                    data-row={index}
                    role="option"
                    aria-selected={false}
                    onPointerMove={() => setActive(index)}
                    onClick={() => choose(row)}
                    className={`${base} border-t border-neutral-100 font-medium text-primary-700`}
                  >
                    {key && !exact ? `+ New ${noun} “${query.trim()}”` : `+ New ${noun}`}
                  </li>
                )
              }
              const picked = row.kind === 'none' ? value === '' : row.option.id === value
              return (
                <li
                  key={row.kind === 'none' ? 'none' : row.option.id}
                  id={`${listId}-row-${index}`}
                  data-row={index}
                  role="option"
                  aria-selected={picked}
                  onPointerMove={() => setActive(index)}
                  onClick={() => choose(row)}
                  className={`${base} ${row.kind === 'none' ? 'text-neutral-500' : 'text-neutral-900'}`}
                >
                  <span className={`truncate ${picked ? 'font-semibold' : ''}`}>{row.kind === 'none' ? noneLabel : row.option.name}</span>
                  {row.kind === 'option' && row.option.detail && <span className="shrink-0 text-xs text-neutral-500">{row.option.detail}</span>}
                </li>
              )
            })}
            {key && matches.length === 0 && (
              <li role="presentation" className="px-3 py-2 text-sm text-neutral-500">
                No {nounPlural} match “{query.trim()}”.
              </li>
            )}
            {more > 0 && (
              <li role="presentation" className="px-3 py-2 text-xs text-neutral-500">
                {more} more: scroll down or search.
              </li>
            )}
          </ul>
        </div>
      )}

      {hint && (
        <p id={hintId} className="mt-1.5 text-xs text-neutral-500">
          {hint}
        </p>
      )}
      {error && <p className="mt-1.5 text-xs text-danger-600">{error}</p>}
    </div>
  )
}
