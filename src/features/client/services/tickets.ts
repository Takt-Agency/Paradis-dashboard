import type { Ticket } from '@/domain/types'
import { api, fetchAll } from '@/lib/api'
import { formatAmount } from '@/lib/format'
import { events, payments, payouts, tickets } from '@/mocks/db'
import { mockError, mockId, mockResponse, USE_MOCKS } from '@/mocks/mock'
import { CLIENT_PATHS } from '../nav'
import { pushNotification } from './notify'

// E-billets du client connecté (CDC §11, §13.3)

export type MyTicket = Ticket & { eventEndAt?: string }

export async function fetchMyTickets(userId: string): Promise<MyTicket[]> {
  if (USE_MOCKS) {
    const list = tickets
      .filter((t) => t.holderId === userId)
      .map((t) => ({ ...t, eventEndAt: events.find((e) => e.id === t.eventId)?.endAt }))
      .sort((a, b) => b.eventStartAt.localeCompare(a.eventStartAt))
    return mockResponse(list)
  }
  const list = await fetchAll<MyTicket>('/me/tickets')
  return list.sort((a, b) => b.eventStartAt.localeCompare(a.eventStartAt))
}

/** Billet annulable : valide et événement pas encore commencé */
export const canCancelTicket = (t: Ticket, now = new Date()) => t.status === 'valid' && new Date(t.eventStartAt) > now

/** Montant remboursé : prix des billets, hors frais de service (non remboursables) */
export const ticketRefundAmount = (t: Ticket) => t.unitPrice * t.quantity

export async function cancelTicket(userId: string, id: string): Promise<Ticket> {
  if (USE_MOCKS) {
    const t = tickets.find((x) => x.id === id && x.holderId === userId)
    if (!t) return mockError('notFound')
    if (!canCancelTicket(t)) return mockError('cancelLocked')
    const now = new Date().toISOString()
    const refund = ticketRefundAmount(t)
    t.status = refund > 0 ? 'refunded' : 'cancelled'
    // Les places libérées redeviennent disponibles à la vente
    const type = events.find((e) => e.id === t.eventId)?.ticketTypes.find((tt) => tt.name === t.ticketTypeName)
    if (type) type.sold = Math.max(0, type.sold - t.quantity)
    const payment = payments.find((p) => p.objectLabel === t.reference && p.payerId === userId)
    if (payment && refund > 0) payment.status = 'partiallyRefunded'
    if (refund > 0) {
      payouts.push({
        id: mockId('po'), reference: `RMB-${Math.floor(3400 + Math.random() * 500)}`, kind: 'refund', beneficiaryId: userId, beneficiaryName: t.holderName,
        gross: refund, penalties: 0, net: refund, status: 'processing', objectLabel: t.reference, scheduledAt: now, requiresApproval: false,
      })
    }
    pushNotification(userId, 'ticketCancelled', { reference: t.reference, event: t.eventTitle, amount: formatAmount(refund) }, CLIENT_PATHS.tickets)
    return mockResponse(t)
  }
  await api.post(`/me/tickets/${id}/cancel`)
  const { data } = await api.get<Ticket>(`/me/tickets/${id}`)
  return data
}
