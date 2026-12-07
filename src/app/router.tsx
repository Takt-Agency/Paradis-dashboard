import { createBrowserRouter, Navigate } from 'react-router-dom'
import { useAuth } from '@/auth/AuthProvider'
import { FullPageSpinner } from '@/components/ui/Spinner'
import { adminRoutes } from '@/features/admin/routes'
import { clientRoutes } from '@/features/client/routes'
import { partnerRoutes } from '@/features/partner/routes'
import { defaultSpace, ROUTES } from '@/lib/routes'
import { LoginPage } from '@/pages/LoginPage'
import { NotFoundPage } from '@/pages/NotFoundPage'

// Racine : envoie vers l'espace de l'utilisateur, ou vers la connexion
function RootRedirect() {
  const { user, isLoading } = useAuth()
  if (isLoading) return <FullPageSpinner />
  return <Navigate to={user ? defaultSpace(user) : ROUTES.login} replace />
}

export const router = createBrowserRouter([
  { path: '/', element: <RootRedirect /> },
  { path: ROUTES.login, element: <LoginPage /> },
  clientRoutes,
  partnerRoutes,
  adminRoutes,
  { path: '*', element: <NotFoundPage /> },
])
