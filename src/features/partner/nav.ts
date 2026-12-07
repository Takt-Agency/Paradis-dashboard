import { faBell, faBuilding, faCalendar, faUser } from '@fortawesome/free-regular-svg-icons'
import { faBan, faCalendarCheck, faFileContract, faFolderOpen, faHouse, faHouseChimney, faLifeRing, faMoneyBillTransfer, faQrcode, faTicket } from '@fortawesome/free-solid-svg-icons'
import type { NavSection } from '@/components/layout/nav'
import { hasActivity } from '@/auth/permissions'

export const PARTNER = '/espace-partenaire'

export const PARTNER_PATHS = {
  home: PARTNER,
  establishments: `${PARTNER}/etablissements`,
  establishment: (id: string) => `${PARTNER}/etablissements/${id}`,
  newEstablishment: `${PARTNER}/etablissements/nouveau`,
  availability: `${PARTNER}/disponibilites`,
  bookings: `${PARTNER}/reservations`,
  booking: (id: string) => `${PARTNER}/reservations/${id}`,
  cancellations: `${PARTNER}/annulations`,
  events: `${PARTNER}/evenements`,
  event: (id: string) => `${PARTNER}/evenements/${id}`,
  editEvent: (id: string) => `${PARTNER}/evenements/${id}/modifier`,
  newEvent: `${PARTNER}/evenements/nouveau`,
  ticketControl: `${PARTNER}/controle-billets`,
  listings: `${PARTNER}/biens`,
  listing: (id: string) => `${PARTNER}/biens/${id}`,
  newListing: `${PARTNER}/biens/nouveau`,
  applications: `${PARTNER}/candidatures`,
  leases: `${PARTNER}/contrats`,
  payouts: `${PARTNER}/reversements`,
  claims: `${PARTNER}/reclamations`,
  claim: (id: string) => `${PARTNER}/reclamations/${id}`,
  notifications: `${PARTNER}/notifications`,
  profile: `${PARTNER}/profil`,
}

// Les sections s'affichent selon les activités du partenaire (CDC §15)
export const PARTNER_NAV: NavSection[] = [
  {
    items: [{ to: PARTNER_PATHS.home, label: 'nav.home', icon: faHouse, end: true }],
  },
  {
    title: 'nav.sectionHost',
    items: [
      { to: PARTNER_PATHS.establishments, label: 'nav.establishments', icon: faBuilding, visible: (u) => hasActivity(u, 'host') },
      { to: PARTNER_PATHS.availability, label: 'nav.availability', icon: faCalendar, visible: (u) => hasActivity(u, 'host') },
      { to: PARTNER_PATHS.bookings, label: 'nav.bookings', icon: faCalendarCheck, visible: (u) => hasActivity(u, 'host') },
    ],
  },
  {
    title: 'nav.sectionOrganizer',
    items: [
      { to: PARTNER_PATHS.events, label: 'nav.events', icon: faTicket, visible: (u) => hasActivity(u, 'organizer') },
      { to: PARTNER_PATHS.ticketControl, label: 'nav.ticketControl', icon: faQrcode, visible: (u) => hasActivity(u, 'organizer') },
    ],
  },
  {
    title: 'nav.sectionLandlord',
    items: [
      { to: PARTNER_PATHS.listings, label: 'nav.listings', icon: faHouseChimney, visible: (u) => hasActivity(u, 'landlord') },
      { to: PARTNER_PATHS.applications, label: 'nav.applications', icon: faFolderOpen, visible: (u) => hasActivity(u, 'landlord') },
      { to: PARTNER_PATHS.leases, label: 'nav.leases', icon: faFileContract, visible: (u) => hasActivity(u, 'landlord') },
    ],
  },
  {
    title: 'nav.sectionActivity',
    items: [
      { to: PARTNER_PATHS.payouts, label: 'nav.payouts', icon: faMoneyBillTransfer },
      { to: PARTNER_PATHS.cancellations, label: 'nav.cancellations', icon: faBan },
      { to: PARTNER_PATHS.claims, label: 'nav.claims', icon: faLifeRing },
    ],
  },
  {
    title: 'nav.sectionAccount',
    items: [
      { to: PARTNER_PATHS.notifications, label: 'nav.notifications', icon: faBell },
      { to: PARTNER_PATHS.profile, label: 'nav.profile', icon: faUser },
    ],
  },
]

