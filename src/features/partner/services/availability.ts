import { addDays, differenceInCalendarDays, eachDayOfInterval, parseISO } from 'date-fns'
import type { Booking } from '@/domain/types'
import { api } from '@/lib/api'
import { bookings, establishments } from '@/mocks/db'
import { mockError, mockFieldsError, mockResponse, USE_MOCKS } from '@/mocks/mock'
import { dayKey } from '../lib/dates'
import { availabilityOverrides, demoRoomTypes } from '../mocks'
import type { AvailabilityData, AvailabilityUpdate, DayOverride, RoomTypeAvailability } from '../types'

// Calendrier de disponibilités d'un établissement, par type de chambre (CDC §15.2)

/** Réservations qui verrouillent le calendrier */
const LOCKING: Booking['status'][] = ['pending', 'confirmed', 'modified', 'completed']

/** Nuits occupées d'une réservation : de l'arrivée (incluse) au départ (exclu) */
export function bookedNights(checkIn: string, checkOut: string) {
  const start = parseISO(checkIn)
  const end = addDays(parseISO(checkOut), -1)
  if (end < start) return [dayKey(start)]
  return eachDayOfInterval({ start, end }).map(dayKey)
}

/** Démo : les réservations de la base partagée occupent le premier type de chambre de l'établissement */
function demoRoomCalendar(establishmentId: string, room: Omit<RoomTypeAvailability, 'overrides'>, first: boolean): RoomTypeAvailability {
  const overrides: Record<string, DayOverride> = structuredClone(availabilityOverrides(establishmentId, room.id))
  if (first) {
    for (const b of bookings.filter((x) => x.establishmentId === establishmentId && LOCKING.includes(x.status))) {
      for (const night of bookedNights(b.checkIn, b.checkOut)) overrides[night] = { ...overrides[night], booked: (overrides[night]?.booked ?? 0) + 1 }
    }
  }
  return { ...room, overrides }
}

export async function fetchAvailability(partnerId: string, establishmentId: string): Promise<AvailabilityData> {
  if (USE_MOCKS) {
    const e = establishments.find((x) => x.id === establishmentId && x.partnerId === partnerId)
    if (!e) return mockError('notFound')
    const rooms = demoRoomTypes(e)
    const roomTypes = rooms.map((r, i) => demoRoomCalendar(establishmentId, r, i === 0))
    const booked = bookings
      .filter((b) => b.establishmentId === establishmentId && LOCKING.includes(b.status))
      .map((b) => ({ bookingId: b.id, reference: b.reference, clientName: b.clientName, roomTypeId: rooms[0].id, units: 1, checkIn: b.checkIn, checkOut: b.checkOut, status: b.status }))
    return mockResponse({ establishmentId, pricePerNight: e.pricePerNight, capacity: e.capacity, roomTypeId: rooms[0].id, overrides: roomTypes[0].overrides, roomTypes, booked }, 250)
  }
  // Fenêtre affichée par le calendrier : 2 mois passés → 12 mois à venir, tous les types de chambre
  const now = new Date()
  const { data } = await api.get<AvailabilityData>(`/partner/establishments/${establishmentId}/availability`, {
    params: { from: dayKey(addDays(now, -60)), to: dayKey(addDays(now, 330)) },
  })
  return { ...data, roomTypes: data.roomTypes ?? [], booked: data.booked ?? [] }
}

/**
 * Ouvre / ferme une plage, y applique un prix ou un nombre d'unités, pour un type de chambre.
 * Fermer (ou baisser les unités sous le nombre réservé) une nuit réservée est refusé : 409 `datesBooked`, `fields.dates` (csv).
 */
export async function updateAvailability(partnerId: string, establishmentId: string, update: AvailabilityUpdate) {
  if (USE_MOCKS) {
    const e = establishments.find((x) => x.id === establishmentId && x.partnerId === partnerId)
    if (!e) return mockError('notFound')
    if (e.status === 'suspended') return mockError('readOnly')
    const rooms = demoRoomTypes(e).filter((r) => !update.roomTypeId || r.id === update.roomTypeId)
    if (rooms.length === 0) return mockError('notFound')
    const days = eachDayOfInterval({ start: parseISO(update.from), end: parseISO(update.to) }).map(dayKey)
    // Même règle que l'API : les nuits réservées ne peuvent pas être fermées ni réduites
    if (update.closed === true || typeof update.units === 'number') {
      const blocked = new Set<string>()
      for (const room of rooms) {
        const cal = demoRoomCalendar(establishmentId, room, room.id === demoRoomTypes(e)[0].id).overrides
        for (const key of days) {
          const booked = cal[key]?.booked ?? 0
          if (booked > 0 && (update.closed === true || (typeof update.units === 'number' && update.units < booked))) blocked.add(key)
        }
      }
      if (blocked.size) return mockFieldsError('datesBooked', { dates: [...blocked].toSorted().join(',') })
    }
    for (const room of rooms) {
      const overrides = availabilityOverrides(establishmentId, room.id)
      for (const key of days) {
        const o = { ...overrides[key] }
        if (update.closed !== undefined) o.closed = update.closed || undefined
        if (update.price !== undefined) o.price = update.price ?? undefined
        if (update.units !== undefined) o.units = update.units ?? undefined
        if (!o.closed && o.price === undefined && o.units === undefined) delete overrides[key]
        else overrides[key] = o
      }
    }
    return mockResponse({ changed: days.length }, 250)
  }
  await api.put(`/partner/establishments/${establishmentId}/availability`, update)
  return { changed: differenceInCalendarDays(parseISO(update.to), parseISO(update.from)) + 1 }
}
