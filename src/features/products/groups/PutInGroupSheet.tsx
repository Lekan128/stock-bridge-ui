import { useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Button } from '@/components/Button'
import { Sheet } from '@/components/Sheet'
import { useToast } from '@/components/useToast'
import { isAppError } from '@/types/api'
import { productGroupsApi } from '@/features/products/groups/api'
import { GroupField } from '@/features/products/groups/GroupField'
import type { ProductInGroup } from '@/features/products/groups/types'
import { GROUPS_KEY, useProductGroups } from '@/features/products/groups/useProductGroups'

/**
 * Ticked products › Put in a group (GADGET_SELLERS_PLAN.md §9.10). A product has one group, so any already in another
 * are named before saving, with where they go: nothing moves silently. Only while Groups is on.
 */
export function PutInGroupSheet({ productIds, onClose, onDone }: { productIds: string[]; onClose: () => void; onDone: () => void }) {
  const { showToast } = useToast()
  const queryClient = useQueryClient()
  const { groups, loading, upsert } = useProductGroups(true)
  const [groupId, setGroupId] = useState('')
  const [current, setCurrent] = useState<ProductInGroup[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [ids] = useState(productIds)

  useEffect(() => {
    let live = true
    productGroupsApi
      .groupsOf(ids)
      .then((rows) => live && setCurrent(rows))
      .catch(() => live && setCurrent([]))
    return () => {
      live = false
    }
  }, [ids])

  const chosen = groups.find((group) => group.id === groupId)
  const moving = chosen ? current.filter((row) => row.groupId !== chosen.id) : []
  const count = ids.length === 1 ? '1 product' : `${ids.length} products`

  async function save() {
    if (!chosen) return
    setBusy(true)
    setError(null)
    try {
      const result = await productGroupsApi.place(chosen.id, ids)
      upsert(result.group)
      void queryClient.invalidateQueries({ queryKey: GROUPS_KEY })
      showToast(`${result.placed === 1 ? '1 product' : `${result.placed} products`} put in ${chosen.name}.`, 'success')
      onDone()
    } catch (err) {
      setError(isAppError(err) ? err.message : 'That didn’t save. Try again.')
      setBusy(false)
    }
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title={`Put ${count} in a group`}
      subtitle="They show as one card on shared links, each as an option."
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={() => void save()} loading={busy} disabled={!chosen}>
            {chosen ? `Put in ${chosen.name}` : 'Put in a group'}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-3">
        <GroupField value={groupId} onChange={setGroupId} groups={groups} loading={loading} canCreate onCreated={upsert} />
        {moving.length > 0 && chosen && (
          <p className="rounded-md border border-warning-200 bg-warning-50 px-3 py-2 text-sm text-warning-800" data-moving>
            {moving.length === 1 ? (
              <>
                <b className="font-semibold">{moving[0].productName}</b> is in <b className="font-semibold">{moving[0].groupName}</b> now.
                It’ll move to {chosen.name}.
              </>
            ) : (
              <>
                {moving.length} of these are in other groups now (
                {[...new Set(moving.map((row) => row.groupName))].slice(0, 3).join(', ')}
                {new Set(moving.map((row) => row.groupName)).size > 3 ? '…' : ''}). They’ll move to {chosen.name}.
              </>
            )}
          </p>
        )}
        {error && <p className="text-sm text-danger-600">{error}</p>}
      </div>
    </Sheet>
  )
}
