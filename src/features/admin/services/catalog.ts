import type { Establishment, EstablishmentCategory, EstablishmentDetails, EstablishmentStatus, EventStatus, PdEvent, RoomType, RoomTypeInput } from '@/domain/types'
import i18n from '@/i18n'
import { api, fetchAll, fetchPage, type ListParams, type Paginated } from '@/lib/api'
import { establishments, events, findUser, notifications, users } from '@/mocks/db'
import { inFilter, mockError, mockId, mockPage, mockResponse, USE_MOCKS } from '@/mocks/mock'
import { addRoomType, availabilityDays, detailsOf, removeRoomType, roomTypesOf, setDetails, syncEstablishmentFromRooms, updateRoomType, type AvailabilityDay } from '@/mocks/roomTypes'
import { establishmentGalleries, establishmentNotes, eventQuotas, type InternalNote } from '../demo/catalog'
import type { Actor } from '../types'
import { logAudit } from './audit'

// Catalogue : établissements et événements (validation, mise en avant, quotas) — CDC §16.3

/** Notification in-app au partenaire, dans sa langue (base partagée avec l'Espace Partenaire) */
function notifyPartner(userId: string, key: string, values: Record<string, string>, to: string) {
  const lng = findUser(userId)?.language ?? 'fr'
  notifications.push({
    id: mockId('n'),
    userId,
    title: i18n.t(`admin:establishments.notify.${key}Title`, { lng, ...values }),
    body: i18n.t(`admin:establishments.notify.${key}Body`, { lng, ...values }),
    at: new Date().toISOString(),
    read: false,
    to,
  })
}

/* ---------- Établissements ---------- */

export async function fetchEstablishments(): Promise<Establishment[]> {
  if (USE_MOCKS) return mockResponse(establishments)
  return fetchAll<Establishment>('/admin/establishments', { sort: '-updatedAt' })
}

/** Filtres de la liste (comme l'API) : ?status=pending,approved&category=hotel,villa&city=…&partnerId=… */
const filterEstablishments = (params: ListParams) =>
  establishments.filter(
    (e) =>
      inFilter(params.status, e.status) &&
      inFilter(params.category, e.category) &&
      (!params.city || e.city.toLowerCase() === String(params.city).toLowerCase()) &&
      (!params.partnerId || e.partnerId === params.partnerId),
  )
const establishmentSorters = {
  updatedAt: (e: Establishment) => e.updatedAt,
  name: (e: Establishment) => e.name,
  city: (e: Establishment) => e.city,
  submittedAt: (e: Establishment) => e.updatedAt,
  createdAt: (e: Establishment) => e.updatedAt,
}

/** Une page de la liste : tri (updatedAt, name, city, submittedAt, createdAt), recherche et filtres côté serveur */
export async function fetchEstablishmentsPage(params: ListParams): Promise<Paginated<Establishment>> {
  if (USE_MOCKS)
    return mockPage(filterEstablishments(params), params, {
      search: (e) => [e.name, e.partnerName, e.city],
      sorters: establishmentSorters,
      defaultSort: '-updatedAt',
    })
  return fetchPage<Establishment>('/admin/establishments', { sort: '-updatedAt', ...params })
}

/** Toutes les lignes correspondant aux filtres (export CSV) */
export async function fetchEstablishmentsFiltered(params: ListParams): Promise<Establishment[]> {
  if (USE_MOCKS) return (await fetchEstablishmentsPage({ ...params, page: 1, pageSize: 10_000 })).items
  return fetchAll<Establishment>('/admin/establishments', { sort: '-updatedAt', ...params, page: undefined, pageSize: undefined })
}

export type EstablishmentsSummary = { total: number; byStatus: Partial<Record<EstablishmentStatus, number>>; byCategory: Partial<Record<EstablishmentCategory, number>> }

/** Répartition du catalogue (cartes KPI), indépendante des filtres */
export async function fetchEstablishmentsSummary(): Promise<EstablishmentsSummary> {
  if (USE_MOCKS) {
    const byStatus: EstablishmentsSummary['byStatus'] = {}
    const byCategory: EstablishmentsSummary['byCategory'] = {}
    for (const e of establishments) {
      byStatus[e.status] = (byStatus[e.status] ?? 0) + 1
      byCategory[e.category] = (byCategory[e.category] ?? 0) + 1
    }
    return mockResponse({ total: establishments.length, byStatus, byCategory })
  }
  const { data } = await api.get<EstablishmentsSummary>('/admin/establishments/summary')
  return data
}

export type EstablishmentDetail = { establishment: Establishment; details: EstablishmentDetails; gallery: string[]; notes: InternalNote[] }

export async function fetchEstablishment(id: string): Promise<EstablishmentDetail | null> {
  if (USE_MOCKS) {
    const establishment = establishments.find((e) => e.id === id)
    if (!establishment) return mockResponse(null)
    const gallery = establishmentGalleries[id] ?? (establishment.coverUrl ? [establishment.coverUrl] : [])
    const details: EstablishmentDetails = { ...detailsOf(id), roomTypes: roomTypesOf(establishment) }
    return mockResponse({ establishment, details, gallery, notes: establishmentNotes[id] ?? [] })
  }
  type ApiDetail = Establishment & Partial<EstablishmentDetails> & { media: { url: string; status?: string }[]; notes: InternalNote[] }
  try {
    const { data } = await api.get<ApiDetail>(`/admin/establishments/${id}`)
    const { media, notes, district, address, description, practicalInfo, checkInTime, checkOutTime, roomTypes, ...establishment } = data
    return {
      establishment,
      details: {
        district,
        address,
        description: description ?? '',
        practicalInfo: practicalInfo ?? '',
        checkInTime: checkInTime ?? '14:00',
        checkOutTime: checkOutTime ?? '11:00',
        roomTypes: roomTypes ?? [],
      },
      gallery: media.filter((m) => m.status !== 'rejected').map((m) => m.url),
      notes,
    }
  } catch (error) {
    if ((error as { code?: string }).code === 'notFound') return null
    throw error
  }
}

/* ---------- Création et modification par l'administration (CDC §6) ---------- */

/** Champs de base d'un établissement (mêmes règles que le formulaire partenaire) */
export type EstablishmentFields = Pick<Establishment, 'name' | 'category' | 'city'> & Omit<EstablishmentDetails, 'roomTypes'>

export type CreateEstablishmentInput = EstablishmentFields & {
  partnerId: string
  roomTypes: RoomTypeInput[]
  /** Publié immédiatement (validé), sinon brouillon à compléter par le partenaire */
  publish: boolean
}

/** Création au nom d'un partenaire hébergeur */
export async function createEstablishment(input: CreateEstablishmentInput, actor: Actor): Promise<Establishment> {
  const { partnerId, roomTypes, publish, ...fields } = input
  if (USE_MOCKS) {
    const partner = users.find((u) => u.id === partnerId)
    if (!partner?.partner) return mockError('validation')
    if (!partner.partner.activities.includes('host')) return mockError('activityRequired')
    const e: Establishment = {
      id: mockId('est'),
      name: fields.name,
      category: fields.category,
      city: fields.city,
      photoCount: 0,
      videoCount: 0,
      pricePerNight: 0,
      capacity: 0,
      status: publish ? 'approved' : 'draft',
      partnerId,
      partnerName: partner.partner.companyName,
      updatedAt: new Date().toISOString(),
    }
    establishments.unshift(e)
    setDetails(e.id, fields)
    roomTypesOf(e).splice(0) // pas de type « Standard » implicite : ceux du formulaire
    roomTypes.forEach((r) => addRoomType(e, r))
    syncEstablishmentFromRooms(e)
    // Publication immédiate = validation (journal d'audit) ; le brouillon n'est pas une décision
    if (publish) logAudit(actor, 'establishmentValidate', { type: 'establishment', id: e.id, label: e.name }, 'Créé et publié par l’administration')
    notifyPartner(partnerId, 'validate', { name: e.name, reason: '' }, '/espace-partenaire/etablissements')
    return mockResponse(e)
  }
  const { data } = await api.post<Establishment>('/admin/establishments', { ...fields, partnerId, publish, roomTypes })
  return data
}

/** Modification des champs de base (prix et capacité restent portés par les types de chambre) */
export async function updateEstablishment(vars: { id: string; patch: Partial<EstablishmentFields> }, _actor: Actor): Promise<Establishment> {
  if (USE_MOCKS) {
    const e = establishments.find((x) => x.id === vars.id)
    if (!e) return mockError('notFound')
    const { name, category, city, ...details } = vars.patch
    if (name !== undefined) e.name = name
    if (category !== undefined) e.category = category
    if (city !== undefined) e.city = city
    setDetails(e.id, details)
    e.updatedAt = new Date().toISOString()
    return mockResponse(e)
  }
  const { data } = await api.patch<Establishment>(`/admin/establishments/${vars.id}`, vars.patch)
  return data
}

export async function createRoomType(vars: { establishmentId: string; input: RoomTypeInput }, _actor: Actor): Promise<RoomType> {
  if (USE_MOCKS) {
    const e = establishments.find((x) => x.id === vars.establishmentId)
    if (!e) return mockError('notFound')
    return mockResponse(addRoomType(e, vars.input))
  }
  const { data } = await api.post<RoomType>(`/admin/establishments/${vars.establishmentId}/room-types`, vars.input)
  return data
}

export async function patchRoomType(vars: { id: string; patch: Partial<RoomTypeInput> }, _actor: Actor): Promise<RoomType> {
  if (USE_MOCKS) {
    const room = updateRoomType(vars.id, vars.patch)
    return room ? mockResponse(room) : mockError('notFound')
  }
  const { data } = await api.patch<RoomType>(`/admin/room-types/${vars.id}`, vars.patch)
  return data
}

/** Suppression (l'API ne fait que désactiver un type déjà réservé par le passé ; refus si réservations actives) */
export async function deleteRoomType(vars: { id: string }, _actor: Actor): Promise<void> {
  if (USE_MOCKS) {
    const result = removeRoomType(vars.id)
    if (result === 'notFound') return mockError('notFound')
    if (result === 'inUse') return mockError('inUse')
    return mockResponse(undefined)
  }
  await api.delete(`/admin/room-types/${vars.id}`)
}

/* ---------- Disponibilités (CDC §5) ---------- */

export type AvailabilityRoom = { roomTypeId: string; name: string; units: number; active: boolean; days: Record<string, AvailabilityDay> }
export type AvailabilityRow = Pick<Establishment, 'id' | 'name' | 'city' | 'status' | 'partnerId' | 'partnerName'> & { slug?: string; roomTypes: AvailabilityRoom[] }

/** Nombre maximal de jours d'une plage de disponibilités */
export const AVAILABILITY_MAX_DAYS = 62

/** Une page d'établissements avec l'occupation de chaque type de chambre sur [from, to] (≤ 62 jours) */
export async function fetchAvailabilityPage(params: ListParams & { from: string; to: string }): Promise<Paginated<AvailabilityRow>> {
  if (USE_MOCKS) {
    const { from, to, ...rest } = params
    const rows = establishments
      .filter((e) => (!rest.city || e.city.toLowerCase() === String(rest.city).toLowerCase()) && (!rest.partnerId || e.partnerId === rest.partnerId))
      .toSorted((a, b) => a.city.localeCompare(b.city) || a.name.localeCompare(b.name))
    const page = await mockPage(rows, rest, { search: (e) => [e.name, e.city, e.partnerName] })
    return {
      ...page,
      items: page.items.map((e) => ({
        id: e.id,
        name: e.name,
        city: e.city,
        status: e.status,
        partnerId: e.partnerId,
        partnerName: e.partnerName,
        roomTypes: roomTypesOf(e).map((r) => ({ roomTypeId: r.id, name: r.name, units: r.units, active: r.active, days: availabilityDays(e, r, from, to) })),
      })),
    }
  }
  return fetchPage<AvailabilityRow>('/admin/availability', params)
}

export type EstablishmentDecision = 'validate' | 'reject' | 'requestChanges' | 'disable'

const DECISION_STATUS: Record<EstablishmentDecision, EstablishmentStatus> = {
  validate: 'approved',
  reject: 'disabled',
  requestChanges: 'draft',
  disable: 'disabled',
}

const DECISION_AUDIT = {
  validate: 'establishmentValidate',
  reject: 'establishmentReject',
  requestChanges: 'establishmentRequestChanges',
  disable: 'establishmentDisable',
} as const

export async function reviewEstablishment(vars: { id: string; decision: EstablishmentDecision; reason?: string }, actor: Actor) {
  const { id, decision, reason } = vars
  if (USE_MOCKS) {
    const est = establishments.find((e) => e.id === id)
    if (!est) return mockError('notFound')
    est.status = DECISION_STATUS[decision]
    est.reviewNote = decision === 'validate' ? undefined : reason
    est.updatedAt = new Date().toISOString()
    logAudit(actor, DECISION_AUDIT[decision], { type: 'establishment', id, label: est.name }, reason)
    notifyPartner(est.partnerId, decision, { name: est.name, reason: reason ?? '' }, '/espace-partenaire/etablissements')
    return mockResponse(est)
  }
  const why = reason?.trim() || { validate: '', reject: 'Refusé', requestChanges: 'Corrections demandées', disable: 'Désactivé' }[decision]
  if (decision === 'validate') {
    // En attente → validation ; suspendu → réactivation
    try {
      await api.post(`/admin/establishments/${id}/approve`)
    } catch (error) {
      if ((error as { code?: string }).code !== 'invalidState') throw error
      await api.post(`/admin/establishments/${id}/reactivate`)
    }
  } else if (decision === 'requestChanges') await api.post(`/admin/establishments/${id}/request-changes`, { note: why })
  // Refus d'un établissement soumis ; désactivation d'un établissement en ligne (motif envoyé au partenaire)
  else if (decision === 'reject') await api.post(`/admin/establishments/${id}/reject`, { reason: why })
  else await api.post(`/admin/establishments/${id}/suspend`, { reason: why })
}

/** Note interne (pas d'entrée d'audit : aucune décision) */
export async function addEstablishmentNote(vars: { id: string; body: string }, actor: Actor) {
  if (USE_MOCKS) {
    const note: InternalNote = { id: mockId('note'), at: new Date().toISOString(), authorName: actor.name, body: vars.body.trim() }
    ;(establishmentNotes[vars.id] ??= []).unshift(note)
    return mockResponse(note, 200)
  }
  const { data } = await api.post<InternalNote>(`/admin/establishments/${vars.id}/notes`, { body: vars.body })
  return data
}

/* ---------- Événements ---------- */

export async function fetchEvents(): Promise<PdEvent[]> {
  if (USE_MOCKS) return mockResponse(events)
  return fetchAll<PdEvent>('/admin/events', { sort: '-startAt' })
}

/** Filtres de la liste (comme l'API) : ?status=…&category=…&city=…&organizerId=…&featured=true|false */
const filterEvents = (params: ListParams) =>
  events.filter(
    (e) =>
      inFilter(params.status, e.status) &&
      (!params.category || e.category === params.category) &&
      (!params.city || e.city.toLowerCase() === String(params.city).toLowerCase()) &&
      (!params.organizerId || e.organizerId === params.organizerId) &&
      (!params.featured || e.featured === (params.featured === 'true')),
  )
const eventSorters = { startAt: (e: PdEvent) => e.startAt, createdAt: (e: PdEvent) => e.startAt, title: (e: PdEvent) => e.title }

/** Une page de la liste : tri (startAt, createdAt, title), recherche et filtres côté serveur */
export async function fetchEventsPage(params: ListParams): Promise<Paginated<PdEvent>> {
  if (USE_MOCKS)
    return mockPage(filterEvents(params), params, { search: (e) => [e.title, e.organizerName, e.city, e.venue], sorters: eventSorters, defaultSort: '-startAt' })
  return fetchPage<PdEvent>('/admin/events', { sort: '-startAt', ...params })
}

/** Toutes les lignes correspondant aux filtres (export CSV) */
export async function fetchEventsFiltered(params: ListParams): Promise<PdEvent[]> {
  if (USE_MOCKS) return (await fetchEventsPage({ ...params, page: 1, pageSize: 10_000 })).items
  return fetchAll<PdEvent>('/admin/events', { sort: '-startAt', ...params, page: undefined, pageSize: undefined })
}

export type EventsSummary = {
  total: number
  byStatus: Partial<Record<EventStatus, number>>
  featured: number
  ticketsSold: number
  /** Billetterie encaissée (hors frais de service) et frais de service */
  ticketRevenue: number
  serviceFees: number
}

/** Répartition par statut et billetterie (cartes KPI), indépendante des filtres */
export async function fetchEventsSummary(): Promise<EventsSummary> {
  if (USE_MOCKS) {
    const byStatus: EventsSummary['byStatus'] = {}
    let ticketsSold = 0
    let ticketRevenue = 0
    for (const e of events) {
      byStatus[e.status] = (byStatus[e.status] ?? 0) + 1
      for (const tt of e.ticketTypes) {
        ticketsSold += tt.sold
        ticketRevenue += tt.sold * tt.price
      }
    }
    return mockResponse({ total: events.length, byStatus, featured: events.filter((e) => e.featured).length, ticketsSold, ticketRevenue, serviceFees: 0 })
  }
  const { data } = await api.get<EventsSummary>('/admin/events/summary')
  return data
}

export async function reviewEvent(vars: { id: string; decision: 'validate' | 'reject'; reason?: string }, actor: Actor) {
  const { id, decision, reason } = vars
  if (USE_MOCKS) {
    const ev = events.find((e) => e.id === id)
    if (!ev) return mockError('notFound')
    ev.status = decision === 'validate' ? 'published' : 'draft'
    ev.reviewNote = decision === 'validate' ? undefined : reason
    logAudit(actor, decision === 'validate' ? 'eventValidate' : 'eventReject', { type: 'event', id, label: ev.title }, reason)
    notifyPartner(ev.organizerId, decision === 'validate' ? 'eventValidate' : 'eventReject', { name: ev.title, reason: reason ?? '' }, '/espace-partenaire/evenements')
    return mockResponse(ev)
  }
  if (decision === 'validate') await api.post(`/admin/events/${id}/approve`)
  else await api.post(`/admin/events/${id}/reject`, { reason: reason?.trim() || 'Refusé' })
}

export async function setEventFeatured(vars: { id: string; featured: boolean }, actor: Actor) {
  if (USE_MOCKS) {
    const ev = events.find((e) => e.id === vars.id)
    if (!ev) return mockError('notFound')
    ev.featured = vars.featured
    logAudit(actor, vars.featured ? 'eventFeature' : 'eventUnfeature', { type: 'event', id: ev.id, label: ev.title })
    return mockResponse(ev, 200)
  }
  if (vars.featured) await api.post(`/admin/events/${vars.id}/feature`)
  else await api.delete(`/admin/events/${vars.id}/feature`)
}

export type EventQuotaRow = { establishmentId: string; establishmentName: string; capacity: number; rooms: number }

/** Établissements validés de la ville de l'événement et chambres réservées aux participants (démo) */
export async function fetchEventQuotas(eventId: string): Promise<EventQuotaRow[]> {
  if (USE_MOCKS) {
    const ev = events.find((e) => e.id === eventId)
    const quotas = eventQuotas[eventId] ?? {}
    const rows = establishments
      .filter((e) => e.status === 'approved' && e.city === ev?.city)
      .map((e) => ({ establishmentId: e.id, establishmentName: e.name, capacity: e.capacity, rooms: quotas[e.id] ?? 0 }))
    return mockResponse(rows, 200)
  }
  // L'API ne renvoie que les quotas existants : on les croise avec les établissements validés de la ville
  const [{ data: ev }, { data: quotas }] = await Promise.all([
    api.get<PdEvent>(`/admin/events/${eventId}`),
    api.get<{ establishmentId: string; rooms: number }[]>(`/admin/events/${eventId}/quotas`),
  ])
  const approved = await fetchAll<Establishment>('/admin/establishments', { status: 'approved' })
  const rooms = new Map(quotas.map((q) => [q.establishmentId, q.rooms]))
  return approved
    .filter((e) => e.city.toLowerCase() === ev.city.toLowerCase() || rooms.has(e.id))
    .map((e) => ({ establishmentId: e.id, establishmentName: e.name, capacity: e.capacity, rooms: rooms.get(e.id) ?? 0 }))
}

export async function saveEventQuota(vars: { eventId: string; establishmentId: string; rooms: number }, actor: Actor) {
  if (USE_MOCKS) {
    const ev = events.find((e) => e.id === vars.eventId)
    const est = establishments.find((e) => e.id === vars.establishmentId)
    if (!ev || !est) return mockError('notFound')
    ;(eventQuotas[vars.eventId] ??= {})[vars.establishmentId] = Math.max(0, Math.round(vars.rooms))
    logAudit(actor, 'eventQuota', { type: 'event', id: ev.id, label: ev.title }, `${est.name} : ${vars.rooms}`)
    return mockResponse(null, 200)
  }
  await api.put(`/admin/events/${vars.eventId}/quotas/${vars.establishmentId}`, { rooms: Math.max(0, Math.round(vars.rooms)) })
}
