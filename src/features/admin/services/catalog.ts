import type { Establishment, EstablishmentStatus, PdEvent } from '@/domain/types'
import i18n from '@/i18n'
import { api } from '@/lib/api'
import { establishments, events, findUser, notifications } from '@/mocks/db'
import { mockError, mockId, mockResponse, USE_MOCKS } from '@/mocks/mock'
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
  const { data } = await api.get<Establishment[]>('/establishments')
  return data
}

export type EstablishmentDetail = { establishment: Establishment; gallery: string[]; notes: InternalNote[] }

export async function fetchEstablishment(id: string): Promise<EstablishmentDetail | null> {
  if (USE_MOCKS) {
    const establishment = establishments.find((e) => e.id === id)
    if (!establishment) return mockResponse(null)
    const gallery = establishmentGalleries[id] ?? (establishment.coverUrl ? [establishment.coverUrl] : [])
    return mockResponse({ establishment, gallery, notes: establishmentNotes[id] ?? [] })
  }
  const { data } = await api.get<EstablishmentDetail>(`/establishments/${id}`)
  return data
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
  if (decision === 'validate') await api.post(`/establishments/${id}/validate`)
  else await api.post(`/establishments/${id}/reject`, { reason, status: DECISION_STATUS[decision] })
}

/** Note interne (pas d'entrée d'audit : aucune décision) */
export async function addEstablishmentNote(vars: { id: string; body: string }, actor: Actor) {
  if (USE_MOCKS) {
    const note: InternalNote = { id: mockId('note'), at: new Date().toISOString(), authorName: actor.name, body: vars.body.trim() }
    ;(establishmentNotes[vars.id] ??= []).unshift(note)
    return mockResponse(note, 200)
  }
  const { data } = await api.post<InternalNote>(`/establishments/${vars.id}/notes`, { body: vars.body })
  return data
}

/* ---------- Événements ---------- */

export async function fetchEvents(): Promise<PdEvent[]> {
  if (USE_MOCKS) return mockResponse(events)
  const { data } = await api.get<PdEvent[]>('/events')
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
  await api.post(`/events/${id}/${decision}`, decision === 'reject' ? { reason } : undefined)
}

export async function setEventFeatured(vars: { id: string; featured: boolean }, actor: Actor) {
  if (USE_MOCKS) {
    const ev = events.find((e) => e.id === vars.id)
    if (!ev) return mockError('notFound')
    ev.featured = vars.featured
    logAudit(actor, vars.featured ? 'eventFeature' : 'eventUnfeature', { type: 'event', id: ev.id, label: ev.title })
    return mockResponse(ev, 200)
  }
  await api.patch(`/events/${vars.id}`, { featured: vars.featured })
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
  const { data } = await api.get<EventQuotaRow[]>(`/events/${eventId}/quotas`)
  return data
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
  await api.put(`/events/${vars.eventId}/quotas/${vars.establishmentId}`, { rooms: vars.rooms })
}
