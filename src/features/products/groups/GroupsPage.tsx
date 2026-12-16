import { useMemo, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRightLeft, ChevronRight, Pencil, Trash2 } from 'lucide-react'
import { PERMISSIONS } from '@/auth/permissions'
import { useAuth } from '@/auth/useAuth'
import { Button } from '@/components/Button'
import { ErrorState } from '@/components/ErrorState'
import { OverflowMenu } from '@/components/OverflowMenu'
import { SearchablePicker, PICKER_SEARCH_FROM } from '@/components/SearchablePicker'
import { Sheet } from '@/components/Sheet'
import { Spinner } from '@/components/Spinner'
import { TextField } from '@/components/TextField'
import { useToast } from '@/components/useToast'
import { productGroupsApi } from '@/features/products/groups/api'
import { GroupProductsSheet } from '@/features/products/groups/GroupProductsSheet'
import { GROUP_NAME_MAX_LENGTH, type ProductGroup } from '@/features/products/groups/types'
import { useGroupSettings, useProductGroups } from '@/features/products/groups/useProductGroups'
import { PageTrail } from '@/features/settings/parts'
import { isAppError } from '@/types/api'
import { normaliseName } from '@/utils/normaliseName'

const PAGE = 50

function productsText(count: number): string {
  return count === 1 ? '1 product' : `${count} products`
}

/**
 * Settings › Groups (GADGET_SELLERS_PLAN.md §4, §8): every group, with Rename, Move to another group (its products go
 * there and it's removed) and Remove group (its products stay, each on its own). The big changes open in a sheet from
 * the bottom on a phone and a panel on a laptop (owner, 2026-12-15), never a popup in the middle.
 */
export function GroupsPage() {
  const { user } = useAuth()
  const canManage = user?.type === 'tenant' && user.permissions.includes(PERMISSIONS.MANAGE_PRODUCTS)
  const { showToast } = useToast()
  const { on } = useGroupSettings()
  const { groups, loading, error, reload, upsert } = useProductGroups(true)

  const [query, setQuery] = useState('')
  const [shown, setShown] = useState(PAGE)
  const [newName, setNewName] = useState('')
  const [adding, setAdding] = useState(false)
  const [addError, setAddError] = useState<string | null>(null)
  const [sameAs, setSameAs] = useState<ProductGroup | null>(null)
  const [renaming, setRenaming] = useState<{ id: string; name: string; error: string | null; busy: boolean } | null>(null)
  const [moving, setMoving] = useState<ProductGroup | null>(null)
  const [removing, setRemoving] = useState<ProductGroup | null>(null)
  const [viewing, setViewing] = useState<ProductGroup | null>(null)

  const key = normaliseName(query)
  const matches = useMemo(() => (key ? groups.filter((group) => normaliseName(group.name).includes(key)) : groups), [groups, key])

  async function add(event: FormEvent) {
    event.preventDefault()
    const name = newName.trim()
    if (!name) return setAddError('Type a name for the group.')
    const existing = groups.find((group) => normaliseName(group.name) === normaliseName(name))
    if (existing) {
      setSameAs(existing)
      return setAddError(null)
    }
    setAdding(true)
    setAddError(null)
    try {
      const made = await productGroupsApi.create(name)
      upsert(made)
      setNewName('')
      showToast(`Group “${made.name}” added. Choose it on a product to put the product in it.`, 'success')
    } catch (err) {
      setAddError(isAppError(err) ? err.message : 'We could not add that group. Please try again.')
    } finally {
      setAdding(false)
    }
  }

  async function saveRename(event: FormEvent) {
    event.preventDefault()
    if (!renaming) return
    const name = renaming.name.trim()
    if (!name) return setRenaming({ ...renaming, error: 'Type a name for the group.' })
    const clash = groups.find((group) => group.id !== renaming.id && normaliseName(group.name) === normaliseName(name))
    if (clash) return setRenaming({ ...renaming, error: `“${clash.name}” is already a group. To put them together, use Move to another group.` })
    setRenaming({ ...renaming, busy: true, error: null })
    try {
      upsert(await productGroupsApi.rename(renaming.id, name))
      setRenaming(null)
    } catch (err) {
      setRenaming({ ...renaming, busy: false, error: isAppError(err) ? err.message : 'We could not rename it. Please try again.' })
    }
  }

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-5">
      <div className="flex flex-col gap-1">
        <PageTrail parents={[{ label: 'Settings', to: '/app/settings' }]} title="Groups" />
        <p className="text-sm text-neutral-600">
          The same product in different sizes or colours, kept together, like a drink in 35cl and 50cl bottles. Each one
          stays its own product, with its own stock and price.
        </p>
      </div>

      {!on && (
        <p className="rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm text-neutral-700">
          Groups is off, so products don’t show a Group to choose.{' '}
          <Link to="/app/settings#groups" className="font-medium text-primary-700 hover:underline">
            Turn it on in Settings
          </Link>
        </p>
      )}

      {/* Off means off (owner, 2026-12-16): no adding, renaming or moving until it's turned on. Products keep their
          group meanwhile, so turning it back on finds them together again. */}
      {on && canManage && (
        <form onSubmit={(event) => void add(event)} className="flex flex-col gap-2 rounded-lg border border-neutral-200 bg-white p-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
            <div className="flex-1">
              <TextField
                id="new-group"
                label="Add a group"
                placeholder="Coke"
                maxLength={GROUP_NAME_MAX_LENGTH}
                value={newName}
                disabled={adding}
                error={addError ?? undefined}
                onChange={(event) => {
                  setNewName(event.target.value)
                  setSameAs(null)
                }}
              />
            </div>
            <Button type="submit" loading={adding} className="sm:mt-7">
              Add
            </Button>
          </div>
          {sameAs && (
            <p role="status" className="text-sm text-neutral-700">
              <strong className="font-semibold">{sameAs.name}</strong> is already a group, so there’s nothing to add.
            </p>
          )}
        </form>
      )}

      {!on ? null : loading && groups.length === 0 ? (
        <div className="flex justify-center py-10">
          <Spinner />
        </div>
      ) : error && groups.length === 0 ? (
        <ErrorState message={error} onRetry={reload} />
      ) : groups.length === 0 ? (
        <p className="rounded-lg border border-neutral-200 bg-white px-4 py-8 text-center text-sm text-neutral-500">
          No groups yet. Add one above, or choose “+ New group” on a product.
        </p>
      ) : (
        <section aria-label="Your groups" className="flex flex-col gap-2">
          {groups.length > PICKER_SEARCH_FROM && (
            <input
              type="search"
              aria-label="Search groups"
              placeholder="Search groups"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value)
                setShown(PAGE)
              }}
              className="w-full rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm placeholder:text-neutral-400 focus:border-primary-500 focus:ring-2 focus:ring-primary-100 focus:outline-none sm:max-w-sm"
            />
          )}
          <ul className="divide-y divide-neutral-100 rounded-lg border border-neutral-200 bg-white">
            {matches.slice(0, shown).map((group) => (
              <li key={group.id} className="flex items-center gap-3 px-4 py-3" data-group-row={group.name}>
                {renaming?.id === group.id ? (
                  <form onSubmit={(event) => void saveRename(event)} className="flex flex-1 flex-col gap-2 sm:flex-row sm:items-start">
                    <div className="flex-1">
                      <TextField
                        id={`rename-${group.id}`}
                        label={`New name for ${group.name}`}
                        hideLabel
                        autoFocus
                        maxLength={GROUP_NAME_MAX_LENGTH}
                        value={renaming.name}
                        error={renaming.error ?? undefined}
                        onChange={(event) => setRenaming({ ...renaming, name: event.target.value, error: null })}
                      />
                    </div>
                    <div className="flex gap-2">
                      <Button type="submit" loading={renaming.busy}>
                        Save
                      </Button>
                      <Button type="button" variant="secondary" onClick={() => setRenaming(null)} disabled={renaming.busy}>
                        Cancel
                      </Button>
                    </div>
                  </form>
                ) : (
                  <>
                    {/* Tapping a group shows what's in it (owner, 2026-12-16). */}
                    <button
                      type="button"
                      onClick={() => setViewing(group)}
                      className="-my-1 flex min-w-0 flex-1 items-center gap-2 rounded-md py-1 text-left hover:text-primary-700"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-neutral-900">{group.name}</span>
                        <span className="block text-xs text-neutral-500">{productsText(group.productCount)}</span>
                      </span>
                      <ChevronRight className="h-4 w-4 shrink-0 text-neutral-400" aria-hidden="true" />
                    </button>
                    {canManage && (
                      <OverflowMenu
                        label={`More for ${group.name}`}
                        items={[
                          {
                            label: 'Rename',
                            icon: <Pencil className="h-4 w-4 text-neutral-500" aria-hidden="true" />,
                            onSelect: () => setRenaming({ id: group.id, name: group.name, error: null, busy: false }),
                          },
                          {
                            label: 'Move to another group',
                            icon: <ArrowRightLeft className="h-4 w-4 text-neutral-500" aria-hidden="true" />,
                            onSelect: () => setMoving(group),
                            disabled: groups.length < 2,
                          },
                          {
                            label: 'Remove group',
                            tone: 'danger',
                            icon: <Trash2 className="h-4 w-4" aria-hidden="true" />,
                            onSelect: () => setRemoving(group),
                          },
                        ]}
                      />
                    )}
                  </>
                )}
              </li>
            ))}
            {key && matches.length === 0 && <li className="px-4 py-3 text-sm text-neutral-500">No groups match “{query.trim()}”.</li>}
          </ul>
          {matches.length > shown && (
            <Button variant="secondary" onClick={() => setShown((n) => n + PAGE)} className="self-start">
              Show {Math.min(PAGE, matches.length - shown)} more
            </Button>
          )}
        </section>
      )}

      {moving && (
        <MoveSheet
          group={moving}
          groups={groups}
          onClose={() => setMoving(null)}
          onMoved={(target) => {
            setMoving(null)
            void reload()
            showToast(`${moving.name}’s products moved to ${target.name}, and ${moving.name} is removed.`, 'success')
          }}
        />
      )}
      {removing && (
        <RemoveSheet
          group={removing}
          onClose={() => setRemoving(null)}
          onRemoved={() => {
            setRemoving(null)
            void reload()
            showToast(`${removing.name} removed. Its products are still there, each on its own.`, 'success')
          }}
        />
      )}
      {viewing && <GroupProductsSheet group={viewing} onClose={() => setViewing(null)} />}
    </div>
  )
}

/** "Move to another group": pick where its products go; then this group is removed. */
function MoveSheet({
  group,
  groups,
  onClose,
  onMoved,
}: {
  group: ProductGroup
  groups: ProductGroup[]
  onClose: () => void
  onMoved: (target: ProductGroup) => void
}) {
  const [targetId, setTargetId] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const others = groups.filter((other) => other.id !== group.id)
  const target = others.find((other) => other.id === targetId)

  async function move() {
    if (!target) return setError('Choose the group to move them to.')
    setBusy(true)
    setError(null)
    try {
      await productGroupsApi.moveTo(group.id, target.id)
      onMoved(target)
    } catch (err) {
      setError(isAppError(err) ? err.message : 'We could not move them. Please try again.')
      setBusy(false)
    }
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title={`Move ${group.name}’s products`}
      subtitle={`${group.productCount === 0 ? 'Nothing to move: ' + group.name + ' has no products, and' : productsText(group.productCount) + (group.productCount === 1 ? ' goes' : ' go') + ' to the group you choose, and'} ${group.name} is removed.`}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={() => void move()} loading={busy} disabled={!target}>
            {target ? `Move to ${target.name}` : 'Move'}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-3">
        <SearchablePicker
          id="move-to-group"
          label="Move them to"
          value={targetId}
          onChange={setTargetId}
          options={others.map((other) => ({ id: other.id, name: other.name, detail: other.productCount ? String(other.productCount) : undefined }))}
          noneLabel="Choose a group"
          noun="group"
          nounPlural="groups"
        />
        {error && <p className="text-sm text-danger-600">{error}</p>}
      </div>
    </Sheet>
  )
}

/** "Remove group": said plainly that the products stay. */
function RemoveSheet({ group, onClose, onRemoved }: { group: ProductGroup; onClose: () => void; onRemoved: () => void }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function remove() {
    setBusy(true)
    setError(null)
    try {
      await productGroupsApi.remove(group.id)
      onRemoved()
    } catch (err) {
      setError(isAppError(err) ? err.message : 'We could not remove it. Please try again.')
      setBusy(false)
    }
  }

  return (
    <Sheet
      open
      onClose={onClose}
      size="sm"
      title={`Remove ${group.name}?`}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Keep it
          </Button>
          <Button variant="danger" onClick={() => void remove()} loading={busy}>
            Remove group
          </Button>
        </div>
      }
    >
      <p className="text-sm text-neutral-700">
        {group.productCount === 0 ? 'It has no products, so nothing else changes.' : group.productCount === 1 ? 'Its 1 product stays, with its stock and price. Only the group goes.' : `Its ${group.productCount} products stay, each on its own, with their stock and prices. Only the group goes.`}
      </p>
      {error && <p className="mt-2 text-sm text-danger-600">{error}</p>}
    </Sheet>
  )
}
