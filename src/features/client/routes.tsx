import type { RouteObject } from 'react-router-dom'
import { RequireSpace } from '@/auth/RequireSpace'
import { AppShell } from '@/components/layout/AppShell'
import { NotFoundPage } from '@/pages/NotFoundPage'
import { ClientBottomNav } from './components/ClientBottomNav'
import { CLIENT, CLIENT_NAV, CLIENT_PATHS } from './nav'

// Espace Client (CDC §13) — écrans chargés à la demande
export const clientRoutes: RouteObject = {
  path: CLIENT,
  element: (
    <RequireSpace role="client">
      <AppShell space="client" nav={CLIENT_NAV} namespace="client" profilePath={CLIENT_PATHS.profile} bottomNav={<ClientBottomNav />} />
    </RequireSpace>
  ),
  children: [
    { index: true, lazy: () => import('./pages/HomePage').then((m) => ({ Component: m.HomePage })) },
    { path: 'reservations', lazy: () => import('./pages/BookingsPage').then((m) => ({ Component: m.BookingsPage })) },
    { path: 'reservations/:id', lazy: () => import('./pages/BookingDetailPage').then((m) => ({ Component: m.BookingDetailPage })) },
    { path: 'reservations/:id/modifier', lazy: () => import('./pages/BookingChangePage').then((m) => ({ Component: m.BookingChangePage })) },
    { path: 'billets', lazy: () => import('./pages/TicketsPage').then((m) => ({ Component: m.TicketsPage })) },
    { path: 'locations', lazy: () => import('./pages/RentalsPage').then((m) => ({ Component: m.RentalsPage })) },
    { path: 'locations/:id', lazy: () => import('./pages/LeaseDetailPage').then((m) => ({ Component: m.LeaseDetailPage })) },
    { path: 'reclamations', lazy: () => import('./pages/ClaimsPage').then((m) => ({ Component: m.ClaimsPage })) },
    { path: 'reclamations/nouvelle', lazy: () => import('./pages/NewClaimPage').then((m) => ({ Component: m.NewClaimPage })) },
    { path: 'reclamations/:id', lazy: () => import('./pages/ClaimDetailPage').then((m) => ({ Component: m.ClaimDetailPage })) },
    { path: 'messagerie', lazy: () => import('./pages/MessagesPage').then((m) => ({ Component: m.MessagesPage })) },
    { path: 'paiements', lazy: () => import('./pages/PaymentsPage').then((m) => ({ Component: m.PaymentsPage })) },
    { path: 'favoris', lazy: () => import('./pages/FavoritesPage').then((m) => ({ Component: m.FavoritesPage })) },
    { path: 'notifications', lazy: () => import('./pages/NotificationsPage').then((m) => ({ Component: m.NotificationsPage })) },
    { path: 'profil', lazy: () => import('./pages/ProfilePage').then((m) => ({ Component: m.ProfilePage })) },
    { path: '*', element: <NotFoundPage inline /> },
  ],
}
