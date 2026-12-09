import type { Payment, PaymentStatus, Payout, PayoutStatus } from '@/domain/types'
import { api, fetchAll, fetchPage, type ListParams, type Paginated } from '@/lib/api'
import { downloadFile } from '@/lib/download'
import { bookings, payments, payouts } from '@/mocks/db'
import { inFilter, mockError, mockPage, mockResponse, USE_MOCKS } from '@/mocks/mock'
import { createRefundPayout, refundedFor } from '../demo/operations'
import { payoutApprovals, reconciliation } from '../mocks'
import type { Actor } from '../types'
import { downloadCsv } from '../utils/csv'
import { logAudit } from './audit'

// Encaissements, reversements et remboursements FlexPay (CDC §17)

export type PaymentRow = Payment & { reconciliation?: 'matched' | 'anomaly'; refunded: number }
export type PayoutApproval = { actorId: string; actorName: string; at: string }
export type PayoutRow = Payout & { approvals: PayoutApproval[] }

/** Nombre de validations exigées pour un décaissement au-delà du seuil (CDC §17.4) */
export const REQUIRED_APPROVALS = 2

/** Décaissement en attente de la double validation */
export const awaitingApproval = (p: PayoutRow) => p.requiresApproval && p.status === 'scheduled' && p.approvals.length < REQUIRED_APPROVALS

/* ---------- Correspondance avec l'API ---------- */

type ApiPayment = Omit<Payment, 'status'> & { status: PaymentStatus | 'expired'; refundedAmount: number; reconciled?: 'matched' | 'anomaly' }
type ApiMoneyOut = {
  id: string
  reference: string
  kind: Payout['kind']
  beneficiaryId: string
  beneficiaryName?: string
  objectLabel: string
  gross?: number
  penalties?: number
  net?: number
  amount?: number
  status: PayoutStatus | 'pendingApproval'
  requiresApproval?: boolean
  approvals?: number
  scheduledAt?: string
  executedAt?: string
  createdAt: string
}

/** Un paiement expiré (délai de paiement dépassé) s'affiche comme échoué */
const toPaymentRow = (p: ApiPayment): PaymentRow => ({
  ...p,
  status: p.status === 'expired' ? 'failed' : p.status,
  refunded: p.refundedAmount,
  reconciliation: p.reconciled,
})

/** Remboursements « à valider » (manuels au-delà du seuil) : l'API les approuve sur une autre route que les reversements */
const refundIds = new Set<string>()

function toPayoutRow(p: ApiMoneyOut, isRefund: boolean): PayoutRow {
  const waiting = p.status === 'pendingApproval'
  const count = p.approvals ?? 0
  const gross = isRefund ? (p.amount ?? 0) : (p.gross ?? 0)
  return {
    id: p.id,
    reference: p.reference,
    kind: isRefund ? 'refund' : p.kind,
    beneficiaryId: p.beneficiaryId,
    beneficiaryName: p.beneficiaryName ?? '',
    gross,
    penalties: isRefund ? 0 : (p.penalties ?? 0),
    net: isRefund ? gross : (p.net ?? 0),
    // « À valider » = programmé en attente de validations (même lecture que le mode démo)
    status: p.status === 'pendingApproval' ? 'scheduled' : p.status,
    objectLabel: p.objectLabel,
    scheduledAt: p.scheduledAt ?? p.createdAt,
    executedAt: p.executedAt,
    requiresApproval: isRefund ? waiting : Boolean(p.requiresApproval),
    // L'API ne donne que le nombre de validations (pas encore leurs auteurs)
    approvals: Array.from({ length: waiting ? count : p.requiresApproval ? REQUIRED_APPROVALS : 0 }, (_, i) => ({
      actorId: `approval-${i + 1}`,
      actorName: '—',
      at: p.scheduledAt ?? p.createdAt,
    })),
  }
}

export async function fetchPayments(): Promise<PaymentRow[]> {
  if (USE_MOCKS) {
    const rows = payments.map((p) => ({ ...p, reconciliation: reconciliation[p.id], refunded: refundedFor(p.objectLabel) }))
    return mockResponse(rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt)), 250)
  }
  const rows = await fetchAll<ApiPayment>('/admin/payments', { sort: '-createdAt' })
  return rows.map(toPaymentRow)
}

/** Reversements et remboursements (hors démo : `/payouts` et `/refunds`) */
export async function fetchPayouts(): Promise<PayoutRow[]> {
  if (USE_MOCKS) {
    const rows = payouts.map((p) => ({ ...p, approvals: payoutApprovals[p.id] ?? [] }))
    return mockResponse(rows.sort((a, b) => b.scheduledAt.localeCompare(a.scheduledAt)), 250)
  }
  const [list, refunds] = await Promise.all([fetchAll<ApiMoneyOut>('/admin/payouts'), fetchAll<ApiMoneyOut>('/admin/refunds')])
  refundIds.clear()
  refunds.forEach((r) => refundIds.add(r.id))
  return [...list.map((p) => toPayoutRow(p, false)), ...refunds.map((r) => toPayoutRow(r, true))].sort((a, b) => b.scheduledAt.localeCompare(a.scheduledAt))
}

/* ---------- Listes paginées côté serveur ---------- */

const mockPaymentRows = (): PaymentRow[] => payments.map((p) => ({ ...p, reconciliation: reconciliation[p.id], refunded: refundedFor(p.objectLabel) }))
const mockPayoutRows = (): PayoutRow[] => payouts.map((p) => ({ ...p, approvals: payoutApprovals[p.id] ?? [] }))

/** Paramètres propres aux écrans (onglet, filtre « à valider ») retirés avant l'appel API */
const toApiParams = ({ tab: _tab, approval, ...rest }: ListParams): ListParams => (approval === 'pending' ? { ...rest, status: 'pendingApproval' } : rest)

/** Filtres de la liste des encaissements (comme l'API) : statut(s), type(s), moyen(s) de paiement, payeur, période */
const filterPayments = (params: ListParams) =>
  mockPaymentRows().filter(
    (p) =>
      inFilter(params.status, p.status) &&
      inFilter(params.kind, p.kind) &&
      inFilter(params.method, p.method) &&
      (!params.payerId || p.payerId === params.payerId) &&
      (!params.from || p.createdAt >= String(params.from)) &&
      (!params.to || p.createdAt <= String(params.to)),
  )

/** Une page des encaissements : tri (createdAt, amount), recherche et filtres côté serveur */
export async function fetchPaymentsPage(params: ListParams): Promise<Paginated<PaymentRow>> {
  if (USE_MOCKS)
    return mockPage(filterPayments(params), params, {
      search: (p) => [p.reference, p.payerName, p.objectLabel],
      sorters: { createdAt: (p) => p.createdAt, amount: (p) => p.amount },
      defaultSort: '-createdAt',
    })
  const page = await fetchPage<ApiPayment>('/admin/payments', { sort: '-createdAt', ...toApiParams(params) })
  return { ...page, items: page.items.map(toPaymentRow) }
}

/** Toutes les lignes correspondant aux filtres (export comptable) */
export async function fetchPaymentsFiltered(params: ListParams): Promise<PaymentRow[]> {
  if (USE_MOCKS) return (await fetchPaymentsPage({ ...params, page: 1, pageSize: 10_000 })).items
  return (await fetchAll<ApiPayment>('/admin/payments', { sort: '-createdAt', ...toApiParams(params), page: undefined, pageSize: undefined })).map(toPaymentRow)
}

export type PaymentsSummary = {
  total: number
  byStatus: Partial<Record<PaymentStatus, number>>
  /** Montants encaissés (payés ou partiellement remboursés), frais de service compris */
  collected: number
  serviceFees: number
  refunded: number
  openRefunds: { count: number; amount: number }
  openPayouts: { count: number; amount: number }
  payoutsAwaitingApproval: number
}

/** Totaux des encaissements (cartes KPI), indépendants des filtres */
export async function fetchPaymentsSummary(): Promise<PaymentsSummary> {
  if (USE_MOCKS) {
    const rows = mockPaymentRows()
    const byStatus: Partial<Record<PaymentStatus, number>> = {}
    for (const p of rows) byStatus[p.status] = (byStatus[p.status] ?? 0) + 1
    const settled = rows.filter((p) => p.status !== 'pending' && p.status !== 'failed')
    const outs = mockPayoutRows()
    const open = (list: PayoutRow[]) => ({ count: list.length, amount: list.reduce((s, p) => s + p.net, 0) })
    return mockResponse({
      total: rows.length,
      byStatus,
      collected: settled.reduce((s, p) => s + p.amount, 0),
      serviceFees: settled.reduce((s, p) => s + p.serviceFee, 0),
      refunded: rows.reduce((s, p) => s + p.refunded, 0),
      openRefunds: open(outs.filter((p) => p.kind === 'refund' && (p.status === 'scheduled' || p.status === 'processing'))),
      openPayouts: open(outs.filter((p) => p.kind !== 'refund' && (p.status === 'scheduled' || p.status === 'processing'))),
      payoutsAwaitingApproval: outs.filter(awaitingApproval).length,
    })
  }
  const { data } = await api.get<PaymentsSummary>('/admin/payments/summary')
  return data
}

/** Filtres des décaissements (comme l'API) : statut(s), partenaire, « à valider » */
const filterMoneyOut = (rows: PayoutRow[], params: ListParams) =>
  rows.filter(
    (p) =>
      inFilter(params.status, p.status) &&
      (!params.partnerId || p.beneficiaryId === params.partnerId) &&
      (params.approval !== 'pending' || awaitingApproval(p)) &&
      (params.requiresApproval === undefined || params.requiresApproval === '' || String(p.requiresApproval) === String(params.requiresApproval)),
  )
const moneyOutSearch = (p: PayoutRow) => [p.reference, p.beneficiaryName, p.objectLabel]

/** Une page des reversements (tri fixe : date programmée décroissante) */
export async function fetchPayoutsPage(params: ListParams): Promise<Paginated<PayoutRow>> {
  if (USE_MOCKS) return mockPage(filterMoneyOut(mockPayoutRows().filter((p) => p.kind !== 'refund'), params), params, { search: moneyOutSearch, sorters: { scheduledAt: (p) => p.scheduledAt }, defaultSort: '-scheduledAt' })
  const page = await fetchPage<ApiMoneyOut>('/admin/payouts', toApiParams(params))
  return { ...page, items: page.items.map((p) => toPayoutRow(p, false)) }
}

/** Une page des remboursements (tri fixe : création décroissante) */
export async function fetchRefundsPage(params: ListParams): Promise<Paginated<PayoutRow>> {
  if (USE_MOCKS) return mockPage(filterMoneyOut(mockPayoutRows().filter((p) => p.kind === 'refund'), params), params, { search: moneyOutSearch, sorters: { scheduledAt: (p) => p.scheduledAt }, defaultSort: '-scheduledAt' })
  const page = await fetchPage<ApiMoneyOut>('/admin/refunds', toApiParams(params))
  page.items.forEach((r) => refundIds.add(r.id))
  return { ...page, items: page.items.map((p) => toPayoutRow(p, true)) }
}

/** Toutes les lignes correspondant aux filtres (export comptable) */
export async function fetchMoneyOutFiltered(kind: 'payouts' | 'refunds', params: ListParams): Promise<PayoutRow[]> {
  if (USE_MOCKS) return (await (kind === 'refunds' ? fetchRefundsPage : fetchPayoutsPage)({ ...params, page: 1, pageSize: 10_000 })).items
  const rows = await fetchAll<ApiMoneyOut>(`/admin/${kind}`, { ...toApiParams(params), page: undefined, pageSize: undefined })
  if (kind === 'refunds') rows.forEach((r) => refundIds.add(r.id))
  return rows.map((p) => toPayoutRow(p, kind === 'refunds'))
}

export type MoneyOutSummary = {
  total: number
  byStatus: Partial<Record<PayoutStatus, number>>
  /** Montant net par statut */
  amountByStatus: Partial<Record<PayoutStatus, number>>
  gross: number
  penalties: number
  net: number
}

/** Totaux par statut d'une liste de décaissements (les « à valider » sont comptés en pendingApproval) */
function summarizeMoneyOut(rows: PayoutRow[]): MoneyOutSummary {
  const byStatus: Partial<Record<PayoutStatus, number>> = {}
  const amountByStatus: Partial<Record<PayoutStatus, number>> = {}
  for (const p of rows) {
    const status: PayoutStatus = awaitingApproval(p) ? 'pendingApproval' : p.status
    byStatus[status] = (byStatus[status] ?? 0) + 1
    amountByStatus[status] = (amountByStatus[status] ?? 0) + p.net
  }
  return {
    total: rows.length,
    byStatus,
    amountByStatus,
    gross: rows.reduce((s, p) => s + p.gross, 0),
    penalties: rows.reduce((s, p) => s + p.penalties, 0),
    net: rows.reduce((s, p) => s + p.net, 0),
  }
}

/** Totaux des reversements (cartes KPI et compteur d'onglet) */
export async function fetchPayoutsSummary(): Promise<MoneyOutSummary> {
  if (USE_MOCKS) return mockResponse(summarizeMoneyOut(mockPayoutRows().filter((p) => p.kind !== 'refund')))
  const { data } = await api.get<MoneyOutSummary>('/admin/payouts/summary')
  return data
}

/** Totaux des remboursements : pas d'endpoint de synthèse côté API, calculés sur la liste complète (volume faible) */
export async function fetchRefundsSummary(): Promise<MoneyOutSummary> {
  if (USE_MOCKS) return mockResponse(summarizeMoneyOut(mockPayoutRows().filter((p) => p.kind === 'refund')))
  return summarizeMoneyOut(await fetchMoneyOutFiltered('refunds', {}))
}

/** Validation d'un décaissement : deux personnes distinctes, la seconde déclenche le virement */
export async function approvePayout(id: string, actor: Actor): Promise<PayoutRow> {
  if (USE_MOCKS) {
    const p = payouts.find((x) => x.id === id)
    if (!p) return mockError('notFound')
    const list = (payoutApprovals[id] ??= [])
    if (list.some((a) => a.actorId === actor.id)) return mockError('alreadyApproved')
    if (p.status !== 'scheduled') return mockError('notAllowed')
    list.push({ actorId: actor.id, actorName: actor.name, at: new Date().toISOString() })
    if (list.length >= REQUIRED_APPROVALS) p.status = 'processing'
    logAudit(actor, 'payoutApprove', { type: 'payout', id: p.id, label: `${p.reference} · ${p.objectLabel}` }, `${list.length}/${REQUIRED_APPROVALS}`)
    return mockResponse({ ...p, approvals: list })
  }
  await api.post(`/admin/${refundIds.has(id) ? 'refunds' : 'payouts'}/${id}/approve`)
  const rows = await fetchPayouts()
  return rows.find((r) => r.id === id) as PayoutRow
}

/** Relance d'un décaissement échoué */
export async function retryPayout(id: string, actor: Actor): Promise<Payout> {
  if (USE_MOCKS) {
    const p = payouts.find((x) => x.id === id)
    if (!p) return mockError('notFound')
    if (p.status !== 'failed') return mockError('notAllowed')
    p.status = 'scheduled'
    p.scheduledAt = new Date().toISOString()
    logAudit(actor, 'payoutRetry', { type: 'payout', id: p.id, label: `${p.reference} · ${p.objectLabel}` })
    return mockResponse(p)
  }
  await api.post(`/admin/${refundIds.has(id) ? 'refunds' : 'payouts'}/${id}/retry`)
  const rows = await fetchPayouts()
  return rows.find((r) => r.id === id) as Payout
}

export type ReconcileResult = { matched: number; anomalies: number }

/** Rapprochement avec le relevé FlexPay (démo) : un même payeur débité deux fois du même montant le même jour = anomalie */
export async function reconcilePayments(_: void, actor: Actor): Promise<ReconcileResult> {
  if (USE_MOCKS) {
    const seen = new Map<string, string>()
    let matched = 0
    let anomalies = 0
    const settled = payments.filter((p) => p.status !== 'pending' && p.status !== 'failed').sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    for (const p of settled) {
      const key = `${p.payerId}|${p.amount}|${p.createdAt.slice(0, 10)}`
      if (seen.has(key)) {
        reconciliation[p.id] = 'anomaly'
        anomalies++
      } else {
        seen.set(key, p.id)
        reconciliation[p.id] = 'matched'
        matched++
      }
    }
    logAudit(actor, 'paymentReconcile', { type: 'payment', id: 'flexpay', label: 'Relevé FlexPay' }, `${matched} / ${anomalies}`)
    return mockResponse({ matched, anomalies }, 600)
  }
  // Tout l'historique jusqu'à maintenant (le relevé FlexPay couvre la même période)
  const { data } = await api.post<{ matched: number; anomalies: unknown[] }>('/admin/payments/reconciliations', { from: '2020-01-01T00:00:00Z', to: new Date().toISOString() })
  return { matched: data.matched, anomalies: data.anomalies.length }
}

/** Premier et dernier jour du mois courant (yyyy-MM-dd) : plage par défaut de l'export comptable */
export function currentMonthRange() {
  const now = new Date()
  const from = new Date(now.getFullYear(), now.getMonth(), 1)
  const to = new Date(now.getFullYear(), now.getMonth() + 1, 0)
  return { from: from.toLocaleDateString('en-CA'), to: to.toLocaleDateString('en-CA') }
}

/**
 * Export comptable Excel de la période (feuilles Paiements, Remboursements, Reversements, Pénalités).
 * Démo : un CSV des encaissements et décaissements de la période.
 */
export async function exportAccounting(range: { from: string; to: string }): Promise<string> {
  if (USE_MOCKS) {
    const inRange = (iso: string) => iso.slice(0, 10) >= range.from && iso.slice(0, 10) <= range.to
    const name = `export-comptable_${range.from}_${range.to}.csv`
    const rows: (string | number)[][] = [
      ...mockPaymentRows().filter((p) => inRange(p.createdAt)).map((p) => ['payment', p.reference, p.createdAt, p.kind, p.payerName, p.objectLabel, p.amount, p.serviceFee, p.status]),
      ...mockPayoutRows().filter((p) => inRange(p.executedAt ?? p.scheduledAt)).map((p) => [p.kind === 'refund' ? 'refund' : 'payout', p.reference, p.executedAt ?? p.scheduledAt, p.kind, p.beneficiaryName, p.objectLabel, p.net, p.penalties, p.status]),
    ]
    downloadCsv(name, ['type', 'reference', 'date', 'kind', 'party', 'object', 'amount', 'fee_or_penalties', 'status'], rows)
    return mockResponse(name, 200)
  }
  return downloadFile('/admin/payments/export.xlsx', range)
}

/** Remboursement total ou partiel d'un encaissement */
export async function refundPayment(input: { id: string; amount: number; reason: string }, actor: Actor): Promise<Payout> {
  if (USE_MOCKS) {
    const p = payments.find((x) => x.id === input.id)
    if (!p) return mockError('notFound')
    const remaining = p.amount - refundedFor(p.objectLabel)
    const amount = Math.min(Math.round(input.amount), remaining)
    if (amount <= 0) return mockError('notAllowed')
    const payout = createRefundPayout(p.payerId, p.payerName, amount, p.objectLabel)
    p.status = amount >= remaining ? 'refunded' : 'partiallyRefunded'
    // Réservation liée : statut de paiement et remboursement visibles côté client
    const booking = bookings.find((b) => b.reference === p.objectLabel)
    if (booking) {
      booking.paymentStatus = p.status
      booking.refund = { amount: (booking.refund?.amount ?? 0) + amount, status: payout.status }
    }
    logAudit(actor, 'refundCreate', { type: 'payout', id: payout.id, label: `${payout.reference} · ${p.objectLabel}` }, input.reason)
    return mockResponse(payout)
  }
  const { data } = await api.post<ApiMoneyOut>('/admin/refunds', { paymentId: input.id, amount: Math.round(input.amount), reason: input.reason })
  return toPayoutRow(data, true)
}
