import type { Claim, Payout } from '@/domain/types'
import { api } from '@/lib/api'
import { claims, findUser, payouts } from '@/mocks/db'
import { mockError, mockId, mockResponse, USE_MOCKS } from '@/mocks/mock'
import { payoutHistory } from '../mocks'

// Reversements FlexPay et réclamations transmises au partenaire (CDC §13.5, §17)

/** Reversements du partenaire (base partagée + historique ancien de démo) */
export const partnerPayouts = (partnerId: string) => [...payouts, ...payoutHistory].filter((p) => p.beneficiaryId === partnerId)

export async function fetchMyPayouts(partnerId: string): Promise<Payout[]> {
  if (USE_MOCKS) return mockResponse(partnerPayouts(partnerId).toSorted((a, b) => b.scheduledAt.localeCompare(a.scheduledAt)))
  const { data } = await api.get<Payout[]>('/payouts', { params: { beneficiaryId: 'me' } })
  return data
}

export async function fetchForwardedClaims(partnerId: string): Promise<Claim[]> {
  if (USE_MOCKS) return mockResponse(claims.filter((c) => c.partnerId === partnerId).toSorted((a, b) => b.updatedAt.localeCompare(a.updatedAt)))
  const { data } = await api.get<Claim[]>('/claims', { params: { partnerId: 'me' } })
  return data
}

export async function fetchClaim(partnerId: string, id: string): Promise<Claim | null> {
  if (USE_MOCKS) return mockResponse(claims.find((c) => c.id === id && c.partnerId === partnerId) ?? null)
  const { data } = await api.get<Claim>(`/claims/${id}`)
  return data
}

export async function replyToClaim(partnerId: string, id: string, body: string) {
  if (USE_MOCKS) {
    const c = claims.find((x) => x.id === id && x.partnerId === partnerId)
    const user = findUser(partnerId)
    if (!c || !user) return mockError('notFound')
    if (user.status === 'blocked') return mockError('readOnly')
    const at = new Date().toISOString()
    c.messages.push({ id: mockId('m'), authorName: user.partner?.companyName ?? `${user.firstName} ${user.lastName}`, authorRole: 'partner', body, attachments: [], at })
    c.updatedAt = at
    return mockResponse(null)
  }
  await api.post(`/claims/${id}/messages`, { body })
}
