import type { Claim, ClaimStatus, Payout, PayoutStatus } from '@/domain/types'
import { api, fetchAll, fetchPage, type ListParams, type Paginated } from '@/lib/api'
import { formatDate } from '@/lib/format'
import { claims, findUser, payouts } from '@/mocks/db'
import { inFilter, mockError, mockId, mockPage, mockResponse, USE_MOCKS } from '@/mocks/mock'
import { downloadCsv } from '../lib/csv'
import { dayKey } from '../lib/dates'
import { downloadApiFile } from '../lib/download'
import { payoutHistory } from '../mocks'
import type { DateRange, ExportFormat } from '../types'

// Reversements FlexPay et réclamations transmises au partenaire (CDC §13.5, §17)

/** Reversements du partenaire (base partagée + historique ancien de démo) */
export const partnerPayouts = (partnerId: string) => [...payouts, ...payoutHistory].filter((p) => p.beneficiaryId === partnerId)

export async function fetchMyPayouts(partnerId: string): Promise<Payout[]> {
  if (USE_MOCKS) return mockResponse(partnerPayouts(partnerId).toSorted((a, b) => b.scheduledAt.localeCompare(a.scheduledAt)))
  // « En attente de double validation » est affiché comme « programmé » côté partenaire
  return (await fetchAll<ApiPayout>('/partner/payouts')).map(toPayout)
}

/** « En attente de double validation » est affiché comme « programmé » côté partenaire */
type ApiPayout = Omit<Payout, 'status'> & { status: Payout['status'] | 'pendingApproval' }
const toPayout = (p: ApiPayout): Payout => ({ ...p, status: p.status === 'pendingApproval' ? 'scheduled' : p.status })

/** Une page des reversements : filtre statut (?status=a,b), tri fixe du plus récent au plus ancien */
export async function fetchMyPayoutsPage(partnerId: string, params: ListParams): Promise<Paginated<Payout>> {
  if (USE_MOCKS) {
    const list = partnerPayouts(partnerId).filter((p) => inFilter(params.status, p.status))
    return mockPage(list, params, { sorters: { scheduledAt: (p) => p.scheduledAt }, defaultSort: '-scheduledAt' })
  }
  const page = await fetchPage<ApiPayout>('/partner/payouts', params)
  return { ...page, items: page.items.map(toPayout) }
}

/** Toutes les lignes correspondant aux filtres (export du relevé) */
export async function fetchMyPayoutsFiltered(partnerId: string, params: ListParams): Promise<Payout[]> {
  if (USE_MOCKS) return (await fetchMyPayoutsPage(partnerId, { ...params, page: 1, pageSize: 10_000 })).items
  return (await fetchAll<ApiPayout>('/partner/payouts', { ...params, page: undefined, pageSize: undefined })).map(toPayout)
}

/**
 * Relevé des reversements sur une plage de jours (`GET /partner/payouts/statement.csv|.xlsx?from&to`, mois courant par défaut).
 * En démo, un CSV généré localement dans les deux formats.
 */
export async function downloadStatement(
  partnerId: string,
  format: ExportFormat,
  range: DateRange,
  labels: { header: string[]; kind: (k: Payout['kind']) => string; status: (s: PayoutStatus) => string },
) {
  const name = `releve_${range.from}_${range.to}`
  if (USE_MOCKS) {
    const date = (p: Payout) => dayKey(p.executedAt ?? p.scheduledAt)
    const rows = partnerPayouts(partnerId)
      .filter((p) => date(p) >= range.from && date(p) <= range.to)
      .toSorted((a, b) => date(a).localeCompare(date(b)))
      .map((p) => [formatDate(date(p)), p.reference, labels.kind(p.kind), p.objectLabel, p.gross, p.penalties, p.net, labels.status(p.status), p.executedAt ? formatDate(p.executedAt) : ''])
    downloadCsv(`${name}.csv`, labels.header, rows)
    return
  }
  await downloadApiFile(`/partner/payouts/statement.${format}`, range, `${name}.${format}`)
}

export type MyPayoutsSummary = {
  total: number
  byStatus: Partial<Record<PayoutStatus, number>>
  /** Net reçu (reversements effectués) */
  paidNet: number
  /** Pénalités retenues sur les reversements effectués */
  deductedPenalties: number
  /** Net des reversements programmés ou en cours */
  upcomingNet: number
  openPenalties: { count: number; amount: number }
  nextPayout?: { amount: number; at: string }
}

/** Totaux des reversements (cartes KPI), indépendants du filtre */
export async function fetchMyPayoutsSummary(partnerId: string): Promise<MyPayoutsSummary> {
  if (USE_MOCKS) {
    const list = partnerPayouts(partnerId)
    const byStatus: Partial<Record<PayoutStatus, number>> = {}
    for (const p of list) byStatus[p.status] = (byStatus[p.status] ?? 0) + 1
    const done = list.filter((p) => p.status === 'done')
    const upcoming = list.filter((p) => p.status === 'scheduled' || p.status === 'processing' || p.status === 'pendingApproval')
    const next = upcoming.toSorted((a, b) => a.scheduledAt.localeCompare(b.scheduledAt))[0]
    return mockResponse({
      total: list.length,
      byStatus,
      paidNet: done.reduce((s, p) => s + p.net, 0),
      deductedPenalties: done.reduce((s, p) => s + p.penalties, 0),
      upcomingNet: upcoming.reduce((s, p) => s + p.net, 0),
      openPenalties: { count: upcoming.filter((p) => p.penalties > 0).length, amount: upcoming.reduce((s, p) => s + p.penalties, 0) },
      nextPayout: next ? { amount: next.net, at: next.scheduledAt } : undefined,
    })
  }
  const { data } = await api.get<MyPayoutsSummary>('/partner/payouts/summary')
  return data
}

export async function fetchForwardedClaims(partnerId: string): Promise<Claim[]> {
  if (USE_MOCKS) return mockResponse(claims.filter((c) => c.partnerId === partnerId).toSorted((a, b) => b.updatedAt.localeCompare(a.updatedAt)))
  return fetchAll<Claim>('/partner/claims')
}

/** Une page des réclamations transmises : filtre statut (?status=a,b), tri fixe par dernière mise à jour */
export async function fetchForwardedClaimsPage(partnerId: string, params: ListParams): Promise<Paginated<Claim>> {
  if (USE_MOCKS) {
    const list = claims.filter((c) => c.partnerId === partnerId && inFilter(params.status, c.status))
    return mockPage(list, params, { search: (c) => [c.number, c.subject, c.clientName], sorters: { updatedAt: (c) => c.updatedAt }, defaultSort: '-updatedAt' })
  }
  return fetchPage<Claim>('/partner/claims', params)
}

export type ForwardedClaimsSummary = { total: number; byStatus: Partial<Record<ClaimStatus, number>>; toAnswer: number }

/** Répartition des réclamations transmises (cartes KPI) */
export async function fetchForwardedClaimsSummary(partnerId: string): Promise<ForwardedClaimsSummary> {
  if (USE_MOCKS) {
    const list = claims.filter((c) => c.partnerId === partnerId)
    const byStatus: Partial<Record<ClaimStatus, number>> = {}
    for (const c of list) byStatus[c.status] = (byStatus[c.status] ?? 0) + 1
    return mockResponse({ total: list.length, byStatus, toAnswer: byStatus.forwarded ?? 0 })
  }
  const { data } = await api.get<ForwardedClaimsSummary>('/partner/claims/summary')
  return data
}

export async function fetchClaim(partnerId: string, id: string): Promise<Claim | null> {
  if (USE_MOCKS) return mockResponse(claims.find((c) => c.id === id && c.partnerId === partnerId) ?? null)
  const { data } = await api.get<Claim>(`/partner/claims/${id}`)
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
  await api.post(`/partner/claims/${id}/messages`, { body })
}
