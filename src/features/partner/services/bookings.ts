import type { Booking, PartnerCancellation } from '@/domain/types'
import { RULES } from '@/domain/rules'
import { api, fetchAll } from '@/lib/api'
import { formatAmount, hoursUntil } from '@/lib/format'
import { bookings, establishments, findUser, partnerCancellations, payouts } from '@/mocks/db'
import { mockError, mockId, mockResponse, USE_MOCKS } from '@/mocks/mock'
import { PARTNER_PATHS } from '../nav'
import { pushDemoNotification } from './notify'

// Réservations reçues et annulation par le partenaire (CDC §10.4, §10.5, §15.2)

export async function fetchMyBookings(partnerId: string): Promise<Booking[]> {
  if (USE_MOCKS) {
    const list = bookings.filter((b) => b.partnerId === partnerId).toSorted((a, b) => b.checkIn.localeCompare(a.checkIn))
    return mockResponse(list)
  }
  return fetchAll<Booking>('/partner/bookings', { sort: '-checkIn' })
}

export async function fetchBooking(partnerId: string, id: string): Promise<Booking | null> {
  if (USE_MOCKS) return mockResponse(bookings.find((b) => b.id === id && b.partnerId === partnerId) ?? null)
  const { data } = await api.get<Booking>(`/partner/bookings/${id}`)
  return data
}

/** Pénalité d'une annulation partenaire : au moins les frais de service remboursés au client (CDC §10.4) */
export const partnerCancellationPenalty = (b: Pick<Booking, 'serviceFee'>) => b.serviceFee

/** Annulation possible : réservation confirmée ou modifiée, plus de 48 h avant l'arrivée */
export const canPartnerCancel = (b: Pick<Booking, 'status' | 'checkIn'>) =>
  (b.status === 'confirmed' || b.status === 'modified') && hoursUntil(b.checkIn) > RULES.cancellationLimitHours

export type CancelResult = { count: number; tolerance: number; blocked: boolean }

export async function cancelBooking(partnerId: string, bookingId: string, reason: string): Promise<CancelResult> {
  if (USE_MOCKS) {
    const b = bookings.find((x) => x.id === bookingId && x.partnerId === partnerId)
    const user = findUser(partnerId)
    if (!b || !user?.partner) return mockError('notFound')
    if (user.status === 'blocked') return mockError('readOnly')
    if (!canPartnerCancel(b)) return mockError('tooLate')

    const now = new Date().toISOString()
    const penalty = partnerCancellationPenalty(b)
    b.status = 'cancelledByPartner'
    b.cancellation = { by: 'partner', at: now, reason, penalty }
    // Le client est remboursé intégralement, frais de service inclus
    b.refund = { amount: b.total, status: 'scheduled' }
    payouts.unshift({
      id: mockId('po'), reference: `RMB-${Math.floor(3400 + Math.random() * 500)}`, kind: 'refund', beneficiaryId: b.clientId, beneficiaryName: b.clientName,
      gross: b.total, penalties: 0, net: b.total, status: 'scheduled', objectLabel: b.reference, scheduledAt: now, requiresApproval: false,
    })
    // Le reversement prévu pour ce séjour disparaît ; la pénalité est retenue sur le prochain reversement
    const planned = payouts.findIndex((p) => p.beneficiaryId === partnerId && p.objectLabel === b.reference && p.status === 'scheduled')
    if (planned >= 0) payouts.splice(planned, 1)
    const next = payouts
      .filter((p) => p.beneficiaryId === partnerId && p.status === 'scheduled' && p.kind !== 'refund')
      .toSorted((x, y) => x.scheduledAt.localeCompare(y.scheduledAt))[0]
    if (next) {
      next.penalties += penalty
      next.net = next.gross - next.penalties
    }

    const entry: PartnerCancellation = {
      id: mockId('pc'), partnerId, bookingId: b.id, bookingReference: b.reference, at: now, reason, penalty, forceMajeure: false, penaltyWaived: false,
    }
    partnerCancellations.unshift(entry)
    user.partner.cancellationCount += 1
    const { cancellationCount: count, cancellationTolerance: tolerance } = user.partner
    const blocked = count > tolerance
    if (blocked) {
      // Blocage à la 4e annulation : compte en lecture seule, offres retirées de la recherche
      user.status = 'blocked'
      establishments.filter((e) => e.partnerId === partnerId).forEach((e) => (e.status = 'suspended'))
      pushDemoNotification(partnerId, 'accountBlocked', { count }, PARTNER_PATHS.cancellations)
    } else {
      pushDemoNotification(partnerId, 'cancellationWarning', { count, tolerance }, PARTNER_PATHS.cancellations)
    }
    pushDemoNotification(b.clientId, 'bookingCancelledForClient', { reference: b.reference, name: b.establishmentName, amount: formatAmount(b.total) })
    return mockResponse({ count, tolerance, blocked })
  }
  const { data } = await api.post<{ blocked: boolean }>(`/partner/bookings/${bookingId}/cancel`, { reason })
  const { data: summary } = await api.get<CancellationsSummary>('/partner/cancellations')
  return { count: summary.count, tolerance: summary.tolerance, blocked: data.blocked }
}

export type CancellationsSummary = { items: PartnerCancellation[]; count: number; tolerance: number; windowMonths: number }

export async function fetchMyCancellations(partnerId: string): Promise<CancellationsSummary> {
  if (USE_MOCKS) {
    const user = findUser(partnerId)
    const items = partnerCancellations.filter((c) => c.partnerId === partnerId).toSorted((a, b) => b.at.localeCompare(a.at))
    return mockResponse({
      items,
      count: user?.partner?.cancellationCount ?? 0,
      tolerance: user?.partner?.cancellationTolerance ?? RULES.partnerCancellationTolerance,
      windowMonths: RULES.partnerCancellationWindowMonths,
    })
  }
  const { data } = await api.get<CancellationsSummary>('/partner/cancellations')
  return data
}
