import { faBell, faCalendarCheck, faCreditCard, faHeart, faMessage, faUser } from '@fortawesome/free-regular-svg-icons'
import { faFileContract, faHouse, faLifeRing, faTicket } from '@fortawesome/free-solid-svg-icons'
import type { NavSection } from '@/components/layout/nav'

export const CLIENT = '/espace-client'

export const CLIENT_PATHS = {
  home: CLIENT,
  bookings: `${CLIENT}/reservations`,
  booking: (id: string) => `${CLIENT}/reservations/${id}`,
  bookingChange: (id: string) => `${CLIENT}/reservations/${id}/modifier`,
  tickets: `${CLIENT}/billets`,
  rentals: `${CLIENT}/locations`,
  lease: (id: string) => `${CLIENT}/locations/${id}`,
  claims: `${CLIENT}/reclamations`,
  newClaim: `${CLIENT}/reclamations/nouvelle`,
  claim: (id: string) => `${CLIENT}/reclamations/${id}`,
  messages: `${CLIENT}/messagerie`,
  payments: `${CLIENT}/paiements`,
  notifications: `${CLIENT}/notifications`,
  favorites: `${CLIENT}/favoris`,
  profile: `${CLIENT}/profil`,
}

export const CLIENT_NAV: NavSection[] = [
  {
    items: [
      { to: CLIENT_PATHS.home, label: 'nav.home', icon: faHouse, end: true },
      { to: CLIENT_PATHS.bookings, label: 'nav.bookings', icon: faCalendarCheck },
      { to: CLIENT_PATHS.tickets, label: 'nav.tickets', icon: faTicket },
      { to: CLIENT_PATHS.rentals, label: 'nav.rentals', icon: faFileContract },
    ],
  },
  {
    title: 'nav.sectionSupport',
    items: [
      { to: CLIENT_PATHS.claims, label: 'nav.claims', icon: faLifeRing },
      { to: CLIENT_PATHS.messages, label: 'nav.messages', icon: faMessage },
    ],
  },
  {
    title: 'nav.sectionAccount',
    items: [
      { to: CLIENT_PATHS.payments, label: 'nav.payments', icon: faCreditCard },
      { to: CLIENT_PATHS.favorites, label: 'nav.favorites', icon: faHeart },
      { to: CLIENT_PATHS.notifications, label: 'nav.notifications', icon: faBell },
      { to: CLIENT_PATHS.profile, label: 'nav.profile', icon: faUser },
    ],
  },
]
