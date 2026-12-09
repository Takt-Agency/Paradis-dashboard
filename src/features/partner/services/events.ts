import type { PdEvent, Ticket } from '@/domain/types'
import { api, fetchAll } from '@/lib/api'
import { formatAmount } from '@/lib/format'
import { events, findUser, payouts, tickets } from '@/mocks/db'
import { mockError, mockId, mockResponse, USE_MOCKS } from '@/mocks/mock'
import { eventDetails, setEventDetails } from '../mocks'
import type { EventFull, EventInput, TicketCheckResult } from '../types'
import { syncMedia } from './media'
import { pushDemoNotification } from './notify'

// Événements de l'organisateur et billetterie (CDC §11, §15.3)

const full = (e: PdEvent): EventFull => ({ ...e, ...eventDetails(e) })

export async function fetchMyEvents(partnerId: string): Promise<EventFull[]> {
  if (USE_MOCKS) {
    const list = events.filter((e) => e.organizerId === partnerId).toSorted((a, b) => b.startAt.localeCompare(a.startAt))
    return mockResponse(list.map(full))
  }
  const list = await fetchAll<PdEvent>('/partner/events', { sort: '-startAt' })
  return list.map((e) => ({ description: '', salesEndAt: '', isFree: false, media: [], ...e }))
}

export async function fetchEvent(partnerId: string, id: string): Promise<EventFull | null> {
  if (USE_MOCKS) {
    const e = events.find((x) => x.id === id && x.organizerId === partnerId)
    return mockResponse(e ? full(e) : null)
  }
  const { data } = await api.get<EventFull>(`/partner/events/${id}`)
  return data
}

export async function saveEvent(partnerId: string, id: string | undefined, input: EventInput): Promise<EventFull> {
  if (USE_MOCKS) {
    let e = id ? events.find((x) => x.id === id && x.organizerId === partnerId) : undefined
    if (id && !e) return mockError('notFound')
    if (!e) {
      e = {
        id: mockId('ev'), title: input.title, category: input.category, startAt: input.startAt, endAt: input.endAt, city: input.city, venue: input.venue,
        organizerId: partnerId, organizerName: findUser(partnerId)?.partner?.companyName ?? '', ticketTypes: [], status: 'draft', featured: false,
      }
      events.unshift(e)
    }
    const ev = e
    const photos = input.media.filter((m) => m.kind === 'photo')
    Object.assign(ev, {
      title: input.title, category: input.category, startAt: input.startAt, endAt: input.endAt, city: input.city, venue: input.venue,
      coverUrl: photos[0]?.url,
      // Les ventes déjà réalisées sont conservées
      ticketTypes: input.ticketTypes.map((tt) => ({ ...tt, price: input.isFree ? 0 : tt.price, sold: ev.ticketTypes.find((x) => x.id === tt.id)?.sold ?? 0 })),
    })
    setEventDetails(ev.id, { description: input.description, salesEndAt: input.salesEndAt, isFree: input.isFree, media: input.media })
    return mockResponse(full(ev))
  }
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
  const { media, ticketTypes, salesEndAt, ...fields } = input
  const payload = {
    ...fields,
    salesEndAt: salesEndAt || null,
    // Les types ajoutés dans le formulaire ont un id local : l'API les crée
    ticketTypes: ticketTypes.map((tt) => ({ ...(UUID.test(tt.id) ? { id: tt.id } : {}), name: tt.name, price: input.isFree ? 0 : tt.price, capacity: tt.capacity })),
  }
  const { data } = id ? await api.patch<EventFull>(`/partner/events/${id}`, payload) : await api.post<EventFull>('/partner/events', payload)
  await syncMedia('event', data.id, media)
  const { data: saved } = await api.get<EventFull>(`/partner/events/${data.id}`)
  return saved
}

export async function submitEvent(partnerId: string, id: string) {
  if (USE_MOCKS) {
    const e = events.find((x) => x.id === id && x.organizerId === partnerId)
    if (!e) return mockError('notFound')
    e.status = 'pending'
    e.reviewNote = undefined
    return mockResponse(null)
  }
  await api.post(`/partner/events/${id}/submit`)
}

export async function fetchEventTickets(partnerId: string, eventId: string): Promise<Ticket[]> {
  if (USE_MOCKS) {
    const e = events.find((x) => x.id === eventId && x.organizerId === partnerId)
    if (!e) return mockError('notFound')
    return mockResponse(tickets.filter((t) => t.eventId === eventId).toSorted((a, b) => b.purchasedAt.localeCompare(a.purchasedAt)))
  }
  const list = await fetchAll<Omit<Ticket, 'qrCode'>>(`/partner/events/${eventId}/tickets`)
  return list.map((t) => ({ qrCode: '', ...t }))
}

/** Annulation de l'événement : tous les participants sont remboursés, frais de service inclus */
export async function cancelEvent(partnerId: string, eventId: string): Promise<{ refunded: number; amount: number }> {
  if (USE_MOCKS) {
    const e = events.find((x) => x.id === eventId && x.organizerId === partnerId)
    if (!e) return mockError('notFound')
    if (findUser(partnerId)?.status === 'blocked') return mockError('readOnly')
    const now = new Date().toISOString()
    e.status = 'cancelled'
    const concerned = tickets.filter((t) => t.eventId === eventId && t.status === 'valid')
    for (const t of concerned) {
      t.status = 'refunded'
      if (t.total > 0) {
        payouts.unshift({
          id: mockId('po'), reference: `RMB-${Math.floor(3400 + Math.random() * 500)}`, kind: 'refund', beneficiaryId: t.holderId, beneficiaryName: t.holderName,
          gross: t.total, penalties: 0, net: t.total, status: 'scheduled', objectLabel: t.reference, scheduledAt: now, requiresApproval: false,
        })
      }
      pushDemoNotification(t.holderId, 'eventCancelledForClient', { title: e.title, amount: formatAmount(t.total) })
    }
    // Plus de reversement billetterie pour cet événement
    for (let i = payouts.length - 1; i >= 0; i--) {
      const p = payouts[i]
      if (p.beneficiaryId === partnerId && p.kind === 'ticketPayout' && p.objectLabel === e.title && p.status === 'scheduled') payouts.splice(i, 1)
    }
    return mockResponse({ refunded: concerned.length, amount: concerned.reduce((s, t) => s + t.total, 0) })
  }
  const { data } = await api.post<{ refunded: number; amount: number }>(`/partner/events/${eventId}/cancel`, { reason: "Événement annulé par l'organisateur" })
  return data
}

/** Contrôle d'un billet à l'entrée : code QR ou référence */
export async function checkTicket(partnerId: string, code: string): Promise<TicketCheckResult> {
  if (USE_MOCKS) {
    const q = code.trim().toUpperCase()
    const mine = new Set(events.filter((e) => e.organizerId === partnerId).map((e) => e.id))
    const t = tickets.find((x) => mine.has(x.eventId) && (x.qrCode.toUpperCase() === q || x.reference.toUpperCase() === q))
    if (!t || t.status === 'cancelled' || t.status === 'refunded') return mockResponse({ result: 'invalid' as const }, 300)
    if (t.status === 'used') return mockResponse({ result: 'used' as const, reference: t.reference, holderName: t.holderName, eventTitle: t.eventTitle }, 300)
    t.status = 'used'
    return mockResponse(
      { result: 'valid' as const, reference: t.reference, holderName: t.holderName, ticketTypeName: t.ticketTypeName, quantity: t.quantity, eventTitle: t.eventTitle },
      300,
    )
  }
  // L'API contrôle le jeton du QR code ; une saisie trop courte ne peut pas en être un
  const qrToken = code.trim()
  if (qrToken.length < 10) return { result: 'invalid' }
  const { data } = await api.post<TicketCheckResult>('/partner/tickets/scan', { qrToken })
  return data
}

/** Capacité et ventes totales d'un événement */
export const eventTotals = (e: Pick<PdEvent, 'ticketTypes'>) => ({
  sold: e.ticketTypes.reduce((s, tt) => s + tt.sold, 0),
  capacity: e.ticketTypes.reduce((s, tt) => s + tt.capacity, 0),
  revenue: e.ticketTypes.reduce((s, tt) => s + tt.sold * tt.price, 0),
})

/** Démo uniquement : codes de billets valides pour tester le contrôle */
export function demoTicketCodes(partnerId: string) {
  if (!USE_MOCKS) return []
  const mine = new Set(events.filter((e) => e.organizerId === partnerId).map((e) => e.id))
  return tickets.filter((t) => mine.has(t.eventId)).map((t) => t.qrCode)
}
