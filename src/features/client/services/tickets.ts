import type { Ticket } from '@/domain/types'
import { api, fetchAll, fetchPage, type ListParams, type Paginated } from '@/lib/api'
import { formatAmount } from '@/lib/format'
import { events, payments, payouts, tickets } from '@/mocks/db'
import { inFilter, mockError, mockId, mockPage, mockResponse, USE_MOCKS } from '@/mocks/mock'
import { downloadApiFile } from '../lib/download'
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

const withEnd = (t: Ticket): MyTicket => ({ ...t, eventEndAt: events.find((e) => e.id === t.eventId)?.endAt })

/**
 * Une page de « Mes billets » : statut(s) (?status=valid,used), période (?when=upcoming|past : fin de l'événement
 * après / avant maintenant), recherche (référence, événement). Ordre : date de l'événement (croissante, décroissante pour « past »).
 */
export async function fetchMyTicketsPage(userId: string, params: ListParams): Promise<Paginated<MyTicket>> {
  if (USE_MOCKS) {
    const now = new Date().toISOString()
    const list = tickets
      .filter((t) => t.holderId === userId && inFilter(params.status, t.status))
      .map(withEnd)
      .filter((t) => {
        const end = t.eventEndAt ?? t.eventStartAt
        return params.when === 'upcoming' ? end >= now : params.when === 'past' ? end < now : true
      })
    return mockPage(list, params, {
      search: (t) => [t.reference, t.eventTitle],
      sorters: { eventStartAt: (t) => t.eventStartAt },
      defaultSort: params.when === 'past' ? '-eventStartAt' : 'eventStartAt',
    })
  }
  return fetchPage<MyTicket>('/me/tickets', params)
}

export type MyTicketsSummary = { total: number; byStatus: Partial<Record<Ticket['status'], number>>; upcoming: number }

/** Répartition des billets du client (cartes KPI, compteurs d'onglets) */
export async function fetchMyTicketsSummary(userId: string): Promise<MyTicketsSummary> {
  if (USE_MOCKS) {
    const now = new Date().toISOString()
    const mine = tickets.filter((t) => t.holderId === userId).map(withEnd)
    const byStatus: MyTicketsSummary['byStatus'] = {}
    for (const t of mine) byStatus[t.status] = (byStatus[t.status] ?? 0) + 1
    return mockResponse({ total: mine.length, byStatus, upcoming: mine.filter((t) => t.status === 'valid' && (t.eventEndAt ?? t.eventStartAt) >= now).length })
  }
  const { data } = await api.get<MyTicketsSummary>('/me/tickets/summary')
  return data
}

/** Un paiement existe pour la commande : reçu disponible (billets gratuits annulés exclus) */
export const hasTicketReceipt = (t: Ticket) => t.total > 0 && t.status !== 'cancelled' && (USE_MOCKS || Boolean(t.orderId))

/** Reçu PDF de la commande de billets (mode API : /me/ticket-orders/:orderId/receipt.pdf) */
export function downloadTicketReceipt(t: Ticket) {
  return downloadApiFile(`/me/ticket-orders/${t.orderId}/receipt.pdf`, `recu-${t.reference}.pdf`)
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
