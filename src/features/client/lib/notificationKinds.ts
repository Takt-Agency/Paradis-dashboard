import type { IconDefinition } from '@fortawesome/fontawesome-svg-core'
import { faBell, faCalendarCheck, faCreditCard, faMessage } from '@fortawesome/free-regular-svg-icons'
import { faFileContract, faLifeRing, faTicket } from '@fortawesome/free-solid-svg-icons'

/** Catégories fonctionnelles des notifications (catalogue `templates.ts` du back-end) */
export type NotificationGroup = 'booking' | 'payment' | 'event' | 'rental' | 'claim' | 'messaging'

/** Icône par catégorie, pour la liste des notifications et les préférences */
export const GROUP_ICONS: Record<NotificationGroup, IconDefinition> = {
  booking: faCalendarCheck,
  payment: faCreditCard,
  event: faTicket,
  rental: faFileContract,
  claim: faLifeRing,
  messaging: faMessage,
}

/** Préfixes de clé → catégorie (bookingConfirmed → booking, rentReminder → rental, supportReplied → messaging…) */
const PREFIXES: [string, NotificationGroup][] = [
  ['booking', 'booking'],
  ['payment', 'payment'],
  ['refund', 'payment'],
  ['payout', 'payment'],
  ['event', 'event'],
  ['ticket', 'event'],
  ['rental', 'rental'],
  ['lease', 'rental'],
  ['amendment', 'rental'],
  ['inspection', 'rental'],
  ['rent', 'rental'],
  ['application', 'rental'],
  ['visit', 'rental'],
  ['deposit', 'rental'],
  ['listing', 'rental'],
  ['claim', 'claim'],
  ['messag', 'messaging'],
  ['newClientMessage', 'messaging'],
  ['support', 'messaging'],
  ['agent', 'messaging'],
]

/** Catégorie d'un type de notification, d'après son préfixe (undefined si inconnu) */
export function notificationGroup(kind?: string): NotificationGroup | undefined {
  if (!kind) return undefined
  return PREFIXES.find(([prefix]) => kind.startsWith(prefix))?.[1]
}

/** Icône d'une notification d'après son type ; cloche par défaut */
export const notificationIcon = (kind?: string): IconDefinition => {
  const group = notificationGroup(kind)
  return group ? GROUP_ICONS[group] : faBell
}
