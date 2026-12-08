import { useOptionalWorkingBranch } from '@/features/branches/useWorkingBranch'
import { PERMISSIONS } from '@/auth/permissions'
import { Link } from 'react-router-dom'
import { useAuth } from '@/auth/useAuth'
import { ErrorState } from '@/components/ErrorState'
import { CompanyAccountFacts } from '@/features/company/components/CompanyAccountFacts'
import { CompanyLogo } from '@/features/company/components/CompanyLogo'
import { CompanyDetailsForm } from '@/features/company/components/CompanyDetailsForm'
import { CompanyDetailsReadOnly } from '@/features/company/components/CompanyDetailsReadOnly'
import { CompanySkeleton } from '@/features/company/components/CompanySkeleton'
import { useCompany } from '@/features/company/hooks/useCompany'
import { PageTrail } from '@/features/settings/parts'

/**
 * Open to every authenticated tenant user, matching GET /api/company, which carries no
 * permission check at all.
 *
 * The route is therefore NOT wrapped in RequirePermission: hiding the page from a storekeeper
 * would contradict a backend that deliberately lets them read it, and would leave them with
 * nowhere to look up the Business ID they need to tell a new colleague. Only the *edit
 * affordance* is gated — on MANAGE_COMPANY_PROFILE, which V7 grants to OWNER alone — and the
 * gate is the same permission list every other guard in the app reads. As always this is UI
 * hygiene: the server rejects the PUT regardless.
 */
export function CompanySettingsPage() {
  const { user } = useAuth()
  const { company, setCompany, loading, error, refetch } = useCompany()

  const permissions = user?.type === 'tenant' ? user.permissions : []
  const canEdit = permissions.includes(PERMISSIONS.MANAGE_COMPANY_PROFILE)
  // The one branch word a one-branch company sees (MULTI_BRANCH_UX_PLAN.md rule 1).
  const canManageBranches = permissions.includes(PERMISSIONS.MANAGE_BRANCHES)
  const mayAddArea = useOptionalWorkingBranch()?.mayAddArea ?? false

  return (
    <div className="flex flex-col gap-6">
      {/* "Company", the same word as the menu and its row in Settings (SETTINGS_WAYFINDING_PLAN.md §4.1). What the
        company uses (selling, tables, tabs...) is in Settings now; this page is the company's own: logo, name, Business ID. */}
      <div className="flex flex-col gap-1">
        <PageTrail parents={[{ label: 'Settings', to: '/app/settings' }]} title="Company" />
        <p className="text-sm text-neutral-500">
          {canEdit
            ? "Your company's details as Procurepaddy holds them."
            : "Your company's details as Procurepaddy holds them. Set by your company’s administrator."}
        </p>
      </div>

      {canManageBranches && (
        <Link
          to="/app/company/branches"
          className="flex items-center justify-between rounded-xl border border-neutral-200 bg-white px-4 py-3 hover:bg-neutral-50"
        >
          <span>
            <span className="block font-medium text-neutral-900">Branches</span>
            <span className="block text-sm text-neutral-600">
              {mayAddArea
                ? 'Add a branch, or areas inside one (Store, Kitchen, Bar). Rename and close the ones you have.'
                : 'Add a branch, or rename and close the ones you have.'}
            </span>
          </span>
          <span aria-hidden className="text-neutral-400">›</span>
        </Link>
      )}

      {loading && <CompanySkeleton />}

      {!loading && error && (
        <ErrorState title="Could not load your company" message={error} onRetry={refetch} />
      )}

      {!loading && !error && company && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="flex flex-col gap-6 lg:col-span-2">
            {canEdit ? (
              <CompanyDetailsForm
                company={company}
                onUpdated={setCompany}
                logo={<CompanyLogo company={company} canEdit={canEdit} onUpdated={setCompany} />}
              />
            ) : (
              <CompanyDetailsReadOnly company={company} logo={company.logoUrl != null ? <CompanyLogo company={company} canEdit={false} onUpdated={setCompany} /> : undefined} />
            )}
          </div>
          <CompanyAccountFacts company={company} />
        </div>
      )}
    </div>
  )
}
