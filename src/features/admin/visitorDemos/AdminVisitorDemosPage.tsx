import { useCallback, useEffect, useState } from 'react'
import { Button } from '@/components/Button'
import { ErrorState } from '@/components/ErrorState'
import { Spinner } from '@/components/Spinner'
import { visitorDemosApi, type VisitorDemosSummary } from '@/features/admin/visitorDemos/visitorDemosApi'
import { formatMinutes } from '@/features/tryDemo/tryDemoApi'
import { formatDateTime } from '@/features/marketplace/formatters'
import { isAppError } from '@/types/api'

const CHOICES = [30, 60, 120, 240, 480, 1440]

/**
 * Visitor demos - route `/admin/visitor-demos` (TRY_THE_DEMO_PLAN.md, version 1). The companies "Try the demo"
 * hands out: how many are ready, in use and waiting, today's visits, and the one setting - how long a demo may go
 * unused before it ends (owner, 2026-12-03: 2 hours by default, changeable here).
 */
export function AdminVisitorDemosPage() {
  const [summary, setSummary] = useState<VisitorDemosSummary | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [minutes, setMinutes] = useState<number | null>(null)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)

  const load = useCallback(() => {
    setError(null)
    visitorDemosApi
      .get()
      .then(setSummary)
      .catch((err: unknown) => setError(isAppError(err) ? err.message : "Couldn't load visitor demos."))
  }, [])

  useEffect(() => {
    load()
    const timer = window.setInterval(load, 15_000)
    return () => window.clearInterval(timer)
  }, [load])

  if (error) return <ErrorState message={error} onRetry={load} />
  if (!summary) {
    return (
      <div className="flex justify-center py-16">
        <Spinner size={28} />
      </div>
    )
  }

  const chosen = minutes ?? summary.idleMinutes
  const choices = CHOICES.includes(summary.idleMinutes) ? CHOICES : [...CHOICES, summary.idleMinutes].sort((a, b) => a - b)

  async function save() {
    setSaving(true)
    setSaveError(null)
    try {
      setSummary(await visitorDemosApi.setIdleMinutes(chosen))
      setMinutes(null)
    } catch (err) {
      setSaveError(isAppError(err) ? err.message : "Couldn't save.")
    } finally {
      setSaving(false)
    }
  }

  const tiles = [
    {
      label: 'Ready',
      value: `${summary.readyNow - summary.readyShops} of ${summary.ready} restaurants · ${summary.readyShops} of ${summary.shopReady} shops`,
    },
    { label: 'Being made', value: String(summary.filling) },
    { label: 'In use', value: String(summary.inUse) },
    { label: 'Waiting for one', value: String(summary.waiting) },
    { label: 'All demo companies', value: `${summary.readyNow + summary.filling + summary.inUse + summary.ending} of ${summary.maxTotal}` },
  ]

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-xl font-semibold text-neutral-900 lg:text-2xl">Visitor demos</h1>
        <p className="mt-1 max-w-2xl text-sm text-neutral-600">
          The demo restaurants visitors open from “Try the demo”, no signup. Each is one visitor’s own and is deleted when
          it ends. They aren’t listed under Tenants or counted in any figures.
        </p>
      </div>

      {!summary.available && (
        <p role="status" className="rounded-md border border-warning-200 bg-warning-50 px-4 py-3 text-sm text-warning-800">
          Visitors can’t start demos on this server: {summary.unavailableReason}
        </p>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {tiles.map((tile) => (
          <div key={tile.label} className="rounded-lg border border-neutral-200 bg-white p-4">
            <p className="text-sm text-neutral-600">{tile.label}</p>
            <p className="mt-1 text-2xl font-semibold text-neutral-900">{tile.value}</p>
          </div>
        ))}
      </div>
      {summary.fillStep && <p className="text-sm text-neutral-600">Making one now: {summary.fillStep}</p>}

      <div className="rounded-lg border border-neutral-200 bg-white p-4">
        <h2 className="font-semibold text-neutral-900">Today</h2>
        <p className="mt-1 text-sm text-neutral-700">
          {summary.startedToday} opened · {summary.endedToday} ended
          {summary.averageMinutesToday != null && ` · about ${summary.averageMinutesToday} min in a demo`}
        </p>
        <h2 className="mt-3 font-semibold text-neutral-900">Last 30 days</h2>
        <p className="mt-1 text-sm text-neutral-700">
          {summary.last30Days.opened} opened ({summary.last30Days.opened - summary.last30Days.openedShop} restaurant,{' '}
          {summary.last30Days.openedShop} shop) · {summary.last30Days.waited} waited for one ·{' '}
          {summary.last30Days.leftWaiting} left while waiting · {summary.last30Days.signedUp} made their own company
          {summary.last30Days.averageMinutes != null && ` · about ${summary.last30Days.averageMinutes} min in a demo`}
        </p>
        <p className="mt-1 text-xs text-neutral-500">
          Each visit is deleted a day after it ends; only these totals are kept.
        </p>
      </div>

      <div className="flex flex-col gap-3 rounded-lg border border-neutral-200 bg-white p-4">
        <h2 className="font-semibold text-neutral-900">End a demo after it’s unused for</h2>
        <p className="text-sm text-neutral-600">
          Counted from the visitor’s last tap or key. Whatever this says, a demo ends 24 hours after it opened. A change
          applies to demos already open.
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <select
            aria-label="End a demo after it’s unused for"
            value={chosen}
            onChange={(event) => setMinutes(Number(event.target.value))}
            className="rounded-md border border-neutral-300 px-2 py-1.5 text-sm"
          >
            {choices.map((choice) => (
              <option key={choice} value={choice}>
                {formatMinutes(choice)}
              </option>
            ))}
          </select>
          <Button variant="primary" loading={saving} disabled={chosen === summary.idleMinutes} onClick={() => void save()}>
            Save
          </Button>
        </div>
        {saveError && (
          <p role="alert" className="text-sm text-danger-700">
            {saveError}
          </p>
        )}
        {summary.changes.length > 0 && (
          <ul className="text-sm text-neutral-600">
            {summary.changes.map((change) => (
              <li key={change.at}>
                {formatDateTime(change.at)}: {formatMinutes(change.oldMinutes)} → {formatMinutes(change.newMinutes)}
                {change.by && ` by ${change.by}`}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
