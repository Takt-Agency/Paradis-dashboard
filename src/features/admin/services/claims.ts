import { canAdmin } from '@/auth/permissions'
import type { Attachment, Claim, ClaimCategory, ClaimMessage, ClaimStatus } from '@/domain/types'
import { api, fetchAll, fetchPage, type ListParams, type Paginated } from '@/lib/api'
import { formatAmount } from '@/lib/format'
import { bookings, claims, users } from '@/mocks/db'
import { inFilter, mockError, mockId, mockPage, mockResponse, USE_MOCKS } from '@/mocks/mock'
import { CLIENT_LINKS, createRefundPayout, notifyUser, refundedFor } from '../demo/operations'
import type { Actor } from '../types'
import { hoursSince } from '../utils/options'
import { logAudit } from './audit'
import { currentSettings } from './settings'

// Réclamations : file de traitement et dossier (CDC §13.5, §16.5)

export const FINAL_STATUSES: ClaimStatus[] = ['resolved', 'closed', 'rejected']

/** Délai de première réponse du support et dépassement du seuil (48 h par défaut) */
export function firstResponse(claim: Claim, now = Date.now()) {
  const limit = currentSettings().claimFirstResponseHours
  const first = claim.messages.find((m) => m.authorRole === 'support')
  const hours = first ? (new Date(first.at).getTime() - new Date(claim.createdAt).getTime()) / 3_600_000 : hoursSince(claim.createdAt, now)
  const overdue = first ? hours > limit : !FINAL_STATUSES.includes(claim.status) && hours > limit
  return { answered: Boolean(first), hours, overdue, limit }
}

const find = (id: string) => claims.find((c) => c.id === id)
const label = (c: Claim) => `${c.number} · ${c.subject}`

/* ---------- Correspondance avec l'API ---------- */

type ApiClaimRow = Omit<Claim, 'messages'> & { firstRespondedAt?: string; messages?: ClaimMessage[] }

/**
 * La liste de l'API ne contient pas les messages. Le calcul du délai de première réponse (firstResponse)
 * lit le premier message du support : on le reconstitue à partir de `firstRespondedAt`.
 */
const toClaim = (c: ApiClaimRow): Claim => ({
  ...c,
  messages:
    c.messages ??
    (c.firstRespondedAt ? [{ id: `${c.id}-first`, authorName: '', authorRole: 'support', body: '', attachments: [], at: c.firstRespondedAt }] : []),
})

/** Remboursable par réclamation (réservation liée : total payé moins déjà remboursé), chargé avec le dossier */
const refundables = new Map<string, { reference: string; max: number; paymentId: string }>()

async function loadRefundable(c: Claim) {
  refundables.delete(c.id)
  if (c.related?.kind !== 'booking') return
  try {
    const { data } = await api.get<{ reference: string; payments: { id: string; amount: number; refundedAmount: number; status: string }[] }>(`/admin/bookings/${c.related.id}`)
    const paid = data.payments.filter((p) => p.status === 'paid' || p.status === 'partiallyRefunded')
    const best = paid.sort((a, b) => b.amount - b.refundedAmount - (a.amount - a.refundedAmount))[0]
    if (best && best.amount - best.refundedAmount > 0) refundables.set(c.id, { reference: data.reference, max: best.amount - best.refundedAmount, paymentId: best.id })
  } catch {
    // Pas d'accès aux réservations : pas de remboursement proposé depuis la réclamation
  }
}

export async function fetchClaims(): Promise<Claim[]> {
  if (USE_MOCKS) return mockResponse([...claims].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)), 250)
  const rows = await fetchAll<ApiClaimRow>('/admin/claims')
  return rows.map(toClaim)
}

const PRIORITY_RANK = { low: 0, normal: 1, high: 2, urgent: 3 }
const OPEN_STATUSES: ClaimStatus[] = ['open', 'inProgress', 'waitingClient', 'forwarded']

/** Filtres de la liste (comme l'API) : statut(s), catégorie(s), priorité(s), agent (id, 'none'), partenaire, client, délai dépassé */
const filterClaims = (params: ListParams) => {
  const assignee = params.assigneeId ? users.find((u) => u.id === params.assigneeId) : undefined
  const assigneeName = assignee ? `${assignee.firstName} ${assignee.lastName}` : undefined
  return claims.filter(
    (c) =>
      inFilter(params.status, c.status) &&
      inFilter(params.category, c.category) &&
      inFilter(params.priority, c.priority) &&
      (!params.assigneeId || (params.assigneeId === 'none' ? !c.assigneeName : c.assigneeName === assigneeName)) &&
      (!params.partnerId || c.partnerId === params.partnerId) &&
      (!params.clientId || c.clientId === params.clientId) &&
      (!(params.overdue === '1' || params.overdue === 'true') || firstResponse(c).overdue),
  )
}
const claimSorters = {
  createdAt: (c: Claim) => c.createdAt,
  updatedAt: (c: Claim) => c.updatedAt,
  priority: (c: Claim) => PRIORITY_RANK[c.priority],
  firstResponseDueAt: (c: Claim) => c.createdAt,
}

/** Une page de la file : tri (createdAt, updatedAt, priority, firstResponseDueAt), recherche et filtres côté serveur */
export async function fetchClaimsPage(params: ListParams): Promise<Paginated<Claim>> {
  if (USE_MOCKS)
    return mockPage(filterClaims(params), params, { search: (c) => [c.number, c.subject, c.clientName, c.related?.label], sorters: claimSorters, defaultSort: '-updatedAt' })
  const page = await fetchPage<ApiClaimRow>('/admin/claims', params)
  return { ...page, items: page.items.map(toClaim) }
}

/** Toutes les lignes correspondant aux filtres (export CSV) */
export async function fetchClaimsFiltered(params: ListParams): Promise<Claim[]> {
  if (USE_MOCKS) return (await fetchClaimsPage({ ...params, page: 1, pageSize: 10_000 })).items
  return (await fetchAll<ApiClaimRow>('/admin/claims', { ...params, page: undefined, pageSize: undefined })).map(toClaim)
}

export type ClaimsSummary = {
  total: number
  byStatus: Partial<Record<ClaimStatus, number>>
  byCategory: Partial<Record<ClaimCategory, number>>
  /** Réclamations non terminées (ouvertes, en cours, en attente du client, transmises) */
  open: number
  /** Délai de première réponse dépassé */
  overdue: number
  unassigned: number
  satisfaction: { average: number | null; count: number }
}

/** Répartition de la file (cartes KPI), indépendante des filtres */
export async function fetchClaimsSummary(): Promise<ClaimsSummary> {
  if (USE_MOCKS) {
    const byStatus: Partial<Record<ClaimStatus, number>> = {}
    const byCategory: Partial<Record<ClaimCategory, number>> = {}
    for (const c of claims) {
      byStatus[c.status] = (byStatus[c.status] ?? 0) + 1
      byCategory[c.category] = (byCategory[c.category] ?? 0) + 1
    }
    const ongoing = claims.filter((c) => OPEN_STATUSES.includes(c.status))
    const rated = claims.filter((c) => c.satisfaction)
    return mockResponse({
      total: claims.length,
      byStatus,
      byCategory,
      open: ongoing.length,
      overdue: claims.filter((c) => firstResponse(c).overdue).length,
      unassigned: ongoing.filter((c) => !c.assigneeName).length,
      satisfaction: { average: rated.length ? Math.round((rated.reduce((s, c) => s + (c.satisfaction ?? 0), 0) / rated.length) * 10) / 10 : null, count: rated.length },
    })
  }
  const { data } = await api.get<ClaimsSummary>('/admin/claims/summary')
  return data
}

export async function fetchClaim(id: string): Promise<Claim | null> {
  if (USE_MOCKS) return mockResponse(find(id) ?? null, 200)
  const { data } = await api.get<ApiClaimRow>(`/admin/claims/${id}`)
  const claim = toClaim(data)
  await loadRefundable(claim)
  return claim
}

/** Agents pouvant traiter les réclamations (rôle avec « gérer » sur le module) */
export async function fetchAgents(): Promise<{ id: string; name: string }[]> {
  if (USE_MOCKS) {
    const agents = users.filter((u) => u.status === 'active' && canAdmin(u, 'claims', 'manage')).map((u) => ({ id: u.id, name: `${u.firstName} ${u.lastName}` }))
    return mockResponse(agents, 150)
  }
  const { data } = await api.get<{ id: string; name: string }[]>('/admin/agents')
  return data.map(({ id, name }) => ({ id, name }))
}

/** Montant remboursable lié à la réclamation (total de la réservation rattachée, moins ce qui est déjà remboursé) */
export function refundableFor(claim: Claim) {
  if (!USE_MOCKS) {
    const r = refundables.get(claim.id)
    return r ? { reference: r.reference, max: r.max } : undefined
  }
  if (claim.related?.kind !== 'booking') return undefined
  const b = bookings.find((x) => x.id === claim.related?.id)
  if (!b || b.paymentStatus === 'pending' || b.paymentStatus === 'failed') return undefined
  return { reference: b.reference, max: Math.max(0, b.total - refundedFor(b.reference)) }
}

function pushMessage(c: Claim, actor: Actor, body: string, attachments: Attachment[] = []) {
  const message: ClaimMessage = { id: mockId('m'), authorName: actor.name, authorRole: 'support', body, attachments, at: new Date().toISOString() }
  c.messages.push(message)
  c.updatedAt = message.at
  c.assigneeName ??= actor.name
}

const notifyClient = (c: Claim) => notifyUser(c.clientId, 'claims.notify.reply', { number: c.number }, CLIENT_LINKS.claim(c.id))

export async function replyClaim(input: { id: string; body: string; attachments: Attachment[] }, actor: Actor): Promise<Claim> {
  if (USE_MOCKS) {
    const c = find(input.id)
    if (!c) return mockError('notFound')
    pushMessage(c, actor, input.body, input.attachments)
    if (c.status === 'open' || c.status === 'waitingClient') c.status = 'inProgress'
    logAudit(actor, 'claimReply', { type: 'claim', id: c.id, label: label(c) })
    notifyClient(c)
    return mockResponse(c)
  }
  // Pièces jointes : l'API attend des envois préalables (/uploads) — non branché ici, seul le texte part
  const { data } = await api.post<ApiClaimRow>(`/admin/claims/${input.id}/messages`, { body: input.body })
  return toClaim(data)
}

export async function requestClaimInfo(input: { id: string; body: string }, actor: Actor): Promise<Claim> {
  if (USE_MOCKS) {
    const c = find(input.id)
    if (!c) return mockError('notFound')
    pushMessage(c, actor, input.body)
    c.status = 'waitingClient'
    logAudit(actor, 'claimRequestInfo', { type: 'claim', id: c.id, label: label(c) }, input.body)
    notifyClient(c)
    return mockResponse(c)
  }
  const { data } = await api.post<ApiClaimRow>(`/admin/claims/${input.id}/request-info`, { body: input.body })
  return toClaim(data)
}

export async function assignClaim(input: { id: string; agentName: string }, actor: Actor): Promise<Claim> {
  if (USE_MOCKS) {
    const c = find(input.id)
    if (!c) return mockError('notFound')
    c.assigneeName = input.agentName
    if (c.status === 'open') c.status = 'inProgress'
    c.updatedAt = new Date().toISOString()
    logAudit(actor, 'claimAssign', { type: 'claim', id: c.id, label: label(c) }, input.agentName)
    return mockResponse(c)
  }
  const agents = await fetchAgents()
  const agent = agents.find((a) => a.name === input.agentName)
  const { data } = await api.post<ApiClaimRow>(`/admin/claims/${input.id}/assign`, { assigneeId: agent?.id ?? null })
  return toClaim(data)
}

export async function forwardClaim(input: { id: string; note: string }, actor: Actor): Promise<Claim> {
  if (USE_MOCKS) {
    const c = find(input.id)
    if (!c?.partnerId) return mockError('notFound')
    pushMessage(c, actor, input.note)
    c.status = 'forwarded'
    logAudit(actor, 'claimForward', { type: 'claim', id: c.id, label: label(c) }, input.note)
    notifyUser(c.partnerId, 'claims.notify.forwarded', { number: c.number }, '/espace-partenaire/reclamations')
    return mockResponse(c)
  }
  const { data } = await api.post<ApiClaimRow>(`/admin/claims/${input.id}/forward`, { note: input.note })
  return toClaim(data)
}

export type RefundMode = 'none' | 'full' | 'partial'
export type ResolveInput = { id: string; response: string; gesture: string; refundMode: RefundMode; refundAmount: number }

export async function resolveClaim(input: ResolveInput, actor: Actor): Promise<Claim> {
  if (USE_MOCKS) {
    const c = find(input.id)
    if (!c) return mockError('notFound')
    const refundable = refundableFor(c)
    const amount = !refundable || input.refundMode === 'none' ? 0 : input.refundMode === 'full' ? refundable.max : Math.min(Math.round(input.refundAmount), refundable.max)
    const body = [input.response.trim(), input.gesture.trim()].filter(Boolean).join('\n\n')
    pushMessage(c, actor, body)
    c.status = 'resolved'
    if (amount > 0 && refundable) {
      const payout = createRefundPayout(c.clientId, c.clientName, amount, `${refundable.reference} · ${c.number}`)
      const b = bookings.find((x) => x.reference === refundable.reference)
      if (b) {
        b.refund = { amount: (b.refund?.amount ?? 0) + amount, status: payout.status }
        b.paymentStatus = b.refund.amount >= b.total ? 'refunded' : 'partiallyRefunded'
      }
      logAudit(actor, 'refundCreate', { type: 'payout', id: payout.id, label: `${payout.reference} · ${c.number}` }, input.response)
    }
    logAudit(actor, 'claimResolve', { type: 'claim', id: c.id, label: label(c) }, [input.gesture.trim(), amount > 0 ? formatAmount(amount) : ''].filter(Boolean).join(' — '))
    notifyClient(c)
    return mockResponse(c)
  }
  const r = refundables.get(input.id)
  const amount = !r || input.refundMode === 'none' ? 0 : input.refundMode === 'full' ? r.max : Math.min(Math.round(input.refundAmount), r.max)
  const resolution = [input.response.trim(), input.gesture.trim()].filter(Boolean).join('\n\n')
  const { data } = await api.post<ApiClaimRow>(`/admin/claims/${input.id}/resolve`, {
    resolution,
    ...(r && amount > 0 ? { refund: { paymentId: r.paymentId, amount } } : {}),
  })
  return toClaim(data)
}

/** Clôture ou rejet motivé */
export async function closeClaim(input: { id: string; reason: string; reject: boolean }, actor: Actor): Promise<Claim> {
  if (USE_MOCKS) {
    const c = find(input.id)
    if (!c) return mockError('notFound')
    pushMessage(c, actor, input.reason)
    c.status = input.reject ? 'rejected' : 'closed'
    logAudit(actor, input.reject ? 'claimReject' : 'claimClose', { type: 'claim', id: c.id, label: label(c) }, input.reason)
    notifyClient(c)
    return mockResponse(c)
  }
  const { data } = await api.post<ApiClaimRow>(`/admin/claims/${input.id}/${input.reject ? 'reject' : 'close'}`, { reason: input.reason })
  return toClaim(data)
}
