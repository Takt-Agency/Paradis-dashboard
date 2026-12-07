import { canAdmin } from '@/auth/permissions'
import type { Attachment, Claim, ClaimMessage, ClaimStatus } from '@/domain/types'
import { api } from '@/lib/api'
import { formatAmount } from '@/lib/format'
import { bookings, claims, users } from '@/mocks/db'
import { mockError, mockId, mockResponse, USE_MOCKS } from '@/mocks/mock'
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

export async function fetchClaims(): Promise<Claim[]> {
  if (USE_MOCKS) return mockResponse([...claims].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)), 250)
  const { data } = await api.get<Claim[]>('/claims')
  return data
}

export async function fetchClaim(id: string): Promise<Claim | null> {
  if (USE_MOCKS) return mockResponse(find(id) ?? null, 200)
  const { data } = await api.get<Claim>(`/claims/${id}`)
  return data
}

/** Agents pouvant traiter les réclamations (rôle avec « gérer » sur le module) */
export async function fetchAgents(): Promise<{ id: string; name: string }[]> {
  if (USE_MOCKS) {
    const agents = users.filter((u) => u.status === 'active' && canAdmin(u, 'claims', 'manage')).map((u) => ({ id: u.id, name: `${u.firstName} ${u.lastName}` }))
    return mockResponse(agents, 150)
  }
  const { data } = await api.get<{ id: string; name: string }[]>('/claims/agents')
  return data
}

/** Montant remboursable lié à la réclamation (total de la réservation rattachée, moins ce qui est déjà remboursé) */
export function refundableFor(claim: Claim) {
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
  const { data } = await api.post<Claim>(`/claims/${input.id}/messages`, input)
  return data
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
  const { data } = await api.post<Claim>(`/claims/${input.id}/messages`, { ...input, requestInfo: true })
  return data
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
  const { data } = await api.post<Claim>(`/claims/${input.id}/assign`, input)
  return data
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
  const { data } = await api.post<Claim>(`/claims/${input.id}/forward`, input)
  return data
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
  const { data } = await api.post<Claim>(`/claims/${input.id}/resolve`, input)
  return data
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
  const { data } = await api.post<Claim>(`/claims/${input.id}/${input.reject ? 'reject' : 'close'}`, { reason: input.reason })
  return data
}
