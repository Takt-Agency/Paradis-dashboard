import { Outlet, type RouteObject } from 'react-router-dom'
import type { AdminModule } from '@/auth/permissions'
import { RequireSpace } from '@/auth/RequireSpace'
import { AppShell } from '@/components/layout/AppShell'
import { NotFoundPage } from '@/pages/NotFoundPage'
import { ADMIN, ADMIN_NAV, ADMIN_PATHS } from './nav'
import { RequireAdminModule } from './RequireAdminModule'

/** Groupe de routes protégé par la permission « consulter » d'un module */
const guard = (module: AdminModule, children: RouteObject[]): RouteObject => ({
  element: (
    <RequireAdminModule module={module}>
      <Outlet />
    </RequireAdminModule>
  ),
  children,
})

// Back-office (CDC §16) — écrans chargés à la demande
export const adminRoutes: RouteObject = {
  path: ADMIN,
  element: (
    <RequireSpace role="admin">
      <AppShell space="admin" nav={ADMIN_NAV} namespace="admin" profilePath={ADMIN_PATHS.profile} />
    </RequireSpace>
  ),
  children: [
    guard('dashboard', [{ index: true, lazy: () => import('./pages/DashboardPage').then((m) => ({ Component: m.DashboardPage })) }]),
    guard('users', [
      { path: 'utilisateurs', lazy: () => import('./pages/UsersPage').then((m) => ({ Component: m.UsersPage })) },
      { path: 'utilisateurs/:id', lazy: () => import('./pages/UserDetailPage').then((m) => ({ Component: m.UserDetailPage })) },
    ]),
    guard('partners', [
      { path: 'partenaires', lazy: () => import('./pages/PartnersPage').then((m) => ({ Component: m.PartnersPage })) },
      { path: 'partenaires/:id', lazy: () => import('./pages/PartnerDetailPage').then((m) => ({ Component: m.PartnerDetailPage })) },
    ]),
    guard('catalog', [
      { path: 'etablissements', lazy: () => import('./pages/EstablishmentsPage').then((m) => ({ Component: m.EstablishmentsPage })) },
      { path: 'etablissements/disponibilites', lazy: () => import('./components/catalog/AdminAvailabilityPage').then((m) => ({ Component: m.AdminAvailabilityPage })) },
      { path: 'etablissements/:id', lazy: () => import('./pages/EstablishmentDetailPage').then((m) => ({ Component: m.EstablishmentDetailPage })) },
      { path: 'evenements', lazy: () => import('./pages/EventsPage').then((m) => ({ Component: m.EventsPage })) },
      { path: 'medias', lazy: () => import('./pages/MediaPage').then((m) => ({ Component: m.MediaPage })) },
    ]),
    guard('rentals', [{ path: 'locations', lazy: () => import('./pages/RentalsPage').then((m) => ({ Component: m.RentalsPage })) }]),
    guard('bookings', [
      { path: 'reservations', lazy: () => import('./pages/BookingsPage').then((m) => ({ Component: m.BookingsPage })) },
      { path: 'reservations/:id', lazy: () => import('./pages/BookingDetailPage').then((m) => ({ Component: m.BookingDetailPage })) },
    ]),
    guard('penalties', [{ path: 'penalites', lazy: () => import('./pages/PenaltiesPage').then((m) => ({ Component: m.PenaltiesPage })) }]),
    guard('payments', [{ path: 'paiements', lazy: () => import('./pages/PaymentsPage').then((m) => ({ Component: m.PaymentsPage })) }]),
    guard('claims', [
      { path: 'reclamations', lazy: () => import('./pages/ClaimsPage').then((m) => ({ Component: m.ClaimsPage })) },
      { path: 'reclamations/:id', lazy: () => import('./pages/ClaimDetailPage').then((m) => ({ Component: m.ClaimDetailPage })) },
    ]),
    guard('assistant', [{ path: 'assistant', lazy: () => import('./pages/AssistantPage').then((m) => ({ Component: m.AssistantPage })) }]),
    guard('referential', [
      { path: 'categories', lazy: () => import('./pages/CategoriesPage').then((m) => ({ Component: m.CategoriesPage })) },
      { path: 'contenus', lazy: () => import('./pages/ContentsPage').then((m) => ({ Component: m.ContentsPage })) },
    ]),
    guard('notifications', [{ path: 'notifications', lazy: () => import('./pages/EmailsPage').then((m) => ({ Component: m.EmailsPage })) }]),
    guard('roles', [
      { path: 'roles', lazy: () => import('./pages/RolesPage').then((m) => ({ Component: m.RolesPage })) },
      { path: 'parametres', lazy: () => import('./pages/SettingsPage').then((m) => ({ Component: m.SettingsPage })) },
    ]),
    guard('audit', [{ path: 'audit', lazy: () => import('./pages/AuditPage').then((m) => ({ Component: m.AuditPage })) }]),
    { path: 'profil', lazy: () => import('./pages/ProfilePage').then((m) => ({ Component: m.ProfilePage })) },
    { path: '*', element: <NotFoundPage inline /> },
  ],
}
