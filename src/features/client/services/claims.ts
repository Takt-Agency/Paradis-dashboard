import type { Attachment, Claim, ClaimCategory } from '@/domain/types'
import { api, fetchAll, fetchPage, type ListParams, type Paginated } from '@/lib/api'
import { ROUTES } from '@/lib/routes'
import { claims, findUser, fullName } from '@/mocks/db'
import { inFilter, mockError, mockId, mockPage, mockResponse, USE_MOCKS } from '@/mocks/mock'
import { DEFAULT_CLAIM_ATTACHMENT_RULES, mimeOf, type ClaimAttachmentRules } from '../components/attachmentRules'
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
  const list = await fetchAll<MyClaim>('/me/claims')
  return list.map((c) => ({ ...c, messages: c.messages ?? [] })).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
}

/** Une page de « Mes réclamations » : filtre statut(s) (?status=open,inProgress), recherche (numéro, sujet), dernière activité en premier */
export async function fetchMyClaimsPage(userId: string, params: ListParams): Promise<Paginated<MyClaim>> {
  if (USE_MOCKS) {
    const list = claims.filter((c) => c.clientId === userId && inFilter(params.status, c.status)).map(withUnread)
    return mockPage(list, params, { search: (c) => [c.number, c.subject], sorters: { updatedAt: (c) => c.updatedAt }, defaultSort: '-updatedAt' })
  }
  const page = await fetchPage<MyClaim>('/me/claims', params)
  return { ...page, items: page.items.map((c) => ({ ...c, messages: c.messages ?? [] })) }
}

export type MyClaimsSummary = { total: number; byStatus: Partial<Record<Claim['status'], number>>; open: number; unread: number }

/** Répartition des réclamations du client (cartes KPI), indépendante des filtres */
export async function fetchMyClaimsSummary(userId: string): Promise<MyClaimsSummary> {
  if (USE_MOCKS) {
    const mine = claims.filter((c) => c.clientId === userId)
    const byStatus: MyClaimsSummary['byStatus'] = {}
    for (const c of mine) byStatus[c.status] = (byStatus[c.status] ?? 0) + 1
    const closed: Claim['status'][] = ['resolved', 'closed', 'rejected']
    return mockResponse({
      total: mine.length,
      byStatus,
      open: mine.filter((c) => !closed.includes(c.status)).length,
      unread: mine.filter(hasUnreadReply).length,
    })
  }
  const { data } = await api.get<MyClaimsSummary>('/me/claims/summary')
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
  const { data } = await api.get<MyClaim>(`/me/claims/${id}`)
  return data
}

/* ---------- Règles des pièces jointes (GET /public/rules → claimAttachments) ---------- */

export async function fetchClaimAttachmentRules(): Promise<ClaimAttachmentRules> {
  if (USE_MOCKS) return mockResponse(DEFAULT_CLAIM_ATTACHMENT_RULES, 100)
  const { data } = await api.get<{ claimAttachments?: Partial<ClaimAttachmentRules> }>('/public/rules')
  return { ...DEFAULT_CLAIM_ATTACHMENT_RULES, ...data.claimAttachments }
}

/* ---------- Mode API : pièces jointes envoyées au stockage puis contrôlées par le serveur ---------- */

/** Envoie chaque pièce jointe (aperçu local) : déclaration → envoi direct au stockage → contrôle serveur. Renvoie les uploadIds. */
async function uploadAttachments(attachments: Attachment[]): Promise<string[]> {
  const ids: string[] = []
  for (const a of attachments) {
    const blob = await (await fetch(a.url)).blob()
    // L'extension connue fait foi (HEIC / MOV mal typés par le navigateur), sinon le type du blob
    const contentType = mimeOf({ name: a.name, type: blob.type }) || 'application/octet-stream'
    const { data } = await api.post<{ uploadId: string; upload: { method: 'PUT'; url: string } }>('/uploads', { purpose: 'claimAttachment', fileName: a.name, contentType, size: blob.size })
    const put = await fetch(data.upload.url, { method: 'PUT', headers: { 'Content-Type': contentType }, body: blob })
    if (!put.ok) throw Object.assign(new Error('uploadRejected'), { code: 'uploadRejected' })
    await api.post(`/uploads/${data.uploadId}/complete`)
    ids.push(data.uploadId)
  }
  return ids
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
  const attachmentUploadIds = await uploadAttachments(input.attachments)
  const { data } = await api.post<Claim>('/me/claims', {
    category: input.category,
    subject: input.subject.trim(),
    body: input.message.trim(),
    related: input.related ? { kind: input.related.kind, id: input.related.id } : undefined,
    attachmentUploadIds: attachmentUploadIds.length ? attachmentUploadIds : undefined,
  })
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
  const attachmentUploadIds = await uploadAttachments(input.attachments)
  await api.post(`/me/claims/${id}/messages`, { body: input.body.trim(), attachmentUploadIds: attachmentUploadIds.length ? attachmentUploadIds : undefined })
  return fetchClaim(userId, id)
}

export async function rateClaim(userId: string, id: string, satisfaction: number): Promise<Claim> {
  if (USE_MOCKS) {
    const c = claims.find((x) => x.id === id && x.clientId === userId)
    if (!c) return mockError('notFound')
    c.satisfaction = Math.min(5, Math.max(1, Math.round(satisfaction)))
    return mockResponse(c, 300)
  }
  await api.post(`/me/claims/${id}/rating`, { satisfaction: Math.min(5, Math.max(1, Math.round(satisfaction))) })
  return fetchClaim(userId, id)
}
