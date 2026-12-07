import { Navigate, Outlet } from 'react-router-dom'
import { useCurrentUser } from '@/auth/AuthProvider'
import { hasActivity } from '@/auth/permissions'
import type { PartnerActivity } from '@/domain/types'
import { PARTNER_PATHS } from '../nav'

// Les écrans d'une activité non exercée renvoient vers l'accueil de l'espace
export function RequireActivity({ activity }: { activity: PartnerActivity }) {
  const user = useCurrentUser()
  return hasActivity(user, activity) ? <Outlet /> : <Navigate to={PARTNER_PATHS.home} replace />
}
