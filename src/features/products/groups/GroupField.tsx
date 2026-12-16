import { SearchablePicker } from '@/components/SearchablePicker'
import { productGroupsApi } from '@/features/products/groups/api'
import { GROUP_NAME_MAX_LENGTH, type ProductGroup } from '@/features/products/groups/types'

/**
 * The product form's optional "Group" (GADGET_SELLERS_PLAN.md §4): picked from a list, never typed, so "IPhone-13"
 * and "iPhone 13" can't become two groups. Search past seven; "+ New group" checks for the same name first.
 */
export function GroupField({
  value,
  onChange,
  groups,
  loading,
  canCreate,
  onCreated,
}: {
  value: string
  onChange: (groupId: string) => void
  groups: ProductGroup[]
  loading: boolean
  canCreate: boolean
  onCreated: (group: ProductGroup) => void
}) {
  return (
    <SearchablePicker
      id="groupId"
      label="Group"
      value={value}
      onChange={onChange}
      options={groups.map((group) => ({ id: group.id, name: group.name, detail: group.productCount ? String(group.productCount) : undefined }))}
      noneLabel="No group"
      noun="group"
      nounPlural="groups"
      loading={loading}
      canCreate={canCreate}
      onCreate={async (name) => {
        const made = await productGroupsApi.create(name)
        onCreated(made)
        return { id: made.id, name: made.name }
      }}
      newPlaceholder="Coke"
      maxNameLength={GROUP_NAME_MAX_LENGTH}
      hint="The same product in other sizes or colours, like a drink in 35cl and 50cl bottles. Shared links show them together."
    />
  )
}
