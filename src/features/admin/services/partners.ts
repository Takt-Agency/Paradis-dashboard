import type { AccountStatus, AuthUser, Establishment, Listing, PartnerActivity, PartnerCancellation, Payout, PdEvent } from '@/domain/types'
import i18n from '@/i18n'
import { api, fetchAll, fetchPage, type ListParams, type Paginated } from '@/lib/api'
import { ROUTES } from '@/lib/routes'
import { bookings, establishments, events, listings, notifications, partnerCancellations, payouts, users } from '@/mocks/db'
import { inFilter, mockError, mockId, mockPage, mockResponse, USE_MOCKS } from '@/mocks/mock'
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

/* ---------- API → types de l'écran ---------- */

type ApiPartner = AuthUser & { windowCount: number; penaltiesDue: number; lastCancellationAt?: string }
type ApiCancellation = PartnerCancellation & { penaltyId?: string; partnerName?: string; inWindow?: boolean; counted?: boolean }

const toSummary = (p: ApiPartner, waivedCount = 0): PartnerSummary => ({
  user: p,
  windowCount: p.windowCount,
  penaltiesDue: p.penaltiesDue,
  waivedCount,
  lastCancellationAt: p.lastCancellationAt,
})

/** penaltyId de chaque annulation (la levée de pénalité porte sur la pénalité, l'écran manipule l'annulation) */
const penaltyIds = new Map<string, string>()

const toRowApi = (c: ApiCancellation, partnerName: string): CancellationRow => {
  if (c.penaltyId) penaltyIds.set(c.id, c.penaltyId)
  return {
    id: c.id,
    partnerId: c.partnerId,
    bookingId: c.bookingId,
    bookingReference: c.bookingReference,
    at: c.at,
    reason: c.reason,
    penalty: c.penalty,
    forceMajeure: c.forceMajeure,
    penaltyWaived: c.penaltyWaived,
    partnerName: c.partnerName ?? partnerName,
    inWindow: c.inWindow ?? c.at >= windowStart(),
    bookingExists: true,
  }
}

export async function fetchPartners(): Promise<PartnerSummary[]> {
  if (USE_MOCKS) {
    const list = users.filter((u) => u.roles.includes('partner')).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    return mockResponse(list.map(summarize), 250)
  }
  // Pénalités levées par partenaire : lues dans les annulations (module pénalités, peut être refusé selon le rôle)
  const [partners, cancellations] = await Promise.all([
    fetchAll<ApiPartner>('/admin/partners', { sort: '-createdAt' }),
    fetchAll<ApiCancellation>('/admin/partner-cancellations').catch(() => [] as ApiCancellation[]),
  ])
  const waived = (id: string) => cancellations.filter((c) => c.partnerId === id && c.penaltyWaived).length
  return partners.map((p) => toSummary(p, waived(p.id)))
}

/** Filtres de la liste (comme l'API) : ?status=active,pending&activity=host,organizer */
const filterPartners = (params: ListParams) =>
  users.filter((u) => u.roles.includes('partner') && inFilter(params.status, u.status) && (!params.activity || (u.partner?.activities ?? []).some((a) => inFilter(params.activity, a))))
const partnerSorters = {
  createdAt: (p: PartnerSummary) => p.user.createdAt,
  name: (p: PartnerSummary) => companyOf(p.user),
  status: (p: PartnerSummary) => p.user.status,
}

/** Une page de la liste : tri (createdAt, name, status), recherche et filtres côté serveur */
export async function fetchPartnersPage(params: ListParams): Promise<Paginated<PartnerSummary>> {
  if (USE_MOCKS)
    return mockPage(filterPartners(params).map(summarize), params, {
      search: (p) => [p.user.partner?.companyName, `${p.user.firstName} ${p.user.lastName}`, p.user.email],
      sorters: partnerSorters,
      defaultSort: '-createdAt',
    })
  const page = await fetchPage<ApiPartner>('/admin/partners', { sort: '-createdAt', ...params })
  return { ...page, items: page.items.map((p) => toSummary(p)) }
}

/** Toutes les lignes correspondant aux filtres (export CSV) */
export async function fetchPartnersFiltered(params: ListParams): Promise<PartnerSummary[]> {
  if (USE_MOCKS) return (await fetchPartnersPage({ ...params, page: 1, pageSize: 10_000 })).items
  return (await fetchAll<ApiPartner>('/admin/partners', { sort: '-createdAt', ...params, page: undefined, pageSize: undefined })).map((p) => toSummary(p))
}

export type PartnersSummary = {
  total: number
  byStatus: Partial<Record<AccountStatus, number>>
  byActivity: Partial<Record<PartnerActivity, number>>
  /** Partenaires au-dessus / au seuil de tolérance d'annulations */
  aboveTolerance: number
  atTolerance: number
  tolerance: number
}

/** Répartition des partenaires (cartes KPI), indépendante des filtres */
export async function fetchPartnersSummary(): Promise<PartnersSummary> {
  if (USE_MOCKS) {
    const list = users.filter((u) => u.roles.includes('partner'))
    const byStatus: Partial<Record<AccountStatus, number>> = {}
    const byActivity: Partial<Record<PartnerActivity, number>> = {}
    for (const u of list) {
      byStatus[u.status] = (byStatus[u.status] ?? 0) + 1
      for (const a of u.partner?.activities ?? []) byActivity[a] = (byActivity[a] ?? 0) + 1
    }
    const tolerance = currentSettings().partnerCancellationTolerance
    const counts = list.map((u) => u.partner?.cancellationCount ?? 0)
    return mockResponse({
      total: list.length,
      byStatus,
      byActivity,
      aboveTolerance: counts.filter((c) => c > tolerance).length,
      atTolerance: counts.filter((c) => c === tolerance).length,
      tolerance,
    })
  }
  const { data } = await api.get<PartnersSummary>('/admin/partners/summary')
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
  type ApiDetail = ApiPartner & {
    establishments: Establishment[]
    events: Pick<PdEvent, 'id' | 'title' | 'status' | 'startAt' | 'city'>[]
    listings: Pick<Listing, 'id' | 'title' | 'status' | 'city' | 'rent'>[]
    cancellations: ApiCancellation[]
    payouts: Omit<Payout, 'beneficiaryId' | 'beneficiaryName' | 'objectLabel' | 'requiresApproval'>[]
  }
  try {
    const { data } = await api.get<ApiDetail>(`/admin/partners/${id}`)
    const name = companyOf(data)
    const cancellations = data.cancellations.map((c) => toRowApi(c, name))
    return {
      ...toSummary(data, cancellations.filter((c) => c.penaltyWaived).length),
      establishments: data.establishments,
      // L'API renvoie une version courte des événements / biens : les champs absents prennent une valeur neutre
      events: data.events.map((e) => ({
        endAt: e.startAt, venue: '', organizerId: data.id, organizerName: name, ticketTypes: [], featured: false, category: 'festival', ...e,
      })),
      listings: data.listings.map((l) => ({
        type: 'apartment', furnished: false, surface: 0, rooms: 0, charges: 0, deposit: 0, district: '', availableFrom: '', ownerId: data.id, ownerName: name, managedByAgency: false, ...l,
      })),
      cancellations,
      payouts: data.payouts.map((p) => ({ ...p, beneficiaryId: data.id, beneficiaryName: name, objectLabel: p.reference, requiresApproval: false })) as Payout[],
    }
  } catch (error) {
    if ((error as { code?: string }).code === 'notFound') return null
    throw error
  }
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
  await api.post(`/admin/partners/${id}/approve`)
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
  await api.post(`/admin/partners/${id}/block`, { reason })
  return { suspended: 0 }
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
  await api.post(`/admin/partners/${id}/unblock`, { reason })
  return { restored: 0 }
}

/* ---------- Annulations et pénalités ---------- */

export async function fetchCancellations(): Promise<CancellationRow[]> {
  if (USE_MOCKS) {
    const since = windowStart()
    return mockResponse(partnerCancellations.map((c) => toRow(c, since)).sort((a, b) => b.at.localeCompare(a.at)), 250)
  }
  return (await fetchAll<ApiCancellation>('/admin/partner-cancellations')).map((c) => toRowApi(c, c.partnerId))
}

/** Filtres de la liste (comme l'API) : partenaire, force majeure, période (ISO) */
const filterCancellations = (params: ListParams) =>
  partnerCancellations.filter(
    (c) =>
      (!params.partnerId || c.partnerId === params.partnerId) &&
      (!params.forceMajeure || c.forceMajeure === (params.forceMajeure === 'true')) &&
      (!params.from || c.at >= String(params.from)) &&
      (!params.to || c.at <= String(params.to)),
  )

/** Une page des annulations partenaires (tri fixe : plus récentes d'abord), recherche et filtres côté serveur */
export async function fetchCancellationsPage(params: ListParams): Promise<Paginated<CancellationRow>> {
  if (USE_MOCKS) {
    const since = windowStart()
    return mockPage(filterCancellations(params).map((c) => toRow(c, since)), params, {
      search: (c) => [c.bookingReference, c.partnerName],
      sorters: { createdAt: (c) => c.at },
      defaultSort: '-createdAt',
    })
  }
  const page = await fetchPage<ApiCancellation>('/admin/partner-cancellations', params)
  return { ...page, items: page.items.map((c) => toRowApi(c, c.partnerId)) }
}

/** Toutes les annulations correspondant aux filtres (export CSV) */
export async function fetchCancellationsFiltered(params: ListParams): Promise<CancellationRow[]> {
  if (USE_MOCKS) return (await fetchCancellationsPage({ ...params, page: 1, pageSize: 10_000 })).items
  return (await fetchAll<ApiCancellation>('/admin/partner-cancellations', { ...params, page: undefined, pageSize: undefined })).map((c) => toRowApi(c, c.partnerId))
}

export type CancellationsSummary = {
  total: number
  /** Annulations comptabilisées (hors force majeure, dans la fenêtre) */
  counted: number
  forceMajeure: number
  penaltiesDue: { count: number; amount: number }
  penaltiesWaived: number
  partnersAtThreshold: number
  tolerance: number
}

/** Indicateurs des annulations et pénalités (cartes KPI), indépendants des filtres */
export async function fetchCancellationsSummary(): Promise<CancellationsSummary> {
  if (USE_MOCKS) {
    const since = windowStart()
    const tolerance = currentSettings().partnerCancellationTolerance
    const due = partnerCancellations.filter((c) => !c.penaltyWaived && c.penalty > 0)
    const perPartner = new Map<string, number>()
    for (const c of partnerCancellations) if (!c.forceMajeure && c.at >= since) perPartner.set(c.partnerId, (perPartner.get(c.partnerId) ?? 0) + 1)
    return mockResponse({
      total: partnerCancellations.length,
      counted: partnerCancellations.filter((c) => !c.forceMajeure && c.at >= since).length,
      forceMajeure: partnerCancellations.filter((c) => c.forceMajeure).length,
      penaltiesDue: { count: due.length, amount: due.reduce((s, c) => s + c.penalty, 0) },
      penaltiesWaived: partnerCancellations.filter((c) => c.penaltyWaived).length,
      partnersAtThreshold: [...perPartner.values()].filter((n) => n >= tolerance).length,
      tolerance,
    })
  }
  const { data } = await api.get<CancellationsSummary>('/admin/partner-cancellations/summary')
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
  let penaltyId = penaltyIds.get(id)
  if (!penaltyId) {
    await fetchCancellations()
    penaltyId = penaltyIds.get(id)
  }
  if (!penaltyId) throw Object.assign(new Error('notFound'), { code: 'notFound' })
  await api.post(`/admin/penalties/${penaltyId}/waive`, { reason })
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
  await api.post(`/admin/partner-cancellations/${id}/force-majeure`, { reason })
}

/** Journal des blocages et déblocages (entrées du journal d'audit) */
export async function fetchBlockLog(): Promise<AuditEntry[]> {
  if (USE_MOCKS) {
    const list = auditLogs.filter((e) => e.action === 'partnerBlock' || e.action === 'partnerUnblock').sort((a, b) => b.at.localeCompare(a.at))
    return mockResponse(list, 200)
  }
  return fetchAll<AuditEntry>('/admin/audit-logs', { action: 'partnerBlock,partnerUnblock' })
}

/** Nom affichable d'un partenaire */
export const partnerName = companyOf
