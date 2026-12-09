import { faBuilding, faUser } from '@fortawesome/free-regular-svg-icons'
import {
  faBan,
  faCalendarCheck,
  faCalendarDays,
  faChartPie,
  faClockRotateLeft,
  faEnvelopeOpenText,
  faFileContract,
  faGears,
  faHandshake,
  faImages,
  faLayerGroup,
  faLifeRing,
  faMoneyBillTransfer,
  faNewspaper,
  faRobot,
  faTicket,
  faUserShield,
} from '@fortawesome/free-solid-svg-icons'
import type { NavSection } from '@/components/layout/nav'
import { canAdmin } from '@/auth/permissions'

export const ADMIN = '/admin'

export const ADMIN_PATHS = {
  home: ADMIN,
  users: `${ADMIN}/utilisateurs`,
  user: (id: string) => `${ADMIN}/utilisateurs/${id}`,
  partners: `${ADMIN}/partenaires`,
  partner: (id: string) => `${ADMIN}/partenaires/${id}`,
  establishments: `${ADMIN}/etablissements`,
  establishment: (id: string) => `${ADMIN}/etablissements/${id}`,
  availability: `${ADMIN}/etablissements/disponibilites`,
  bookings: `${ADMIN}/reservations`,
  booking: (id: string) => `${ADMIN}/reservations/${id}`,
  penalties: `${ADMIN}/penalites`,
  events: `${ADMIN}/evenements`,
  rentals: `${ADMIN}/locations`,
  claims: `${ADMIN}/reclamations`,
  claim: (id: string) => `${ADMIN}/reclamations/${id}`,
  assistant: `${ADMIN}/assistant`,
  payments: `${ADMIN}/paiements`,
  categories: `${ADMIN}/categories`,
  contents: `${ADMIN}/contenus`,
  media: `${ADMIN}/medias`,
  emails: `${ADMIN}/notifications`,
  roles: `${ADMIN}/roles`,
  settings: `${ADMIN}/parametres`,
  audit: `${ADMIN}/audit`,
  profile: `${ADMIN}/profil`,
}

// Chaque entrée n'apparaît que si le rôle de l'administrateur a accès au module (CDC §16.6)
export const ADMIN_NAV: NavSection[] = [
  {
    items: [{ to: ADMIN_PATHS.home, label: 'nav.dashboard', icon: faChartPie, end: true, visible: (u) => canAdmin(u, 'dashboard') }],
  },
  {
    title: 'nav.sectionAccounts',
    items: [
      { to: ADMIN_PATHS.users, label: 'nav.users', icon: faUser, visible: (u) => canAdmin(u, 'users') },
      { to: ADMIN_PATHS.partners, label: 'nav.partners', icon: faHandshake, visible: (u) => canAdmin(u, 'partners') },
    ],
  },
  {
    title: 'nav.sectionCatalog',
    items: [
      { to: ADMIN_PATHS.establishments, label: 'nav.establishments', icon: faBuilding, visible: (u) => canAdmin(u, 'catalog') },
      { to: ADMIN_PATHS.availability, label: 'nav.availability', icon: faCalendarDays, visible: (u) => canAdmin(u, 'catalog') },
      { to: ADMIN_PATHS.events, label: 'nav.events', icon: faTicket, visible: (u) => canAdmin(u, 'catalog') },
      { to: ADMIN_PATHS.rentals, label: 'nav.rentals', icon: faFileContract, visible: (u) => canAdmin(u, 'rentals') },
      { to: ADMIN_PATHS.media, label: 'nav.media', icon: faImages, visible: (u) => canAdmin(u, 'catalog') },
    ],
  },
  {
    title: 'nav.sectionOperations',
    items: [
      { to: ADMIN_PATHS.bookings, label: 'nav.bookings', icon: faCalendarCheck, visible: (u) => canAdmin(u, 'bookings') },
      { to: ADMIN_PATHS.penalties, label: 'nav.penalties', icon: faBan, visible: (u) => canAdmin(u, 'penalties') },
      { to: ADMIN_PATHS.payments, label: 'nav.payments', icon: faMoneyBillTransfer, visible: (u) => canAdmin(u, 'payments') },
    ],
  },
  {
    title: 'nav.sectionSupport',
    items: [
      { to: ADMIN_PATHS.claims, label: 'nav.claims', icon: faLifeRing, visible: (u) => canAdmin(u, 'claims') },
      { to: ADMIN_PATHS.assistant, label: 'nav.assistant', icon: faRobot, visible: (u) => canAdmin(u, 'assistant') },
    ],
  },
  {
    title: 'nav.sectionPlatform',
    items: [
      { to: ADMIN_PATHS.categories, label: 'nav.categories', icon: faLayerGroup, visible: (u) => canAdmin(u, 'referential') },
      { to: ADMIN_PATHS.contents, label: 'nav.contents', icon: faNewspaper, visible: (u) => canAdmin(u, 'referential') },
      { to: ADMIN_PATHS.emails, label: 'nav.emails', icon: faEnvelopeOpenText, visible: (u) => canAdmin(u, 'notifications') },
      { to: ADMIN_PATHS.roles, label: 'nav.roles', icon: faUserShield, visible: (u) => canAdmin(u, 'roles') },
      { to: ADMIN_PATHS.settings, label: 'nav.settings', icon: faGears, visible: (u) => canAdmin(u, 'roles') },
      { to: ADMIN_PATHS.audit, label: 'nav.audit', icon: faClockRotateLeft, visible: (u) => canAdmin(u, 'audit') },
    ],
  },
]

