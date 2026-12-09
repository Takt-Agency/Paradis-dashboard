import { addDays, differenceInCalendarDays, eachDayOfInterval, parseISO } from 'date-fns'
import type { Booking } from '@/domain/types'
import { api } from '@/lib/api'
import { bookings, establishments } from '@/mocks/db'
import { mockError, mockResponse, USE_MOCKS } from '@/mocks/mock'
import { dayKey } from '../lib/dates'
import { availabilityOverrides } from '../mocks'
import type { AvailabilityData, AvailabilityUpdate } from '../types'

// Calendrier de disponibilités d'un établissement (CDC §15.2)

/** Réservations qui verrouillent le calendrier */
const LOCKING: Booking['status'][] = ['confirmed', 'modified', 'completed']

/** Nuits occupées d'une réservation : de l'arrivée (incluse) au départ (exclu) */
export function bookedNights(checkIn: string, checkOut: string) {
  const start = parseISO(checkIn)
  const end = addDays(parseISO(checkOut), -1)
  if (end < start) return [dayKey(start)]
  return eachDayOfInterval({ start, end }).map(dayKey)
}

export async function fetchAvailability(partnerId: string, establishmentId: string): Promise<AvailabilityData> {
  if (USE_MOCKS) {
    const e = establishments.find((x) => x.id === establishmentId && x.partnerId === partnerId)
    if (!e) return mockError('notFound')
    const booked = bookings
      .filter((b) => b.establishmentId === establishmentId && LOCKING.includes(b.status))
      .map((b) => ({ bookingId: b.id, reference: b.reference, clientName: b.clientName, checkIn: b.checkIn, checkOut: b.checkOut, status: b.status }))
    return mockResponse({ establishmentId, pricePerNight: e.pricePerNight, capacity: e.capacity, overrides: availabilityOverrides(establishmentId), booked }, 250)
  }
  // Fenêtre affichée par le calendrier : 2 mois passés → 12 mois à venir (premier type de chambre)
  const now = new Date()
  const { data } = await api.get<AvailabilityData>(`/partner/establishments/${establishmentId}/availability`, {
    params: { from: dayKey(addDays(now, -60)), to: dayKey(addDays(now, 330)) },
  })
  return data
}

/** Ouvre / ferme une plage ou y applique un prix ; les nuits réservées restent inchangées */
export async function updateAvailability(partnerId: string, establishmentId: string, update: AvailabilityUpdate) {
  if (USE_MOCKS) {
    const e = establishments.find((x) => x.id === establishmentId && x.partnerId === partnerId)
    if (!e) return mockError('notFound')
    const locked = new Set(
      bookings.filter((b) => b.establishmentId === establishmentId && LOCKING.includes(b.status)).flatMap((b) => bookedNights(b.checkIn, b.checkOut)),
    )
    const overrides = availabilityOverrides(establishmentId)
    let changed = 0
    for (const d of eachDayOfInterval({ start: parseISO(update.from), end: parseISO(update.to) })) {
      const key = dayKey(d)
      if (locked.has(key)) continue
      const o = { ...overrides[key] }
      if (update.closed !== undefined) o.closed = update.closed || undefined
      if (update.price !== undefined) o.price = update.price ?? undefined
      if (!o.closed && o.price === undefined) delete overrides[key]
      else overrides[key] = o
      changed++
    }
    return mockResponse({ changed }, 250)
  }
  // Sans roomTypeId, l'API applique la plage à tous les types de chambre de l'établissement
  await api.put(`/partner/establishments/${establishmentId}/availability`, update)
  return { changed: differenceInCalendarDays(parseISO(update.to), parseISO(update.from)) + 1 }
}
