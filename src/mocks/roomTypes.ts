import type { Establishment, EstablishmentDetails, RoomType, RoomTypeInput } from '@/domain/types'
import { bookings, establishments } from './db'
import { mockId } from './mock'

// Types de chambre et disponibilités des établissements de démonstration (back-office).
// Chaque établissement reçoit par défaut un type « Standard » dérivé de son prix et de sa capacité.

const store = new Map<string, RoomType[]>()
const details = new Map<string, Omit<EstablishmentDetails, 'roomTypes'>>()

const DEFAULT_DETAILS: Omit<EstablishmentDetails, 'roomTypes'> = { description: '', practicalInfo: '', checkInTime: '14:00', checkOutTime: '11:00' }

/** Types de chambre d'un établissement (créés à la volée pour les données de démo) */
export function roomTypesOf(e: Establishment): RoomType[] {
  let list = store.get(e.id)
  if (!list) {
    list = [{ id: `${e.id}-rt-1`, name: 'Standard', capacity: Math.max(1, Math.min(e.capacity, 4)), units: Math.max(1, Math.ceil(e.capacity / 4)), basePrice: e.pricePerNight, active: true, position: 0 }]
    store.set(e.id, list)
  }
  return list
}

export const detailsOf = (id: string) => details.get(id) ?? DEFAULT_DETAILS
export const setDetails = (id: string, patch: Partial<Omit<EstablishmentDetails, 'roomTypes'>>) => details.set(id, { ...detailsOf(id), ...patch })

/** Fiche courte recalculée comme l'API : prix = type actif le moins cher, capacité = Σ capacité × unités */
export function syncEstablishmentFromRooms(e: Establishment) {
  const active = roomTypesOf(e).filter((r) => r.active)
  e.pricePerNight = active.length ? Math.min(...active.map((r) => r.basePrice)) : 0
  e.capacity = active.reduce((s, r) => s + r.capacity * r.units, 0)
  e.updatedAt = new Date().toISOString()
}

export function addRoomType(e: Establishment, input: RoomTypeInput): RoomType {
  const list = roomTypesOf(e)
  const room: RoomType = { id: mockId('rt'), ...input, position: list.length }
  list.push(room)
  syncEstablishmentFromRooms(e)
  return room
}

export function findRoomType(roomTypeId: string): { establishment: Establishment; room: RoomType } | undefined {
  for (const e of establishments) {
    const room = roomTypesOf(e).find((r) => r.id === roomTypeId)
    if (room) return { establishment: e, room }
  }
  return undefined
}

export function updateRoomType(roomTypeId: string, patch: Partial<RoomTypeInput>): RoomType | undefined {
  const hit = findRoomType(roomTypeId)
  if (!hit) return undefined
  Object.assign(hit.room, patch)
  syncEstablishmentFromRooms(hit.establishment)
  return hit.room
}

/** Supprimé, ou seulement désactivé si des réservations y font référence (comme l'API) */
export function removeRoomType(roomTypeId: string): 'deleted' | 'deactivated' | 'inUse' | 'notFound' {
  const hit = findRoomType(roomTypeId)
  if (!hit) return 'notFound'
  const related = bookings.filter((b) => b.establishmentId === hit.establishment.id && b.roomType === hit.room.name)
  if (related.some((b) => ['pending', 'confirmed', 'modified'].includes(b.status))) return 'inUse'
  const list = roomTypesOf(hit.establishment)
  if (related.length) hit.room.active = false
  else list.splice(list.indexOf(hit.room), 1)
  syncEstablishmentFromRooms(hit.establishment)
  return related.length ? 'deactivated' : 'deleted'
}

/* ---------- Disponibilités ---------- */

export type AvailabilityDay = { available: number; booked: number; closed: boolean }

/** Suite déterministe pour des fermetures de démo stables d'un rendu à l'autre */
const hash = (s: string) => {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return (h >>> 0) / 4294967295
}

/** Nuits occupées par les réservations actives de ce type de chambre (date locale yyyy-MM-dd) */
function bookedNights(e: Establishment, room: RoomType) {
  const nights = new Map<string, number>()
  for (const b of bookings) {
    if (b.establishmentId !== e.id || b.roomType !== room.name || !['pending', 'confirmed', 'modified', 'completed'].includes(b.status)) continue
    const d = new Date(b.checkIn)
    const end = new Date(b.checkOut)
    for (; d < end; d.setDate(d.getDate() + 1)) {
      const key = d.toLocaleDateString('en-CA')
      nights.set(key, (nights.get(key) ?? 0) + 1)
    }
  }
  return nights
}

/** Occupation jour par jour d'un type de chambre sur [from, to] (fermetures simulées pour la démo) */
export function availabilityDays(e: Establishment, room: RoomType, from: string, to: string): Record<string, AvailabilityDay> {
  const booked = bookedNights(e, room)
  const out: Record<string, AvailabilityDay> = {}
  const d = new Date(`${from}T00:00:00`)
  const end = new Date(`${to}T00:00:00`)
  for (; d <= end; d.setDate(d.getDate() + 1)) {
    const key = d.toLocaleDateString('en-CA')
    const closed = !room.active || hash(`${room.id}|${key}`) < 0.06
    const taken = Math.min(room.units, booked.get(key) ?? 0)
    out[key] = { available: closed ? 0 : room.units - taken, booked: taken, closed }
  }
  return out
}
