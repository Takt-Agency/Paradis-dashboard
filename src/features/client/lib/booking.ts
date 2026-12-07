import { differenceInCalendarDays, parseISO, subHours } from 'date-fns'
import type { Booking, BookingStatus } from '@/domain/types'
import { clientCancellationWindow, RULES, type CancellationWindow } from '@/domain/rules'
import { hoursUntil } from '@/lib/format'

export const ACTIVE_STATUSES: BookingStatus[] = ['confirmed', 'modified']
export const CANCELLED_STATUSES: BookingStatus[] = ['cancelledByClient', 'cancelledByPartner', 'cancelledByAdmin', 'refunding', 'refunded']

export type BookingTab = 'upcoming' | 'past' | 'cancelled'

/** Onglet de la liste « Mes réservations » */
export function bookingTab(b: Booking, now = new Date()): BookingTab {
  if (CANCELLED_STATUSES.includes(b.status)) return 'cancelled'
  if (b.status === 'completed' || b.status === 'expired' || parseISO(b.checkOut) <= now) return 'past'
  return 'upcoming'
}

export const nightsBetween = (checkIn: string, checkOut: string) => Math.max(1, differenceInCalendarDays(parseISO(checkOut), parseISO(checkIn)))

/** Ce que le client peut faire sur sa réservation, selon les délais 72 h / 48 h (CDC §10.3) */
export function bookingActions(b: Booking, now = new Date()) {
  const hours = hoursUntil(b.checkIn, now)
  const window: CancellationWindow = clientCancellationWindow(hours)
  const active = ACTIVE_STATUSES.includes(b.status) && hours > 0
  return {
    hours,
    window,
    active,
    canChange: active && window === 'free',
    canCancel: active && window !== 'locked',
    /** Fin de la modification / annulation gratuite */
    freeDeadline: subHours(parseISO(b.checkIn), RULES.clientFreeChangeHours),
    /** Fin de l'annulation possible (avec pénalité) */
    cancelDeadline: subHours(parseISO(b.checkIn), RULES.cancellationLimitHours),
  }
}

/** Date au format des champs <input type="date"> */
export const toDateInput = (iso: string) => {
  const d = parseISO(iso)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** Combine une date saisie (yyyy-MM-dd) et l'heure d'une date existante (heure d'arrivée / de départ) */
export function withTimeOf(date: string, timeSource: string) {
  const [y, m, d] = date.split('-').map(Number)
  const src = parseISO(timeSource)
  return new Date(y, m - 1, d, src.getHours(), src.getMinutes()).toISOString()
}
