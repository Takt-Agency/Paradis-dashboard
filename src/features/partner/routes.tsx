import type { RouteObject } from 'react-router-dom'
import { RequireSpace } from '@/auth/RequireSpace'
import { NotFoundPage } from '@/pages/NotFoundPage'
import { RequireActivity } from './components/RequireActivity'
import { PARTNER } from './nav'
import { PartnerLayout } from './PartnerLayout'

// Espace Partenaire (CDC §15) — écrans chargés à la demande ; ceux d'une activité non exercée renvoient à l'accueil
export const partnerRoutes: RouteObject = {
  path: PARTNER,
  element: (
    <RequireSpace role="partner">
      <PartnerLayout />
    </RequireSpace>
  ),
  children: [
    { index: true, lazy: () => import('./pages/DashboardPage').then((m) => ({ Component: m.DashboardPage })) },
    {
      element: <RequireActivity activity="host" />,
      children: [
        { path: 'etablissements', lazy: () => import('./pages/EstablishmentsPage').then((m) => ({ Component: m.EstablishmentsPage })) },
        { path: 'etablissements/nouveau', lazy: () => import('./pages/EstablishmentEditPage').then((m) => ({ Component: m.EstablishmentEditPage })) },
        { path: 'etablissements/:id', lazy: () => import('./pages/EstablishmentEditPage').then((m) => ({ Component: m.EstablishmentEditPage })) },
        { path: 'disponibilites', lazy: () => import('./pages/AvailabilityPage').then((m) => ({ Component: m.AvailabilityPage })) },
        { path: 'reservations', lazy: () => import('./pages/BookingsPage').then((m) => ({ Component: m.BookingsPage })) },
        { path: 'reservations/:id', lazy: () => import('./pages/BookingDetailPage').then((m) => ({ Component: m.BookingDetailPage })) },
      ],
    },
    { path: 'annulations', lazy: () => import('./pages/CancellationsPage').then((m) => ({ Component: m.CancellationsPage })) },
    {
      element: <RequireActivity activity="organizer" />,
      children: [
        { path: 'evenements', lazy: () => import('./pages/EventsPage').then((m) => ({ Component: m.EventsPage })) },
        { path: 'evenements/nouveau', lazy: () => import('./pages/EventEditPage').then((m) => ({ Component: m.EventEditPage })) },
        { path: 'evenements/:id', lazy: () => import('./pages/EventDetailPage').then((m) => ({ Component: m.EventDetailPage })) },
        { path: 'evenements/:id/modifier', lazy: () => import('./pages/EventEditPage').then((m) => ({ Component: m.EventEditPage })) },
        { path: 'controle-billets', lazy: () => import('./pages/TicketControlPage').then((m) => ({ Component: m.TicketControlPage })) },
      ],
    },
    {
      element: <RequireActivity activity="landlord" />,
      children: [
        { path: 'biens', lazy: () => import('./pages/ListingsPage').then((m) => ({ Component: m.ListingsPage })) },
        { path: 'biens/nouveau', lazy: () => import('./pages/ListingEditPage').then((m) => ({ Component: m.ListingEditPage })) },
        { path: 'biens/:id', lazy: () => import('./pages/ListingEditPage').then((m) => ({ Component: m.ListingEditPage })) },
        { path: 'candidatures', lazy: () => import('./pages/ApplicationsPage').then((m) => ({ Component: m.ApplicationsPage })) },
        { path: 'contrats', lazy: () => import('./pages/LeasesPage').then((m) => ({ Component: m.LeasesPage })) },
      ],
    },
    { path: 'reversements', lazy: () => import('./pages/PayoutsPage').then((m) => ({ Component: m.PayoutsPage })) },
    { path: 'reclamations', lazy: () => import('./pages/ClaimsPage').then((m) => ({ Component: m.ClaimsPage })) },
    { path: 'reclamations/:id', lazy: () => import('./pages/ClaimDetailPage').then((m) => ({ Component: m.ClaimDetailPage })) },
    { path: 'notifications', lazy: () => import('./pages/NotificationsPage').then((m) => ({ Component: m.NotificationsPage })) },
    { path: 'profil', lazy: () => import('./pages/ProfilePage').then((m) => ({ Component: m.ProfilePage })) },
    { path: '*', element: <NotFoundPage inline /> },
  ],
}
