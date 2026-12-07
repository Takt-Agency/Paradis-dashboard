import type { Payment, Payout } from '@/domain/types'
import { api } from '@/lib/api'
import { payments, payouts } from '@/mocks/db'
import { mockResponse, USE_MOCKS } from '@/mocks/mock'

// Historique des paiements FlexPay et des remboursements du client (CDC §13.6, §17)

export type MyPayments = { payments: Payment[]; refunds: Payout[] }

export async function fetchMyPayments(userId: string): Promise<MyPayments> {
  if (USE_MOCKS) {
    return mockResponse({
      payments: payments.filter((p) => p.payerId === userId).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      refunds: payouts.filter((p) => p.kind === 'refund' && p.beneficiaryId === userId).sort((a, b) => b.scheduledAt.localeCompare(a.scheduledAt)),
    })
  }
  const [p, r] = await Promise.all([api.get<Payment[]>('/payments'), api.get<Payout[]>('/payments/refunds')])
  return { payments: p.data, refunds: r.data }
}
