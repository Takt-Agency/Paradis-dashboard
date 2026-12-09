import type { Payment, PaymentStatus, Payout, PayoutStatus } from '@/domain/types'
import { api, fetchAll } from '@/lib/api'
import { bookings, payments, payouts } from '@/mocks/db'
import { mockError, mockResponse, USE_MOCKS } from '@/mocks/mock'
import { createRefundPayout, refundedFor } from '../demo/operations'
import { payoutApprovals, reconciliation } from '../mocks'
import type { Actor } from '../types'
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
