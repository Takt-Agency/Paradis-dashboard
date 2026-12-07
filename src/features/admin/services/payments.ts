import type { Payment, Payout } from '@/domain/types'
import { api } from '@/lib/api'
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

export async function fetchPayments(): Promise<PaymentRow[]> {
  if (USE_MOCKS) {
    const rows = payments.map((p) => ({ ...p, reconciliation: reconciliation[p.id], refunded: refundedFor(p.objectLabel) }))
    return mockResponse(rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt)), 250)
  }
  const { data } = await api.get<PaymentRow[]>('/payments')
  return data
}

/** Reversements et remboursements (hors démo : `/payouts` et `/refunds`) */
export async function fetchPayouts(): Promise<PayoutRow[]> {
  if (USE_MOCKS) {
    const rows = payouts.map((p) => ({ ...p, approvals: payoutApprovals[p.id] ?? [] }))
    return mockResponse(rows.sort((a, b) => b.scheduledAt.localeCompare(a.scheduledAt)), 250)
  }
  const [{ data: list }, { data: refunds }] = await Promise.all([api.get<PayoutRow[]>('/payouts'), api.get<PayoutRow[]>('/refunds')])
  return [...list, ...refunds]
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
  const { data } = await api.post<PayoutRow>(`/payouts/${id}/approve`)
  return data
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
  const { data } = await api.post<Payout>(`/payouts/${id}/retry`)
  return data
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
  const { data } = await api.post<ReconcileResult>('/payments/reconcile')
  return data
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
  const { data } = await api.post<Payout>('/refunds', input)
  return data
}
