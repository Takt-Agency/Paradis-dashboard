import type { Attachment, Claim, ClaimCategory } from '@/domain/types'
import { api } from '@/lib/api'
import { ROUTES } from '@/lib/routes'
import { claims, findUser, fullName } from '@/mocks/db'
import { mockError, mockId, mockResponse, USE_MOCKS } from '@/mocks/mock'
import { claimReadAt } from '../mocks'
import { CLIENT_PATHS } from '../nav'
import { pushNotification } from './notify'

// Réclamations du client (CDC §13.5) — pièces jointes contrôlées côté écran ET revérifiées par l'API

export type MyClaim = Claim & { unreadReply: boolean }

/** Le dernier message vient du support / partenaire et n'a pas été lu par le client */
function hasUnreadReply(c: Claim) {
  const last = c.messages[c.messages.length - 1]
  if (!last || last.authorRole === 'client') return false
  const readAt = claimReadAt[c.id]
  return !readAt || readAt < last.at
}

const withUnread = (c: Claim): MyClaim => ({ ...c, unreadReply: hasUnreadReply(c) })

export async function fetchMyClaims(userId: string): Promise<MyClaim[]> {
  if (USE_MOCKS) {
    const list = claims.filter((c) => c.clientId === userId).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    return mockResponse(list.map(withUnread))
  }
  const { data } = await api.get<MyClaim[]>('/claims')
  return data
}

/** Détail d'une réclamation — l'ouverture vaut lecture des réponses */
export async function fetchClaim(userId: string, id: string): Promise<MyClaim> {
  if (USE_MOCKS) {
    const c = claims.find((x) => x.id === id && x.clientId === userId)
    if (!c) return mockError('notFound')
    const result = withUnread(c)
    claimReadAt[c.id] = new Date().toISOString()
    return mockResponse(result)
  }
  const { data } = await api.get<MyClaim>(`/claims/${id}`)
  return data
}

export type NewClaimInput = {
  category: ClaimCategory
  related?: Claim['related']
  subject: string
  message: string
  attachments: Attachment[]
}

export async function createClaim(userId: string, input: NewClaimInput): Promise<Claim> {
  if (USE_MOCKS) {
    const user = findUser(userId)
    if (!user) return mockError('notFound')
    const next = Math.max(1000, ...claims.map((c) => Number(c.number.replace(/\D/g, '')) || 0)) + 1
    const now = new Date().toISOString()
    const name = fullName(user)
    const claim: Claim = {
      id: mockId('cl'),
      number: `REC-${next}`,
      category: input.category,
      subject: input.subject.trim(),
      status: 'open',
      priority: input.category === 'payment' || input.category === 'refund' ? 'high' : 'normal',
      clientId: userId,
      clientName: name,
      related: input.related,
      messages: [{ id: mockId('m'), authorName: name, authorRole: 'client', body: input.message.trim(), attachments: input.attachments, at: now }],
      createdAt: now,
      updatedAt: now,
    }
    claims.unshift(claim)
    claimReadAt[claim.id] = now
    // Accusé de réception au client, alerte à l'équipe support
    pushNotification(userId, 'claimReceived', { number: claim.number }, CLIENT_PATHS.claim(claim.id))
    for (const agent of ['u-support', 'u-admin']) pushNotification(agent, 'adminNewClaim', { number: claim.number, subject: claim.subject }, `${ROUTES.admin}/reclamations`)
    return mockResponse(claim, 700)
  }
  const { data } = await api.post<Claim>('/claims', input)
  return data
}

export const canReply = (c: Claim) => c.status !== 'closed' && c.status !== 'rejected'

export async function replyToClaim(userId: string, id: string, input: { body: string; attachments: Attachment[] }): Promise<Claim> {
  if (USE_MOCKS) {
    const c = claims.find((x) => x.id === id && x.clientId === userId)
    if (!c) return mockError('notFound')
    if (!canReply(c)) return mockError('claimClosed')
    const now = new Date().toISOString()
    c.messages.push({ id: mockId('m'), authorName: c.clientName, authorRole: 'client', body: input.body.trim(), attachments: input.attachments, at: now })
    c.updatedAt = now
    // Une réponse du client relance le traitement
    if (c.status === 'waitingClient' || c.status === 'resolved') c.status = 'inProgress'
    claimReadAt[c.id] = now
    return mockResponse(c, 400)
  }
  const { data } = await api.post<Claim>(`/claims/${id}/messages`, input)
  return data
}

export async function rateClaim(userId: string, id: string, satisfaction: number): Promise<Claim> {
  if (USE_MOCKS) {
    const c = claims.find((x) => x.id === id && x.clientId === userId)
    if (!c) return mockError('notFound')
    c.satisfaction = Math.min(5, Math.max(1, Math.round(satisfaction)))
    return mockResponse(c, 300)
  }
  const { data } = await api.post<Claim>(`/claims/${id}/satisfaction`, { satisfaction })
  return data
}
