import { superAdminApi } from '@/api/superAdminClient'
import { keyBytes, payload, registration, supported } from '@/features/push/pushDevice'
import { isIos, isStandalone, startServiceWorker } from '@/pwa/serviceWorker'

/**
 * This phone's Talk to us alerts, for a super admin (V124): the app's own notification the moment a customer writes,
 * since the team has no Slack or Chat space and the paid WhatsApp API is out (owner, 2026-12-21).
 *
 * The browser has one push subscription per device; the workspace may use it too (kitchen tickets). Turning the team's
 * alerts off only stops the team's, so the subscription itself is left alone.
 */
export type TeamPushState = 'unsupported' | 'home-screen' | 'blocked' | 'off' | 'on'

const api = {
  key: () => superAdminApi.get<{ publicKey: string }>('/api/superadmin/push/key').then((r) => r.data.publicKey),
  check: (endpoint: string) =>
    superAdminApi.post<{ on: boolean }>('/api/superadmin/push/subscriptions/check', { endpoint }).then((r) => r.data.on),
  subscribe: (subscription: ReturnType<typeof payload>) =>
    superAdminApi.post<void>('/api/superadmin/push/subscriptions', subscription).then(() => undefined),
  unsubscribe: (endpoint: string) =>
    superAdminApi.delete<void>('/api/superadmin/push/subscriptions', { data: { endpoint } }).then(() => undefined),
  test: () => superAdminApi.post<void>('/api/superadmin/push/test').then(() => undefined),
}

function unsupported(): TeamPushState {
  return isIos() && !isStandalone() ? 'home-screen' : 'unsupported'
}

export async function teamPushState(): Promise<TeamPushState> {
  if (!supported()) return unsupported()
  // Super Admin may be the first page this browser opened: the worker that shows notifications starts here too.
  startServiceWorker({ install: true })
  const worker = await registration()
  if (!worker) return 'unsupported'
  if (Notification.permission === 'denied') return 'blocked'
  const existing = await worker.pushManager.getSubscription().catch(() => null)
  if (!existing || Notification.permission !== 'granted') return 'off'
  return (await api.check(existing.endpoint).catch(() => false)) ? 'on' : 'off'
}

export async function turnTeamPushOn(): Promise<TeamPushState> {
  if (!supported()) return unsupported()
  startServiceWorker({ install: true })
  const worker = await registration()
  if (!worker) return 'unsupported'
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') return permission === 'denied' ? 'blocked' : 'off'
  const key = await api.key()
  const existing = await worker.pushManager.getSubscription()
  const subscription = existing ?? (await worker.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key) }))
  await api.subscribe(payload(subscription))
  return 'on'
}

export async function turnTeamPushOff(): Promise<TeamPushState> {
  const worker = await registration()
  const existing = await worker?.pushManager.getSubscription().catch(() => null)
  if (existing) await api.unsubscribe(existing.endpoint)
  return 'off'
}

export const sendTeamTestAlert = api.test
