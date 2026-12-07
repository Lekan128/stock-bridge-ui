import { useState } from 'react'
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowLeft,
  ArrowUpFromLine,
  PackageCheck,
  PackageMinus,
  PackagePlus,
  Pencil,
  Store,
  Users as UsersIcon,
} from 'lucide-react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ChartCard } from '@/components/analytics/ChartCard'
import { DateRangeControl } from '@/components/analytics/DateRangeControl'
import { defaultDateRange, granularityForRange, toApiDateTime, type DateRange } from '@/components/analytics/dateRange'
import { formatCompactCurrency, formatDateRange, formatNumber } from '@/components/analytics/formatters'
import { MovementsChart } from '@/components/analytics/MovementsChart'
import { StatCard } from '@/components/analytics/StatCard'
import { SummaryCardsSkeleton } from '@/components/analytics/SummaryCardsSkeleton'
import { TopProductsChart } from '@/components/analytics/TopProductsChart'
import type { TopProductsDirection, TopProductsMetric } from '@/components/analytics/types'
import { Badge } from '@/components/Badge'
import { Button } from '@/components/Button'
import { useToast } from '@/components/useToast'
import { superAdminApiClient } from '@/features/admin/api/superAdminApi'
import { ClientStatusBadge } from '@/features/admin/components/ClientStatusBadge'
import { DemoCompanyPanel } from '@/features/admin/components/DemoCompanyPanel'
import { EditClientModal } from '@/features/admin/components/EditClientModal'
import { ResetCatalogModal } from '@/features/admin/components/ResetCatalogModal'
import { SuspendClientDialog } from '@/features/admin/components/SuspendClientDialog'
import { TenantUsersPanel } from '@/features/admin/components/TenantUsersPanel'
import { formatDate, formatPaymentTerms } from '@/features/admin/formatters'
import { useClientAnalyticsSummary } from '@/features/admin/hooks/useClientAnalyticsSummary'
import { useClientDetail } from '@/features/admin/hooks/useClientDetail'
import { useClientMovementsOverTime } from '@/features/admin/hooks/useClientMovementsOverTime'
import { useClientTopProducts } from '@/features/admin/hooks/useClientTopProducts'
import type { SuperAdminClientDetail } from '@/features/admin/types'
import { ChangeSellingDialog } from '@/features/admin/components/ChangeSellingDialog'
import { CompanyCurrencyLine } from '@/features/admin/currencies/CompanyCurrencyLine'
import { isAppError } from '@/types/api'

const TOP_PRODUCTS_LIMIT = 8

export function AdminTenantDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { showToast } = useToast()
  const { client, setClient, loading, error } = useClientDetail(id)
  const [range, setRange] = useState<DateRange>(defaultDateRange)
  const [metric, setMetric] = useState<TopProductsMetric>('value')
  const [direction, setDirection] = useState<TopProductsDirection>('in')
  const [confirmSuspend, setConfirmSuspend] = useState(false)
  const [statusUpdating, setStatusUpdating] = useState(false)
  const [editing, setEditing] = useState(false)
  const [resettingCatalog, setResettingCatalog] = useState(false)
  const [changingSelling, setChangingSelling] = useState(false)
  const [changingMadeHere, setChangingMadeHere] = useState(false)
  const [sellingSaving, setSellingSaving] = useState(false)
  const [sellingError, setSellingError] = useState<string | null>(null)

  async function changeSelling(reason: string) {
    if (!client) return
    setSellingSaving(true)
    setSellingError(null)
    try {
      await superAdminApiClient.updateClientSelling(client.id, !client.sellsStock, reason)
      setClient({ ...client, sellsStock: !client.sellsStock })
      setChangingSelling(false)
    } catch (err) {
      setSellingError(isAppError(err) ? err.message : "Couldn't change it. Try again.")
    } finally {
      setSellingSaving(false)
    }
  }
  async function changeMadeHere(reason: string) {
    if (!client) return
    setSellingSaving(true)
    setSellingError(null)
    try {
      await superAdminApiClient.updateClientMadeHere(client.id, !client.sellsMadeHere, reason)
      setClient({ ...client, sellsMadeHere: !client.sellsMadeHere })
      setChangingMadeHere(false)
    } catch (err) {
      setSellingError(isAppError(err) ? err.message : "Couldn't change it. Try again.")
    } finally {
      setSellingSaving(false)
    }
  }
  // Bumped after a catalog reset so the analytics below refetch — the id and date range are
  // unchanged, so nothing else would tell them their data is gone.
  const [dataVersion, setDataVersion] = useState(0)

  const params = { from: toApiDateTime(range.from), to: toApiDateTime(range.to) }
  const granularity = granularityForRange(range.from, range.to)
  const rangeLabel = formatDateRange(range.from, range.to)

  const { data: summary, loading: summaryLoading, error: summaryError } = useClientAnalyticsSummary(id, params, dataVersion)
  const {
    data: movements,
    loading: movementsLoading,
    error: movementsError,
  } = useClientMovementsOverTime(id, { ...params, granularity }, dataVersion)
  const {
    data: topProducts,
    loading: topProductsLoading,
    error: topProductsError,
  } = useClientTopProducts(id, { ...params, by: metric, direction, limit: TOP_PRODUCTS_LIMIT }, dataVersion)

  async function handleActivate() {
    if (!client) return
    setStatusUpdating(true)
    try {
      const updated = await superAdminApiClient.updateClientStatus(client.id, true)
      setClient(updated)
      showToast(`${updated.name} reactivated.`, 'success')
    } catch (err) {
      showToast(isAppError(err) ? err.message : 'Could not reactivate this client.', 'error')
    } finally {
      setStatusUpdating(false)
    }
  }

  function handleEditSuccess(updated: SuperAdminClientDetail) {
    const renamed = client !== null && updated.slug !== client.slug
    setClient(updated)
    setEditing(false)
    showToast(
      renamed
        ? `${updated.name} updated. Its login identifier is now "${updated.slug}" — tell its users.`
        : `${updated.name} updated.`,
      'success',
    )
  }

  async function handleConfirmSuspend() {
    if (!client) return
    setStatusUpdating(true)
    try {
      const updated = await superAdminApiClient.updateClientStatus(client.id, false)
      setClient(updated)
      setConfirmSuspend(false)
      showToast(`${updated.name} suspended.`, 'success')
    } catch (err) {
      showToast(isAppError(err) ? err.message : 'Could not suspend this client.', 'error')
    } finally {
      setStatusUpdating(false)
    }
  }

  if (loading) {
    return (
      <div className="rounded-lg border border-neutral-200 bg-white p-10 text-center text-sm text-neutral-500">
        Loading…
      </div>
    )
  }

  if (error || !client) {
    return (
      <div className="rounded-md border border-danger-200 bg-danger-50 px-4 py-3 text-sm text-danger-700">
        {error ?? 'Client not found.'}
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={() => navigate('/admin/tenants')}
            aria-label="Back to tenants"
            className="mt-0.5 rounded-md p-1.5 text-neutral-500 hover:bg-neutral-100"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-semibold text-neutral-900 lg:text-2xl">{client.name}</h1>
              <ClientStatusBadge active={client.active} />
              {client.platformOwner && (
                <Badge variant="info">
                  <Store className="h-3 w-3" aria-hidden="true" />
                  Platform owner
                </Badge>
              )}
              {client.demo && <Badge variant="info">Demo</Badge>}
            </div>
            <p className="mt-0.5 text-sm text-neutral-500">
              {client.slug} · {client.adminEmail}
              {client.phone ? ` · ${client.phone}` : ''} · Created {formatDate(client.createdAt)}
            </p>
            <div className="mt-1.5">
              <CompanyCurrencyLine client={client} onChanged={setClient} />
            </div>
            <p className="mt-1.5 flex flex-wrap items-center gap-2 text-sm text-neutral-500">
              <Badge variant={client.paymentTerms === 'PAY_ON_DELIVERY_ALLOWED' ? 'success' : 'neutral'}>
                {formatPaymentTerms(client.paymentTerms)}
              </Badge>
              <Badge variant={client.sellsStock ? 'success' : 'neutral'}>{client.sellsStock ? 'Sells from stock' : 'Does not sell'}</Badge>
              {client.sellsStock && client.sellsMadeHere && <Badge variant="success">Sells things they make</Badge>}
              {/* ProcurePal is the one tenant whose users a super admin may write, and this is
                  the only screen that knows which row that is. */}
              {client.platformOwner && (
                <Link to="/admin/procurepal-users" className="text-sm font-medium text-primary-700 hover:underline">
                  Manage ProcurePal users →
                </Link>
              )}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" onClick={() => setEditing(true)}>
            <Pencil className="h-4 w-4" />
            Edit
          </Button>
          <Button variant="secondary" onClick={() => setResettingCatalog(true)}>
            Clear catalog
          </Button>
          <Button variant="secondary" onClick={() => setChangingSelling(true)}>
            {client.sellsStock ? 'Turn off selling' : 'Turn on selling'}
          </Button>
          {/* "Sell things you make" (V90): only once they sell. */}
          {client.sellsStock && (
            <Button variant="secondary" onClick={() => setChangingMadeHere(true)}>
              {client.sellsMadeHere ? 'Turn off things they make' : 'Turn on things they make'}
            </Button>
          )}
          {client.active ? (
            <Button variant="danger" onClick={() => setConfirmSuspend(true)}>
              Suspend
            </Button>
          ) : (
            <Button variant="secondary" loading={statusUpdating} onClick={() => void handleActivate()}>
              Activate
            </Button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard label="Active Users" value={formatNumber(client.activeUserCount)} icon={UsersIcon} />
        <StatCard label="Active Products" value={formatNumber(client.activeProductCount)} icon={PackageCheck} />
        <StatCard
          label="Low Stock"
          value={formatNumber(client.lowStockProductCount)}
          subtitle={client.lowStockProductCount > 0 ? 'Needs attention' : 'All stocked up'}
          icon={AlertTriangle}
          variant={client.lowStockProductCount > 0 ? 'warning' : 'default'}
        />
      </div>

      {!client.platformOwner && (
        <DemoCompanyPanel
          client={client}
          onChanged={setClient}
          onReset={() => {
            void superAdminApiClient.getClient(client.id).then(setClient)
            setDataVersion((v) => v + 1)
          }}
        />
      )}

      <TenantUsersPanel clientId={client.id} clientName={client.name} />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="text-base font-semibold text-neutral-900">Analytics</h2>
        <DateRangeControl value={range} onChange={setRange} />
      </div>

      {summaryLoading && !summary && <SummaryCardsSkeleton />}

      {summaryError && !summary && (
        <div className="rounded-md border border-danger-200 bg-danger-50 px-4 py-3 text-sm text-danger-700">
          {summaryError}
        </div>
      )}

      {summary && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <StatCard
            label="Stock In Value"
            value={formatCompactCurrency(summary.totalInValue)}
            subtitle={rangeLabel}
            icon={PackagePlus}
          />
          <StatCard
            label="Stock Out Value"
            value={formatCompactCurrency(summary.totalOutValue)}
            subtitle={rangeLabel}
            icon={PackageMinus}
          />
          <StatCard
            label="Units Moved In"
            value={formatNumber(summary.totalUnitsIn)}
            subtitle={rangeLabel}
            icon={ArrowDownToLine}
          />
          <StatCard
            label="Units Moved Out"
            value={formatNumber(summary.totalUnitsOut)}
            subtitle={rangeLabel}
            icon={ArrowUpFromLine}
          />
        </div>
      )}

      <ChartCard title="Movements over time" subtitle="Stock-in vs stock-out value">
        <MovementsChart data={movements} loading={movementsLoading} error={movementsError} granularity={granularity} />
      </ChartCard>

      <ChartCard title="Top products" subtitle="Ranked by value or quantity, in or out">
        <TopProductsChart
          data={topProducts}
          loading={topProductsLoading}
          error={topProductsError}
          metric={metric}
          onMetricChange={setMetric}
          direction={direction}
          onDirectionChange={setDirection}
        />
      </ChartCard>

      {editing && (
        <EditClientModal client={client} onClose={() => setEditing(false)} onSuccess={handleEditSuccess} />
      )}

      {client && (
        <ChangeSellingDialog
          open={changingSelling}
          clientName={client.name}
          sellsStock={client.sellsStock === true}
          submitting={sellingSaving}
          error={sellingError}
          onCancel={() => setChangingSelling(false)}
          onConfirm={(reason) => void changeSelling(reason)}
        />
      )}
      {client && (
        <ChangeSellingDialog
          madeHere
          open={changingMadeHere}
          clientName={client.name}
          sellsStock={client.sellsMadeHere === true}
          submitting={sellingSaving}
          error={sellingError}
          onCancel={() => setChangingMadeHere(false)}
          onConfirm={(reason) => void changeMadeHere(reason)}
        />
      )}
      {resettingCatalog && (
        <ResetCatalogModal
          client={client}
          onClose={() => setResettingCatalog(false)}
          onSuccess={(result) => {
            setResettingCatalog(false)
            showToast(result.message, 'success')
            // Everything on this page now describes a tenant that no longer has any of it.
            // Re-read the tenant rather than patching counts locally, and bump dataVersion so
            // the analytics do not sit there showing the stock that was just deleted.
            void superAdminApiClient.getClient(client.id).then(setClient)
            setDataVersion((v) => v + 1)
          }}
        />
      )}

      <SuspendClientDialog
        open={confirmSuspend}
        clientName={client.name}
        loading={statusUpdating}
        onConfirm={() => void handleConfirmSuspend()}
        onCancel={() => setConfirmSuspend(false)}
      />
    </div>
  )
}
