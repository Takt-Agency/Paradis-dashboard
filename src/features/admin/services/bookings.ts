import { differenceInCalendarDays, parseISO } from 'date-fns'
import type { Booking, BookingStatus, Establishment } from '@/domain/types'
import { api } from '@/lib/api'
import { bookings, establishments, payments } from '@/mocks/db'
import { mockError, mockResponse, USE_MOCKS } from '@/mocks/mock'
import { CLIENT_LINKS, createRefundPayout, notifyUser } from '../demo/operations'
import type { Actor } from '../types'
import { logAudit } from './audit'

// Réservations vues par l'administration (CDC §9, §10, §16.4)

export type CancelMotive = 'forceMajeure' | 'fraud' | 'partnerBlocked' | 'other'
export const CANCEL_MOTIVES: CancelMotive[] = ['forceMajeure', 'fraud', 'partnerBlocked', 'other']

/** Statuts sur lesquels l'administration peut encore intervenir */
export const ACTIVE_STATUSES: BookingStatus[] = ['pending', 'confirmed', 'modified']
export const REHOUSABLE_STATUSES: BookingStatus[] = [...ACTIVE_STATUSES, 'cancelledByPartner']

export const nightsOf = (b: Pick<Booking, 'checkIn' | 'checkOut'>) => Math.max(1, differenceInCalendarDays(parseISO(b.checkOut), parseISO(b.checkIn)))

/** Origine d'une annulation : client, partenaire ou administration */
export const cancellationOrigin = (b: Booking) => b.cancellation?.by

const label = (b: Booking) => `${b.reference} · ${b.establishmentName}`
const find = (id: string) => bookings.find((b) => b.id === id)

export async function fetchBookings(): Promise<Booking[]> {
  if (USE_MOCKS) return mockResponse([...bookings].sort((a, b) => b.createdAt.localeCompare(a.createdAt)), 250)
  const { data } = await api.get<Booking[]>('/bookings')
  return data
}

export async function fetchBooking(id: string): Promise<Booking | null> {
  if (USE_MOCKS) return mockResponse(find(id) ?? null, 200)
  const { data } = await api.get<Booking>(`/bookings/${id}`)
  return data
}

/** Nouveau montant si les dates / voyageurs changent (prix par nuit conservé) */
export function repriceBooking(b: Booking, checkIn: string, checkOut: string) {
  const perNight = b.stayAmount / nightsOf(b)
  const stayAmount = Math.round(perNight * nightsOf({ checkIn, checkOut }))
  const serviceFee = Math.round(stayAmount * (b.serviceFee / Math.max(1, b.stayAmount)))
  return { stayAmount, serviceFee, total: stayAmount + serviceFee }
}

export type ModifyInput = { id: string; checkIn: string; checkOut: string; guests: number; reason: string }

export async function modifyBooking(input: ModifyInput, actor: Actor): Promise<Booking> {
  if (USE_MOCKS) {
    const b = find(input.id)
    if (!b) return mockError('notFound')
    b.versions.push({ at: new Date().toISOString(), checkIn: b.checkIn, checkOut: b.checkOut, guests: b.guests, total: b.total, note: input.reason })
    Object.assign(b, { checkIn: input.checkIn, checkOut: input.checkOut, guests: input.guests, status: 'modified' }, repriceBooking(b, input.checkIn, input.checkOut))
    logAudit(actor, 'bookingModify', { type: 'booking', id: b.id, label: label(b) }, input.reason)
    notifyUser(b.clientId, 'bookings.notify.modified', { reference: b.reference }, CLIENT_LINKS.booking(b.id))
    return mockResponse(b)
  }
  const { data } = await api.post<Booking>(`/bookings/${input.id}/modify`, input)
  return data
}

export type CancelInput = { id: string; motive: CancelMotive; reason: string; refundAmount: number }

/** Montant remboursé proposé par défaut selon le motif */
export function defaultRefund(b: Booking, motive: CancelMotive) {
  if (b.paymentStatus === 'pending' || b.paymentStatus === 'failed') return 0
  if (motive === 'fraud') return 0
  if (motive === 'other') return b.stayAmount
  return b.total
}

export async function cancelBooking(input: CancelInput, actor: Actor): Promise<Booking> {
  if (USE_MOCKS) {
    const b = find(input.id)
    if (!b) return mockError('notFound')
    const paid = b.paymentStatus !== 'pending' && b.paymentStatus !== 'failed'
    const amount = paid ? Math.min(Math.max(0, Math.round(input.refundAmount)), b.total) : 0
    b.status = 'cancelledByAdmin'
    b.cancellation = { by: 'admin', at: new Date().toISOString(), reason: input.reason, penalty: 0, forceMajeure: input.motive === 'forceMajeure' }
    if (amount > 0) {
      const payout = createRefundPayout(b.clientId, b.clientName, amount, b.reference)
      b.refund = { amount, status: payout.status }
      b.paymentStatus = amount >= b.total ? 'refunded' : 'partiallyRefunded'
      const payment = payments.find((p) => p.objectLabel === b.reference)
      if (payment) payment.status = b.paymentStatus
    }
    logAudit(actor, 'bookingCancel', { type: 'booking', id: b.id, label: label(b) }, input.reason)
    notifyUser(b.clientId, 'bookings.notify.cancelled', { reference: b.reference }, CLIENT_LINKS.booking(b.id))
    return mockResponse(b)
  }
  const { data } = await api.post<Booking>(`/bookings/${input.id}/cancel`, input)
  return data
}

/** Établissements équivalents disponibles : même ville, validés, capacité suffisante (démo) */
export async function fetchRehousingOptions(id: string): Promise<Establishment[]> {
  if (USE_MOCKS) {
    const b = find(id)
    if (!b) return mockResponse([])
    const options = establishments.filter(
      (e) => e.id !== b.establishmentId && e.status === 'approved' && e.city === b.establishmentCity && e.capacity >= b.guests,
    )
    return mockResponse(options, 250)
  }
  const { data } = await api.get<Establishment[]>(`/bookings/${id}/rehousing-options`)
  return data
}

export async function rehouseBooking(input: { id: string; establishmentId: string; reason: string }, actor: Actor): Promise<Booking> {
  if (USE_MOCKS) {
    const b = find(input.id)
    const target = establishments.find((e) => e.id === input.establishmentId)
    if (!b || !target) return mockError('notFound')
    const from = b.establishmentName
    b.versions.push({
      at: new Date().toISOString(), checkIn: b.checkIn, checkOut: b.checkOut, guests: b.guests, total: b.total,
      note: `${from} → ${target.name} — ${input.reason}`,
    })
    Object.assign(b, {
      establishmentId: target.id, establishmentName: target.name, establishmentCity: target.city, coverUrl: target.coverUrl,
      partnerId: target.partnerId, status: 'modified' as BookingStatus, cancellation: undefined,
    })
    logAudit(actor, 'bookingRehouse', { type: 'booking', id: b.id, label: label(b) }, `${from} → ${target.name} — ${input.reason}`)
    notifyUser(b.clientId, 'bookings.notify.rehoused', { reference: b.reference, name: target.name }, CLIENT_LINKS.booking(b.id))
    return mockResponse(b)
  }
  const { data } = await api.post<Booking>(`/bookings/${input.id}/rehouse`, input)
  return data
}
