import { differenceInCalendarDays, parseISO } from 'date-fns'
import type { Booking, BookingStatus, Establishment } from '@/domain/types'
import { api, fetchAll, fetchPage, type ListParams, type Paginated } from '@/lib/api'
import { downloadFile, saveBlob } from '@/lib/download'
import { bookings, establishments, payments } from '@/mocks/db'
import { inFilter, mockError, mockPage, mockResponse, USE_MOCKS } from '@/mocks/mock'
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

/** Date locale du Bénin (yyyy-MM-dd) d'un instant ISO — format attendu par l'API pour les séjours */
const beninDay = (iso: string) => new Date(iso).toLocaleDateString('en-CA', { timeZone: 'Africa/Porto-Novo' })

/** Paiement expiré (délai dépassé) : affiché comme échoué, statut inconnu des écrans */
const toBooking = (b: Booking): Booking => ((b.paymentStatus as string) === 'expired' ? { ...b, paymentStatus: 'failed' } : b)

/** Chambre retenue pour chaque établissement proposé au relogement (l'API attend un type de chambre) */
const rehousingRoom = new Map<string, string>()
const find = (id: string) => bookings.find((b) => b.id === id)

export async function fetchBookings(): Promise<Booking[]> {
  if (USE_MOCKS) return mockResponse([...bookings].sort((a, b) => b.createdAt.localeCompare(a.createdAt)), 250)
  return (await fetchAll<Booking>('/admin/bookings', { sort: '-createdAt' })).map(toBooking)
}

/** Filtres de la liste (comme l'API) : statut(s), statut de paiement, établissement, partenaire, client, période d'arrivée (yyyy-MM-dd) */
const filterBookings = (params: ListParams) =>
  bookings.filter((b) => {
    const day = b.checkIn.slice(0, 10)
    return (
      inFilter(params.status, b.status) &&
      inFilter(params.paymentStatus, b.paymentStatus) &&
      (!params.establishmentId || b.establishmentId === params.establishmentId) &&
      (!params.partnerId || b.partnerId === params.partnerId) &&
      (!params.clientId || b.clientId === params.clientId) &&
      (!params.from || day >= String(params.from)) &&
      (!params.to || day <= String(params.to))
    )
  })
const bookingSorters = { checkIn: (b: Booking) => b.checkIn, createdAt: (b: Booking) => b.createdAt, total: (b: Booking) => b.total }

/** Une page de la liste : tri (checkIn, createdAt, total), recherche et filtres côté serveur */
export async function fetchBookingsPage(params: ListParams): Promise<Paginated<Booking>> {
  if (USE_MOCKS)
    return mockPage(filterBookings(params), params, {
      search: (b) => [b.reference, b.clientName, b.clientEmail, b.establishmentName],
      sorters: bookingSorters,
      defaultSort: '-createdAt',
    })
  const page = await fetchPage<Booking>('/admin/bookings', { sort: '-createdAt', ...params })
  return { ...page, items: page.items.map(toBooking) }
}

/** Toutes les lignes correspondant aux filtres (export CSV) */
export async function fetchBookingsFiltered(params: ListParams): Promise<Booking[]> {
  if (USE_MOCKS) return (await fetchBookingsPage({ ...params, page: 1, pageSize: 10_000 })).items
  return (await fetchAll<Booking>('/admin/bookings', { sort: '-createdAt', ...params, page: undefined, pageSize: undefined })).map(toBooking)
}

export type BookingsSummary = {
  total: number
  byStatus: Partial<Record<BookingStatus, number>>
  confirmed: number
  pending: number
  cancelled: number
  upcoming: number
  /** Montant total des réservations payées */
  value: number
  serviceFees: number
}

/** Répartition par statut et montants (cartes KPI), indépendante des filtres */
export async function fetchBookingsSummary(): Promise<BookingsSummary> {
  if (USE_MOCKS) {
    const byStatus: Partial<Record<BookingStatus, number>> = {}
    for (const b of bookings) byStatus[b.status] = (byStatus[b.status] ?? 0) + 1
    const paid = bookings.filter((b) => b.paymentStatus === 'paid' || b.paymentStatus === 'partiallyRefunded')
    const now = new Date().toISOString()
    return mockResponse({
      total: bookings.length,
      byStatus,
      confirmed: (byStatus.confirmed ?? 0) + (byStatus.modified ?? 0),
      pending: byStatus.pending ?? 0,
      cancelled: bookings.filter((b) => b.cancellation).length,
      upcoming: bookings.filter((b) => b.checkIn >= now && (b.status === 'confirmed' || b.status === 'modified')).length,
      value: paid.reduce((s, b) => s + b.total, 0),
      serviceFees: paid.reduce((s, b) => s + b.serviceFee, 0),
    })
  }
  const { data } = await api.get<BookingsSummary>('/admin/bookings/summary')
  return data
}

export async function fetchBooking(id: string): Promise<Booking | null> {
  if (USE_MOCKS) return mockResponse(find(id) ?? null, 200)
  const { data } = await api.get<Booking>(`/admin/bookings/${id}`)
  return toBooking(data)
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
  const { data } = await api.post<{ booking: Booking }>(`/admin/bookings/${input.id}/modify`, {
    checkIn: beninDay(input.checkIn),
    checkOut: beninDay(input.checkOut),
    guests: input.guests,
    note: input.reason,
  })
  return toBooking(data.booking)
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
  const { data } = await api.post<{ booking: Booking }>(`/admin/bookings/${input.id}/cancel`, {
    reason: input.reason,
    refundAmount: Math.max(0, Math.round(input.refundAmount)),
    forceMajeure: input.motive === 'forceMajeure',
    // Partenaire bloqué : l'annulation lui est imputée (pénalité selon les règles de la réservation)
    chargePartner: input.motive === 'partnerBlocked',
  })
  return toBooking(data.booking)
}

export type BookingDocument = 'confirmation' | 'receipt'

/** Un paiement a-t-il été encaissé ? (le reçu n'existe qu'à partir de là) */
export const hasPayment = (b: Pick<Booking, 'paymentStatus'>) => b.paymentStatus !== 'pending' && b.paymentStatus !== 'failed'

/**
 * Confirmation ou reçu PDF (`/admin/bookings/:id/confirmation.pdf` | `receipt.pdf`).
 * L'API répond 409 `invalidState` si le document n'est pas encore disponible (réservation non payée).
 */
export async function downloadBookingDocument(id: string, kind: BookingDocument): Promise<string> {
  if (USE_MOCKS) {
    const b = find(id)
    if (!b) return mockError('notFound')
    if (kind === 'receipt' ? !hasPayment(b) : b.status === 'pending' || b.status === 'expired') return mockError('invalidState')
    const name = `${kind === 'receipt' ? 'recu' : 'confirmation'}-${b.reference}.pdf`
    // Démo : document texte minimal au nom du PDF (aucun générateur côté navigateur)
    const lines = [kind === 'receipt' ? 'Reçu de paiement' : 'Confirmation de réservation', b.reference, b.establishmentName, `${b.checkIn} → ${b.checkOut}`, `${b.total} FCFA`]
    saveBlob(new Blob([lines.join('\n')], { type: 'application/pdf' }), name)
    return mockResponse(name, 200)
  }
  return downloadFile(`/admin/bookings/${id}/${kind}.pdf`)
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
  type Option = {
    establishmentId: string
    name: string
    city: string
    category: Establishment['category']
    coverUrl?: string
    roomTypes: { id: string; name: string; capacity: number; available: number; stayAmount: number }[]
  }
  const [{ data }, booking] = await Promise.all([
    api.get<{ options: Option[] }>(`/admin/bookings/${id}/rehousing-options`),
    fetchBooking(id),
  ])
  const nights = booking ? nightsOf(booking) : 1
  return data.options.map((o) => {
    // Chambre la moins chère disponible pour le séjour
    const room = [...o.roomTypes].sort((a, b) => a.stayAmount - b.stayAmount)[0]
    rehousingRoom.set(o.establishmentId, room.id)
    return {
      id: o.establishmentId,
      name: o.name,
      category: o.category,
      city: o.city,
      coverUrl: o.coverUrl,
      photoCount: 0,
      videoCount: 0,
      pricePerNight: Math.round(room.stayAmount / nights),
      capacity: room.capacity,
      status: 'approved',
      partnerId: '',
      partnerName: '',
      updatedAt: new Date().toISOString(),
    }
  })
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
  const roomTypeId = rehousingRoom.get(input.establishmentId)
  if (!roomTypeId) throw Object.assign(new Error('notFound'), { code: 'notFound' })
  const { data } = await api.post<Booking>(`/admin/bookings/${input.id}/rehouse`, { establishmentId: input.establishmentId, roomTypeId, reason: input.reason })
  return data
}
