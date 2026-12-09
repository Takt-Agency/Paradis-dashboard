import type { Booking, PaymentMethod, PaymentStatus, PayoutStatus } from '@/domain/types'
import { clientRefundAmount, RULES, type CancellationWindow } from '@/domain/rules'
import { api, fetchAll } from '@/lib/api'
import { formatAmount, hoursUntil } from '@/lib/format'
import { ROUTES } from '@/lib/routes'
import { bookings, establishments, payments, payouts } from '@/mocks/db'
import { mockError, mockId, mockResponse, USE_MOCKS } from '@/mocks/mock'
import { bookingActions, nightsBetween } from '../lib/booking'
import { ROOM_TYPES, SERVICE_FEE_RATE } from '../mocks'
import { CLIENT_PATHS } from '../nav'
import { pushNotification } from './notify'
import { payAndWait, type PayDetails } from './payments'

// Réservations de séjours du client connecté (CDC §13.3, §10)

export async function fetchMyBookings(userId: string): Promise<Booking[]> {
  if (USE_MOCKS) {
    const list = bookings.filter((b) => b.clientId === userId).sort((a, b) => a.checkIn.localeCompare(b.checkIn))
    return mockResponse(list)
  }
  const list = await fetchAll<ApiBooking>('/me/bookings')
  return list.map(toBooking).sort((a, b) => a.checkIn.localeCompare(b.checkIn))
}

/* ---------- Mode API : réservation renvoyée par /me/bookings ---------- */

type ApiBooking = Omit<Booking, 'paymentStatus' | 'refund' | 'cancellation'> & {
  roomTypeId: string
  paymentStatus: PaymentStatus | 'expired'
  refund?: { amount: number; status: PayoutStatus | 'pendingApproval' }
  cancellation?: { by: 'client' | 'partner' | 'admin'; at: string; reason?: string; clientPenalty: number; penalty: number; forceMajeure?: boolean }
}

/** Format API → format des écrans (pénalité vue par le client = retenue sur son séjour) */
function toBooking(b: ApiBooking): Booking {
  const { cancellation: c, refund, paymentStatus, ...rest } = b
  return {
    ...rest,
    coverUrl: demoCover(rest.coverUrl),
    paymentStatus: paymentStatus === 'expired' ? 'failed' : paymentStatus,
    refund: refund ? { amount: refund.amount, status: refund.status === 'pendingApproval' ? 'scheduled' : refund.status } : undefined,
    cancellation: c ? { by: c.by, at: c.at, reason: c.reason, penalty: c.by === 'client' ? c.clientPenalty : 0, forceMajeure: c.forceMajeure } : undefined,
  }
}

/** Données de démo de l'API : photos « demo/… » sans fichier en stockage → images livrées avec le dashboard (/demo/…) */
const demoCover = (url?: string) => {
  const key = url && new URL(url, window.location.origin).searchParams.get('key')
  return key?.startsWith('demo/') ? `/${key}` : url
}

async function getBooking(id: string) {
  const { data } = await api.get<ApiBooking>(`/me/bookings/${id}`)
  return toBooking(data)
}

/** yyyy-MM-dd : l'API calcule l'heure d'arrivée / de départ de l'établissement (heure du Bénin) */
const day = (iso: string) => iso.slice(0, 10)
const changeParams = (input: ChangeInput) => ({ checkIn: day(input.checkIn), checkOut: day(input.checkOut), guests: input.guests })

const findOwn = (userId: string, id: string) => bookings.find((b) => b.id === id && b.clientId === userId)

export async function fetchBooking(userId: string, id: string): Promise<Booking> {
  if (USE_MOCKS) {
    const b = findOwn(userId, id)
    return b ? mockResponse(b) : mockError('notFound')
  }
  return getBooking(id)
}

/* ---------- Modification (> 72 h avant l'arrivée) ---------- */

export type RoomTypeOption = { name: string; pricePerNight: number }

/** Types de logement proposés : le prix par nuit du type réservé est déduit de la réservation */
export function roomTypesFor(b: Booking): RoomTypeOption[] {
  const current = { name: b.roomType, pricePerNight: Math.round(b.stayAmount / nightsBetween(b.checkIn, b.checkOut)) }
  const others = (ROOM_TYPES[b.establishmentId] ?? []).filter((r) => r.name !== b.roomType)
  return [current, ...others]
}

export type ChangeInput = { checkIn: string; checkOut: string; guests: number; roomType: string }

export type ChangeQuote = {
  nights: number
  pricePerNight: number
  stayAmount: number
  serviceFee: number
  total: number
  /** Complément à payer (hausse) */
  toPay: number
  /** Différence remboursée (baisse) — les frais de service déjà payés restent acquis */
  toRefund: number
}

export type ChangeError = 'changeLocked' | 'arrivalTooSoon' | 'invalidDates' | 'tooManyGuests' | 'noChange'

/** Contrôle et chiffrage d'une demande de modification — même calcul côté écran et côté démo */
export function computeChangeQuote(b: Booking, input: ChangeInput, now = new Date()): { quote?: ChangeQuote; error?: ChangeError } {
  if (!bookingActions(b, now).canChange) return { error: 'changeLocked' }
  if (input.checkOut <= input.checkIn) return { error: 'invalidDates' }
  if (hoursUntil(input.checkIn, now) <= RULES.clientFreeChangeHours) return { error: 'arrivalTooSoon' }
  const capacity = establishments.find((e) => e.id === b.establishmentId)?.capacity ?? Infinity
  if (input.guests < 1 || input.guests > capacity) return { error: 'tooManyGuests' }

  const room = roomTypesFor(b).find((r) => r.name === input.roomType) ?? roomTypesFor(b)[0]
  const nights = nightsBetween(input.checkIn, input.checkOut)
  const stayAmount = room.pricePerNight * nights
  const increase = stayAmount >= b.stayAmount
  const serviceFee = increase ? Math.max(b.serviceFee, Math.round(stayAmount * SERVICE_FEE_RATE)) : b.serviceFee
  const total = stayAmount + serviceFee
  const quote: ChangeQuote = {
    nights,
    pricePerNight: room.pricePerNight,
    stayAmount,
    serviceFee,
    total,
    toPay: increase ? total - b.total : 0,
    toRefund: increase ? 0 : b.stayAmount - stayAmount,
  }
  const unchanged =
    input.checkIn.slice(0, 10) === b.checkIn.slice(0, 10) && input.checkOut.slice(0, 10) === b.checkOut.slice(0, 10) && input.guests === b.guests && room.name === b.roomType
  return unchanged ? { quote, error: 'noChange' } : { quote }
}

export async function quoteBookingChange(userId: string, id: string, input: ChangeInput): Promise<ChangeQuote> {
  if (USE_MOCKS) {
    const b = findOwn(userId, id)
    if (!b) return mockError('notFound')
    const { quote, error } = computeChangeQuote(b, input)
    return quote && (!error || error === 'noChange') ? mockResponse(quote, 250) : mockError(error ?? 'notFound')
  }
  const { data } = await api.get<{ nights: number; nightly: number[]; stayAmount: number; serviceFee: number; total: number; toPay: number; toRefund: number }>(
    `/me/bookings/${id}/change-quote`,
    { params: changeParams(input) },
  )
  return {
    nights: data.nights,
    pricePerNight: Math.round(data.stayAmount / Math.max(1, data.nights)),
    stayAmount: data.stayAmount,
    serviceFee: data.serviceFee,
    total: data.total,
    toPay: data.toPay,
    toRefund: data.toRefund,
  }
}

export async function changeBooking(userId: string, id: string, input: ChangeInput & { method?: PaymentMethod; phone?: string; note?: string }): Promise<Booking> {
  if (USE_MOCKS) {
    const b = findOwn(userId, id)
    if (!b) return mockError('notFound')
    const { quote, error } = computeChangeQuote(b, input)
    if (!quote || error) return mockError(error ?? 'notFound')
    const now = new Date().toISOString()

    // La version remplacée rejoint l'historique
    b.versions.push({ at: now, checkIn: b.checkIn, checkOut: b.checkOut, guests: b.guests, total: b.total, note: input.note })
    const previousFee = b.serviceFee
    Object.assign(b, {
      checkIn: input.checkIn,
      checkOut: input.checkOut,
      guests: input.guests,
      roomType: input.roomType,
      stayAmount: quote.stayAmount,
      serviceFee: quote.serviceFee,
      total: quote.total,
      status: 'modified',
    } satisfies Partial<Booking>)

    if (quote.toPay > 0) {
      payments.push({
        id: mockId('pay'), reference: `FPX-${Math.floor(90000 + Math.random() * 9999)}`, kind: 'modification', payerId: userId, payerName: b.clientName,
        amount: quote.toPay, serviceFee: quote.serviceFee - previousFee, method: input.method ?? 'mobileMoney', status: 'paid', objectLabel: b.reference, createdAt: now,
      })
    }
    if (quote.toRefund > 0) {
      b.refund = { amount: (b.refund?.amount ?? 0) + quote.toRefund, status: 'processing' }
      b.paymentStatus = 'partiallyRefunded'
      payouts.push({
        id: mockId('po'), reference: `RMB-${Math.floor(3400 + Math.random() * 500)}`, kind: 'refund', beneficiaryId: userId, beneficiaryName: b.clientName,
        gross: quote.toRefund, penalties: 0, net: quote.toRefund, status: 'processing', objectLabel: b.reference, scheduledAt: now, requiresApproval: false,
      })
    }
    pushNotification(userId, 'bookingChanged', { reference: b.reference, name: b.establishmentName }, CLIENT_PATHS.booking(b.id))
    pushNotification(b.partnerId, 'partnerBookingChanged', { reference: b.reference, name: b.establishmentName }, `${ROUTES.partner}/reservations`)
    return mockResponse(b)
  }
  const { data } = await api.post<{ status: 'applied' | 'paymentRequired'; changeId?: string }>(`/me/bookings/${id}/change`, changeParams(input))
  // Hausse : le complément se paie sur la demande de modification, appliquée à la confirmation du paiement
  if (data.status === 'paymentRequired' && data.changeId) await payAndWait('modification', data.changeId, { method: input.method ?? 'mobileMoney', phone: input.phone })
  return getBooking(id)
}

/* ---------- Annulation (jusqu'à 48 h avant l'arrivée) ---------- */

export type CancelQuote = { refund: number; penalty: number; serviceFee: number; window: CancellationWindow }

export async function quoteBookingCancel(userId: string, id: string): Promise<CancelQuote> {
  if (USE_MOCKS) {
    const b = findOwn(userId, id)
    if (!b) return mockError('notFound')
    const { refund, penalty, window } = clientRefundAmount(b.stayAmount, hoursUntil(b.checkIn))
    return mockResponse({ refund, penalty, window, serviceFee: b.serviceFee }, 200)
  }
  const { data } = await api.get<{ allowed: boolean; refund?: number; penalty?: number; unpaid?: boolean }>(`/me/bookings/${id}/cancellation-quote`)
  const b = await getBooking(id)
  const window: CancellationWindow = !data.allowed ? 'locked' : data.penalty ? 'penalty' : 'free'
  return { refund: data.refund ?? 0, penalty: data.penalty ?? 0, serviceFee: b.serviceFee, window }
}

export async function cancelBooking(userId: string, id: string, reason?: string): Promise<Booking> {
  if (USE_MOCKS) {
    const b = findOwn(userId, id)
    if (!b) return mockError('notFound')
    if (!bookingActions(b).canCancel) return mockError('cancelLocked')
    const { refund, penalty } = clientRefundAmount(b.stayAmount, hoursUntil(b.checkIn))
    const now = new Date().toISOString()
    b.status = 'cancelledByClient'
    b.cancellation = { by: 'client', at: now, reason: reason || undefined, penalty }
    b.refund = { amount: refund, status: 'processing' }
    // Les frais de service ne sont jamais remboursés : le paiement est au mieux partiellement remboursé
    b.paymentStatus = 'partiallyRefunded'
    payouts.push({
      id: mockId('po'), reference: `RMB-${Math.floor(3400 + Math.random() * 500)}`, kind: 'refund', beneficiaryId: userId, beneficiaryName: b.clientName,
      gross: b.stayAmount, penalties: penalty, net: refund, status: 'processing', objectLabel: b.reference, scheduledAt: now, requiresApproval: false,
    })
    pushNotification(userId, 'bookingCancelled', { reference: b.reference, amount: formatAmount(refund) }, CLIENT_PATHS.booking(b.id))
    pushNotification(b.partnerId, 'partnerBookingCancelled', { reference: b.reference, name: b.establishmentName }, `${ROUTES.partner}/reservations`)
    return mockResponse(b)
  }
  await api.post(`/me/bookings/${id}/cancel`, { reason: reason || undefined })
  return getBooking(id)
}

/* ---------- Paiement d'une réservation en attente (FlexPay simulé) ---------- */

export async function payBooking(userId: string, id: string, details: PayDetails): Promise<Booking> {
  if (USE_MOCKS) {
    const b = findOwn(userId, id)
    if (!b) return mockError('notFound')
    if (b.paymentStatus !== 'pending') return mockError('alreadyPaid')
    const now = new Date().toISOString()
    b.paymentStatus = 'paid'
    if (b.status === 'pending') b.status = 'confirmed'
    const existing = payments.find((p) => p.objectLabel === b.reference && p.payerId === userId && p.status === 'pending')
    if (existing) Object.assign(existing, { status: 'paid', method: details.method, createdAt: now })
    else
      payments.push({
        id: mockId('pay'), reference: `FPX-${Math.floor(90000 + Math.random() * 9999)}`, kind: 'stay', payerId: userId, payerName: b.clientName,
        amount: b.total, serviceFee: b.serviceFee, method: details.method, status: 'paid', objectLabel: b.reference, createdAt: now,
      })
    pushNotification(userId, 'bookingPaid', { reference: b.reference, name: b.establishmentName }, CLIENT_PATHS.booking(b.id))
    pushNotification(b.partnerId, 'partnerBookingPaid', { reference: b.reference, name: b.establishmentName }, `${ROUTES.partner}/reservations`)
    return mockResponse(b, 1200)
  }
  await payAndWait('stay', id, details)
  return getBooking(id)
}
