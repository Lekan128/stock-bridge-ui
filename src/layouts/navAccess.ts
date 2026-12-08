import { useAuth } from '@/auth/useAuth'
import { useOptionalWorkingBranch } from '@/features/branches/useWorkingBranch'
import { useSellingPolicy } from '@/features/selling/useSellingPolicy'
import { NAV_GROUPS, type NavGroup, type NavItem } from '@/layouts/navConfig'

/** What decides which screens someone is shown: the menu and Search use the same answer. */
export interface NavAccess {
  permissions: readonly string[]
  isPlatformOwner: boolean
  isVendor: boolean
  isSeller: boolean
  /** The marketplace is in Naira (V116): a company in another currency doesn't see it. */
  inNaira: boolean
  recordsSales: boolean
  isMultiBranch: boolean
  hasTickets: boolean
}

export function useNavAccess(): NavAccess {
  const { user, client, isPlatformOwner, isVendor, isSeller } = useAuth()
  const { recordsSales } = useSellingPolicy()
  const workingBranch = useOptionalWorkingBranch()
  return {
    permissions: user?.type === 'tenant' ? user.permissions : [],
    isPlatformOwner,
    isVendor,
    isSeller,
    inNaira: (client?.currency ?? 'NGN') === 'NGN',
    recordsSales,
    isMultiBranch: workingBranch?.isMultiBranch ?? false,
    hasTickets: (workingBranch?.branches ?? []).some((branch) => branch.ticketsOn),
  }
}

/** Whether this person's menu shows the item (inside a group they see). */
export function canSeeNavItem(item: NavItem, access: NavAccess): boolean {
  const { permissions } = access
  return (
    (!item.hideFromPlatformOwner || !access.isPlatformOwner) &&
    (!item.nairaOnly || access.inNaira) &&
    (!item.recordsSalesOnly || access.recordsSales) &&
    (!item.multiBranchOnly || access.isMultiBranch) &&
    (!item.ticketsOnly || access.hasTickets) &&
    (!item.anyOfPermissions || item.anyOfPermissions.some((code) => permissions.includes(code))) &&
    (!item.requiredPermission || permissions.includes(item.requiredPermission))
  )
}

/**
 * The menu's groups and items for this person.
 *
 * Two independent kinds of filter, and they are not interchangeable. The three group flags are about the COMPANY — is
 * it the platform owner, does it sell, is it a vendor — and none of them can be a permission: permissions hang off
 * global roles, so every tenant's OWNER holds MANAGE_MARKETPLACE* and MANAGE_DELIVERY_ADDRESSES whatever kind of
 * company they work for. See NavGroup for each flag's reasoning. The item filter is about the USER — which of this
 * group's screens is their job. Both are needed and neither is sufficient; this mirrors the two independent gates the
 * API puts on the same routes.
 */
export function visibleNavGroups(access: NavAccess): NavGroup[] {
  return NAV_GROUPS.filter((group) => !group.platformOwnerOnly || access.isPlatformOwner)
    .filter((group) => !group.sellerOnly || access.isSeller)
    .filter((group) => !group.hideFromVendors || !access.isVendor)
    .map((group) => ({ ...group, items: group.items.filter((item) => canSeeNavItem(item, access)) }))
    .filter((group) => group.items.length > 0)
}
