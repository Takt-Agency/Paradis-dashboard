import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import type { UserRole } from '@/domain/types'
import { FullPageSpinner } from '@/components/ui/Spinner'
import { ForbiddenPage } from '@/pages/ForbiddenPage'
import { ROUTES } from '@/lib/routes'
import { useAuth } from './AuthProvider'

// Protège un espace : sans session → connexion (avec retour), sans le rôle → page « accès refusé »
export function RequireSpace({ role, children }: { role: UserRole; children: ReactNode }) {
  const { user, isLoading } = useAuth()
  const location = useLocation()

  if (isLoading) return <FullPageSpinner />
  if (!user) {
    const back = encodeURIComponent(location.pathname + location.search)
    return <Navigate to={`${ROUTES.login}?redirection=${back}`} replace />
  }
  if (!user.roles.includes(role)) return <ForbiddenPage />
  return <>{children}</>
}
