import type { Payment, PaymentMethod, PaymentStatus, Payout, PayoutStatus } from '@/domain/types'
import { api, fetchAll, fetchPage, type ListParams, type Paginated } from '@/lib/api'
import { payments, payouts } from '@/mocks/db'
import { inFilter, mockPage, mockResponse, USE_MOCKS } from '@/mocks/mock'

// Historique des paiements FlexPay et des remboursements du client (CDC §13.6, §17)

export type MyPayments = { payments: Payment[]; refunds: Payout[] }

export async function fetchMyPayments(userId: string): Promise<MyPayments> {
  if (USE_MOCKS) {
    return mockResponse({
      payments: payments.filter((p) => p.payerId === userId).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      refunds: payouts.filter((p) => p.kind === 'refund' && p.beneficiaryId === userId).sort((a, b) => b.scheduledAt.localeCompare(a.scheduledAt)),
    })
  }
  const [p, r] = await Promise.all([fetchAll<ApiPayment>('/me/payments'), fetchAll<ApiRefund>('/me/refunds')])
  return { payments: p.map(toPayment), refunds: r.map(toRefund) }
}

/** Une page des paiements du client : filtres statut(s) et nature(s) (?status=paid,failed&kind=stay), du plus récent au plus ancien */
export async function fetchMyPaymentsPage(userId: string, params: ListParams): Promise<Paginated<Payment>> {
  if (USE_MOCKS) {
    const list = payments.filter((p) => p.payerId === userId && inFilter(params.status, p.status) && inFilter(params.kind, p.kind))
    return mockPage(list, params, { sorters: { createdAt: (p) => p.createdAt }, defaultSort: '-createdAt' })
  }
  const page = await fetchPage<ApiPayment>('/me/payments', params)
  return { ...page, items: page.items.map(toPayment) }
}

/** Une page des remboursements du client (pas de filtre côté API), du plus récent au plus ancien */
export async function fetchMyRefundsPage(userId: string, params: ListParams): Promise<Paginated<Payout>> {
  if (USE_MOCKS) {
    const list = payouts.filter((p) => p.kind === 'refund' && p.beneficiaryId === userId)
    return mockPage(list, params, { sorters: { scheduledAt: (p) => p.scheduledAt }, defaultSort: '-scheduledAt' })
  }
  const page = await fetchPage<ApiRefund>('/me/refunds', { page: params.page, pageSize: params.pageSize })
  return { ...page, items: page.items.map(toRefund) }
}

/* ---------- Mode API : formats renvoyés par /me/payments et /me/refunds ---------- */

type ApiPayment = Omit<Payment, 'status' | 'payerName'> & { status: PaymentStatus | 'expired'; payerName?: string }
type ApiRefund = {
  id: string
  reference: string
  beneficiaryId: string
  beneficiaryName?: string
  amount: number
  objectLabel: string
  status: PayoutStatus | 'pendingApproval'
  executedAt?: string
  createdAt: string
}

/** Un paiement abandonné (délai dépassé) s'affiche comme un échec */
export const toPayment = (p: ApiPayment): Payment => ({ ...p, payerName: p.payerName ?? '', status: p.status === 'expired' ? 'failed' : p.status })

const toRefund = (r: ApiRefund): Payout => ({
  id: r.id,
  reference: r.reference,
  kind: 'refund',
  beneficiaryId: r.beneficiaryId,
  beneficiaryName: r.beneficiaryName ?? '',
  gross: r.amount,
  penalties: 0,
  net: r.amount,
  status: r.status === 'pendingApproval' ? 'scheduled' : r.status,
  objectLabel: r.objectLabel,
  scheduledAt: r.createdAt,
  executedAt: r.executedAt,
  requiresApproval: false,
})

export type PayKind = 'stay' | 'modification' | 'ticket' | 'rent' | 'moveIn'
export type PayDetails = { method: PaymentMethod; phone?: string }

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/**
 * Paiement FlexPay asynchrone : création du paiement (clé d'idempotence : un double clic ne débite qu'une fois),
 * puis attente de la confirmation (Mobile Money : validation sur le téléphone). Rejette avec le code `paymentFailed`.
 */
export async function payAndWait(kind: PayKind, objectId: string, details: PayDetails, timeoutMs = 120_000): Promise<Payment> {
  const { data } = await api.post<{ payment: ApiPayment; next: { type: 'confirmOnPhone' } | { type: 'redirect'; url: string } }>(
    '/me/payments',
    { kind, objectId, method: details.method, phone: details.method === 'mobileMoney' ? details.phone?.replace(/[^\d+]/g, '') : undefined },
    { headers: { 'Idempotency-Key': crypto.randomUUID() } },
  )
  let payment = data.payment
  const end = Date.now() + timeoutMs
  while (payment.status === 'pending' && Date.now() < end) {
    await sleep(1500)
    payment = (await api.get<ApiPayment>(`/me/payments/${payment.id}`)).data
  }
  if (payment.status !== 'paid') throw Object.assign(new Error('paymentFailed'), { code: 'paymentFailed' })
  return toPayment(payment)
}
