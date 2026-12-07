import type { AuthUser, Establishment, Listing, PartnerCancellation, Payout, PdEvent } from '@/domain/types'
import i18n from '@/i18n'
import { api } from '@/lib/api'
import { ROUTES } from '@/lib/routes'
import { bookings, establishments, events, listings, notifications, partnerCancellations, payouts, users } from '@/mocks/db'
import { mockError, mockId, mockResponse, USE_MOCKS } from '@/mocks/mock'
import { auditLogs } from '../mocks'
import type { Actor, AuditEntry } from '../types'
import { logAudit } from './audit'
import { currentSettings } from './settings'

// Partenaires, annulations, pénalités et blocages (CDC §10.4, §10.5, §16.3)

export type CancellationRow = PartnerCancellation & {
  partnerName: string
  /** Dans la fenêtre glissante du compteur (paramètres) */
  inWindow: boolean
  /** La réservation existe dans la base (lien vers la fiche) */
  bookingExists: boolean
}

export type PartnerSummary = {
  user: AuthUser
  /** Annulations comptabilisées sur la fenêtre glissante (hors force majeure) */
  windowCount: number
  penaltiesDue: number
  waivedCount: number
  lastCancellationAt?: string
}

export type PartnerDetail = PartnerSummary & {
  establishments: Establishment[]
  events: PdEvent[]
  listings: Listing[]
  cancellations: CancellationRow[]
  payouts: Payout[]
}

const companyOf = (u: AuthUser) => u.partner?.companyName ?? `${u.firstName} ${u.lastName}`

function windowStart() {
  const d = new Date()
  d.setMonth(d.getMonth() - currentSettings().partnerCancellationWindowMonths)
  return d.toISOString()
}

function toRow(c: PartnerCancellation, since = windowStart()): CancellationRow {
  const partner = users.find((u) => u.id === c.partnerId)
  return {
    ...c,
    partnerName: partner ? companyOf(partner) : c.partnerId,
    inWindow: c.at >= since,
    bookingExists: bookings.some((b) => b.id === c.bookingId),
  }
}

function summarize(user: AuthUser): PartnerSummary {
  const since = windowStart()
  const list = partnerCancellations.filter((c) => c.partnerId === user.id)
  return {
    user,
    windowCount: list.filter((c) => c.at >= since && !c.forceMajeure).length,
    penaltiesDue: list.filter((c) => !c.penaltyWaived).reduce((sum, c) => sum + c.penalty, 0),
    waivedCount: list.filter((c) => c.penaltyWaived).length,
    lastCancellationAt: list.map((c) => c.at).sort().at(-1),
  }
}

/** Notification in-app envoyée au partenaire, dans sa langue (base partagée avec l'Espace Partenaire) */
function notifyPartner(user: AuthUser, kind: 'validated' | 'blocked' | 'unblocked', reason?: string) {
  const t = i18n.getFixedT(user.language, 'admin')
  notifications.push({
    id: mockId('n'),
    userId: user.id,
    title: t(`partners.notify.${kind}Title`),
    body: t(`partners.notify.${kind}Body`, { reason: reason ?? '' }),
    at: new Date().toISOString(),
    read: false,
    to: ROUTES.partner,
  })
}

export async function fetchPartners(): Promise<PartnerSummary[]> {
  if (USE_MOCKS) {
    const list = users.filter((u) => u.roles.includes('partner')).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    return mockResponse(list.map(summarize), 250)
  }
  const { data } = await api.get<PartnerSummary[]>('/partners')
  return data
}

export async function fetchPartner(id: string): Promise<PartnerDetail | null> {
  if (USE_MOCKS) {
    const user = users.find((u) => u.id === id && u.roles.includes('partner'))
    if (!user) return mockResponse(null)
    return mockResponse({
      ...summarize(user),
      establishments: establishments.filter((e) => e.partnerId === id),
      events: events.filter((e) => e.organizerId === id).sort((a, b) => b.startAt.localeCompare(a.startAt)),
      listings: listings.filter((l) => l.ownerId === id),
      cancellations: partnerCancellations
        .filter((c) => c.partnerId === id)
        .map((c) => toRow(c))
        .sort((a, b) => b.at.localeCompare(a.at)),
      payouts: payouts.filter((p) => p.beneficiaryId === id).sort((a, b) => b.scheduledAt.localeCompare(a.scheduledAt)),
    })
  }
  const [{ data }, { data: cancellations }] = await Promise.all([
    api.get<PartnerDetail>(`/partners/${id}`),
    api.get<CancellationRow[]>(`/partners/${id}/cancellations`),
  ])
  return { ...data, cancellations }
}

/** Valide un compte partenaire en attente */
export async function validatePartner(id: string, actor: Actor) {
  if (USE_MOCKS) {
    const user = users.find((u) => u.id === id)
    if (!user) return mockError('notFound')
    user.status = 'active'
    logAudit(actor, 'partnerValidate', { type: 'partner', id, label: companyOf(user) })
    notifyPartner(user, 'validated')
    return mockResponse(null)
  }
  await api.post(`/partners/${id}/validate`)
}

/** Établissements publiés qui seraient suspendus par un blocage */
export const suspendableCount = (detail: PartnerDetail) => detail.establishments.filter((e) => e.status === 'approved').length

/** Bloque le partenaire : consultation seule, établissements publiés suspendus */
export async function blockPartner({ id, reason }: { id: string; reason: string }, actor: Actor) {
  if (USE_MOCKS) {
    const user = users.find((u) => u.id === id)
    if (!user) return mockError('notFound')
    user.status = 'blocked'
    const now = new Date().toISOString()
    let suspended = 0
    establishments
      .filter((e) => e.partnerId === id && e.status === 'approved')
      .forEach((e) => {
        e.status = 'suspended'
        e.updatedAt = now
        suspended++
      })
    logAudit(actor, 'partnerBlock', { type: 'partner', id, label: companyOf(user) }, reason)
    notifyPartner(user, 'blocked', reason)
    return mockResponse({ suspended })
  }
  const { data } = await api.post<{ suspended: number }>(`/partners/${id}/block`, { reason })
  return data
}

/** Débloque le partenaire (super-administrateur) : établissements suspendus remis en ligne */
export async function unblockPartner({ id, reason }: { id: string; reason: string }, actor: Actor) {
  if (USE_MOCKS) {
    const user = users.find((u) => u.id === id)
    if (!user) return mockError('notFound')
    user.status = 'active'
    const now = new Date().toISOString()
    let restored = 0
    establishments
      .filter((e) => e.partnerId === id && e.status === 'suspended')
      .forEach((e) => {
        e.status = 'approved'
        e.updatedAt = now
        restored++
      })
    logAudit(actor, 'partnerUnblock', { type: 'partner', id, label: companyOf(user) }, reason)
    notifyPartner(user, 'unblocked', reason)
    return mockResponse({ restored })
  }
  const { data } = await api.post<{ restored: number }>(`/partners/${id}/unblock`, { reason })
  return data
}

/* ---------- Annulations et pénalités ---------- */

export async function fetchCancellations(): Promise<CancellationRow[]> {
  if (USE_MOCKS) {
    const since = windowStart()
    return mockResponse(partnerCancellations.map((c) => toRow(c, since)).sort((a, b) => b.at.localeCompare(a.at)), 250)
  }
  const { data } = await api.get<CancellationRow[]>('/cancellations')
  return data
}

/** Lève la pénalité d'une annulation (non retenue sur les reversements) */
export async function waivePenalty({ id, reason }: { id: string; reason: string }, actor: Actor) {
  if (USE_MOCKS) {
    const c = partnerCancellations.find((x) => x.id === id)
    if (!c) return mockError('notFound')
    c.penaltyWaived = true
    logAudit(actor, 'penaltyWaive', { type: 'cancellation', id, label: `${c.bookingReference} · ${toRow(c).partnerName}` }, reason)
    return mockResponse(null)
  }
  await api.post(`/penalties/${id}/waive`, { reason })
}

/** Qualifie une annulation en force majeure : non comptabilisée (compteur décrémenté) et pénalité levée */
export async function qualifyForceMajeure({ id, reason }: { id: string; reason: string }, actor: Actor) {
  if (USE_MOCKS) {
    const c = partnerCancellations.find((x) => x.id === id)
    if (!c) return mockError('notFound')
    const row = toRow(c)
    c.forceMajeure = true
    c.penaltyWaived = true
    const partner = users.find((u) => u.id === c.partnerId)?.partner
    if (partner && row.inWindow) partner.cancellationCount = Math.max(0, partner.cancellationCount - 1)
    const booking = bookings.find((b) => b.id === c.bookingId)
    if (booking?.cancellation) booking.cancellation.forceMajeure = true
    logAudit(actor, 'cancellationForceMajeure', { type: 'cancellation', id, label: `${c.bookingReference} · ${row.partnerName}` }, reason)
    return mockResponse(null)
  }
  await api.post(`/cancellations/${id}/force-majeure`, { reason })
}

/** Journal des blocages et déblocages (entrées du journal d'audit) */
export async function fetchBlockLog(): Promise<AuditEntry[]> {
  if (USE_MOCKS) {
    const list = auditLogs.filter((e) => e.action === 'partnerBlock' || e.action === 'partnerUnblock').sort((a, b) => b.at.localeCompare(a.at))
    return mockResponse(list, 200)
  }
  const { data } = await api.get<AuditEntry[]>('/audit-logs', { params: { action: 'partnerBlock,partnerUnblock' } })
  return data
}

/** Nom affichable d'un partenaire */
export const partnerName = companyOf
