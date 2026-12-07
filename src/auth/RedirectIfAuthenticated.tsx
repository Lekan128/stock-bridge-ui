import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '@/auth/useAuth'
import { BootstrappingScreen } from '@/components/BootstrappingScreen'
import { visitorDemoMark } from '@/features/tryDemo/tryDemoApi'
import { DEFAULT_AUTHENTICATED_PATH, readRedirectParam } from '@/utils/redirectTarget'

/**
 * @param allowVisitorDemo signup only: someone signed in to a visitor demo may still open it, to make their own company
 *   from the demo (TRY_THE_DEMO_PLAN.md, version 3).
 */
export function RedirectIfAuthenticated({
  children,
  allowVisitorDemo = false,
  to = DEFAULT_AUTHENTICATED_PATH,
}: {
  children: ReactNode
  allowVisitorDemo?: boolean
  /** Where a signed-in visitor goes. Signup sends a new owner on to set-up, which passes anyone else to /app. */
  to?: string
}) {
  const { isAuthenticated, isBootstrapping, client } = useAuth()
  const location = useLocation()

  if (isBootstrapping) {
    return <BootstrappingScreen />
  }

  const inVisitorDemo = client?.id != null && client.id === visitorDemoMark()?.clientId
  if (isAuthenticated && !(allowVisitorDemo && inVisitorDemo)) {
    // Honour ?redirect= here too, not only after a form submit: an already-logged-in visitor who
    // follows a `/login?redirect=/checkout` link should land on checkout, not the dashboard.
    return <Navigate to={readRedirectParam(location.search) ?? to} replace />
  }

  return children
}
