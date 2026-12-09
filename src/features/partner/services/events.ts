import type { EventStatus, PdEvent, Ticket } from '@/domain/types'
import { api, fetchAll, fetchPage, type ListParams, type Paginated } from '@/lib/api'
import { formatAmount, formatDateTime } from '@/lib/format'
import { events, findUser, payouts, tickets } from '@/mocks/db'
import { inFilter, mockError, mockFieldsError, mockId, mockPage, mockResponse, USE_MOCKS } from '@/mocks/mock'
import { downloadCsv } from '../lib/csv'
import { downloadApiFile } from '../lib/download'
import { eventDetails, setEventDetails } from '../mocks'
import type { EventFull, EventInput, ExportFormat, TicketCheckResult } from '../types'
import { syncMedia } from './media'
import { pushDemoNotification } from './notify'

// Événements de l'organisateur et billetterie (CDC §11, §15.3)

const full = (e: PdEvent): EventFull => ({ ...e, ...eventDetails(e) })

/** DTO de l'API → fiche complète (champs EN à null tant qu'ils ne sont pas saisis) */
const fromApi = (e: Partial<EventFull> & PdEvent): EventFull => ({
  description: '', salesEndAt: '', isFree: false, media: [], ...e,
  titleEn: e.titleEn ?? '', descriptionEn: e.descriptionEn ?? '',
})

export async function fetchMyEvents(partnerId: string): Promise<EventFull[]> {
  if (USE_MOCKS) {
    const list = events.filter((e) => e.organizerId === partnerId).toSorted((a, b) => b.startAt.localeCompare(a.startAt))
    return mockResponse(list.map(full))
  }
  const list = await fetchAll<PdEvent>('/partner/events', { sort: '-startAt' })
  return list.map(fromApi)
}

/** Une page des événements de l'organisateur : filtre statut (?status=a,b), tri startAt / createdAt */
export async function fetchMyEventsPage(partnerId: string, params: ListParams): Promise<Paginated<EventFull>> {
  if (USE_MOCKS) {
    const list = events.filter((e) => e.organizerId === partnerId && inFilter(params.status, e.status))
    const page = await mockPage(list, params, {
      search: (e) => [e.title, e.city, e.venue],
      sorters: { startAt: (e) => e.startAt, createdAt: (e) => e.startAt },
      defaultSort: '-startAt',
    })
    return { ...page, items: page.items.map(full) }
  }
  const page = await fetchPage<PdEvent>('/partner/events', { sort: '-startAt', ...params })
  return { ...page, items: page.items.map(fromApi) }
}

export type MyEventsSummary = {
  total: number
  byStatus: Partial<Record<EventStatus, number>>
  upcoming: number
  ticketsSold: number
  capacity: number
  revenue: number
}

/** Répartition et ventes (cartes KPI), indépendantes des filtres */
export async function fetchMyEventsSummary(partnerId: string): Promise<MyEventsSummary> {
  if (USE_MOCKS) {
    const list = events.filter((e) => e.organizerId === partnerId)
    const byStatus: Partial<Record<EventStatus, number>> = {}
    for (const e of list) byStatus[e.status] = (byStatus[e.status] ?? 0) + 1
    const now = new Date().toISOString()
    const totals = list.map(eventTotals)
    return mockResponse({
      total: list.length,
      byStatus,
      upcoming: list.filter((e) => e.startAt >= now && e.status !== 'cancelled' && e.status !== 'draft').length,
      ticketsSold: totals.reduce((s, x) => s + x.sold, 0),
      capacity: totals.reduce((s, x) => s + x.capacity, 0),
      revenue: totals.reduce((s, x) => s + x.revenue, 0),
    })
  }
  const { data } = await api.get<MyEventsSummary>('/partner/events/summary')
  return data
}

export async function fetchEvent(partnerId: string, id: string): Promise<EventFull | null> {
  if (USE_MOCKS) {
    const e = events.find((x) => x.id === id && x.organizerId === partnerId)
    return mockResponse(e ? full(e) : null)
  }
  const { data } = await api.get<EventFull>(`/partner/events/${id}`)
  return fromApi(data)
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
    setEventDetails(ev.id, { description: input.description, titleEn: input.titleEn, descriptionEn: input.descriptionEn, salesEndAt: input.salesEndAt, isFree: input.isFree, media: input.media })
    return mockResponse(full(ev))
  }
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
  const { media, ticketTypes, salesEndAt, titleEn, descriptionEn, ...fields } = input
  const payload = {
    ...fields,
    // Traductions facultatives sur un brouillon (null = non saisie) ; l'API les exige à la soumission
    titleEn: titleEn.trim() || null,
    descriptionEn: descriptionEn.trim() || null,
    salesEndAt: salesEndAt || null,
    // Les types ajoutés dans le formulaire ont un id local : l'API les crée
    ticketTypes: ticketTypes.map((tt) => ({ ...(UUID.test(tt.id) ? { id: tt.id } : {}), name: tt.name, price: input.isFree ? 0 : tt.price, capacity: tt.capacity })),
  }
  const { data } = id ? await api.patch<EventFull>(`/partner/events/${id}`, payload) : await api.post<EventFull>('/partner/events', payload)
  await syncMedia('event', data.id, media)
  const { data: saved } = await api.get<EventFull>(`/partner/events/${data.id}`)
  return fromApi(saved)
}

/** Soumission pour validation : l'API exige les deux langues (422 `validation`, `fields: { titleEn: 'required', descriptionEn: 'required' }`) */
export async function submitEvent(partnerId: string, id: string) {
  if (USE_MOCKS) {
    const e = events.find((x) => x.id === id && x.organizerId === partnerId)
    if (!e) return mockError('notFound')
    if (e.status !== 'draft') return mockError('invalidState')
    const d = eventDetails(e)
    const missing: Record<string, string> = {}
    if (!d.titleEn.trim()) missing.titleEn = 'required'
    if (!d.descriptionEn.trim()) missing.descriptionEn = 'required'
    if (Object.keys(missing).length) return mockFieldsError('validation', missing)
    e.status = 'pending'
    e.reviewNote = undefined
    return mockResponse(null)
  }
  await api.post(`/partner/events/${id}/submit`)
}

/** Liste des participants (CSV / Excel) — en démo, un CSV généré localement dans les deux cas */
export async function exportParticipants(
  partnerId: string,
  eventId: string,
  format: ExportFormat,
  labels: { title: string; header: string[]; status: (s: Ticket['status']) => string },
) {
  const slug = labels.title.toLowerCase().replace(/[^a-z0-9]+/gi, '-')
  if (USE_MOCKS) {
    const list = await fetchEventTickets(partnerId, eventId)
    downloadCsv(
      `participants-${slug}.csv`,
      labels.header,
      list.map((tk) => [tk.reference, tk.holderName, tk.ticketTypeName, tk.quantity, tk.total, labels.status(tk.status), formatDateTime(tk.purchasedAt)]),
    )
    return
  }
  await downloadApiFile(`/partner/events/${eventId}/participants.${format}`, {}, `participants-${slug}.${format}`)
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

export type CancelEventInput = { reason: string; forceMajeure: boolean }
/** `penalty` : pénalité retenue sur les reversements (0 si force majeure confirmée plus tard) ; `blocked` : la tolérance d'annulations est dépassée */
export type CancelEventResult = { refunded: number; amount: number; penalty: number; blocked: boolean }

/** Annulation de l'événement : tous les participants sont remboursés, frais de service inclus ; l'annulation entre dans le compteur de l'organisateur */
export async function cancelEvent(partnerId: string, eventId: string, input: CancelEventInput): Promise<CancelEventResult> {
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
    const user = findUser(partnerId)
    const amount = concerned.reduce((s, t) => s + t.total, 0)
    // En démo : la pénalité couvre les frais de service remboursés (10 % du billet) ; le compteur avance sauf force majeure
    const penalty = Math.round(amount * 0.1)
    let blocked = false
    if (user?.partner) {
      user.partner.cancellationCount += 1
      blocked = user.partner.cancellationCount > user.partner.cancellationTolerance
      if (blocked) user.status = 'blocked'
    }
    e.reviewNote = input.forceMajeure ? `Force majeure (à confirmer) : ${input.reason}` : input.reason
    return mockResponse({ refunded: concerned.length, amount, penalty, blocked })
  }
  const { data } = await api.post<Partial<CancelEventResult>>(`/partner/events/${eventId}/cancel`, { reason: input.reason.trim(), forceMajeure: input.forceMajeure })
  return { refunded: data.refunded ?? 0, amount: data.amount ?? 0, penalty: data.penalty ?? 0, blocked: data.blocked ?? false }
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
