import type { Lease, PaymentMethod, RentInstallment, RentalApplication } from '@/domain/types'
import { api, fetchAll } from '@/lib/api'
import { API_URL } from '@/lib/env'
import { formatAmount } from '@/lib/format'
import { ROUTES } from '@/lib/routes'
import { applications, leases, payments, payouts, rents } from '@/mocks/db'
import { mockError, mockId, mockResponse, USE_MOCKS } from '@/mocks/mock'
import { DEMO_SIGNATURE_CODE } from '../mocks'
import { CLIENT_PATHS } from '../nav'
import { pushNotification } from './notify'
import { payAndWait } from './payments'

// Location longue durée côté locataire : candidatures, contrats, échéancier, quittances (CDC §12, §13.4)

export type Receipt = { id: string; rentId: string; leaseId: string; leaseNumber: string; period: string; amount: number; paidAt: string; url: string }

export type MyRentals = {
  applications: RentalApplication[]
  leases: Lease[]
  rents: RentInstallment[]
  receipts: Receipt[]
}

const toReceipt = (r: RentInstallment, lease?: Lease): Receipt => ({
  id: `rc-${r.id}`,
  rentId: r.id,
  leaseId: r.leaseId,
  leaseNumber: lease?.number ?? '',
  period: r.period,
  amount: r.amount + r.serviceFee,
  paidAt: r.paidAt ?? r.dueDate,
  url: r.receiptUrl ?? '#',
})

function mockRentals(userId: string): MyRentals {
  const myLeases = leases.filter((l) => l.tenantId === userId)
  const ids = new Set(myLeases.map((l) => l.id))
  const myRents = rents.filter((r) => ids.has(r.leaseId)).sort((a, b) => a.dueDate.localeCompare(b.dueDate))
  return {
    applications: applications.filter((a) => a.applicantId === userId).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    leases: myLeases,
    rents: myRents,
    receipts: myRents
      .filter((r) => r.status === 'paid')
      .map((r) => toReceipt(r, myLeases.find((l) => l.id === r.leaseId)))
      .reverse(),
  }
}

export async function fetchMyRentals(userId: string): Promise<MyRentals> {
  if (USE_MOCKS) return mockResponse(mockRentals(userId))
  const [applications, leaseList, rentList] = await Promise.all([
    fetchAll<RentalApplication>('/me/applications'),
    fetchAll<Lease>('/me/leases'),
    fetchAll<RentInstallment>('/me/rent-installments'),
  ])
  return apiRentals(applications, leaseList, rentList)
}

/* ---------- Mode API ---------- */

/** Lien de quittance de l'API (/api/v1/…) → URL absolue du back-end */
const apiFileUrl = (path?: string) => (path ? new URL(path, API_URL).toString() : undefined)

function apiRentals(applications: RentalApplication[], leaseList: Lease[], rentList: RentInstallment[]): MyRentals {
  const rents = rentList.map((r) => ({ ...r, receiptUrl: apiFileUrl(r.receiptUrl) })).sort((a, b) => a.dueDate.localeCompare(b.dueDate))
  return {
    applications: applications.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    leases: leaseList,
    rents,
    receipts: rents
      .filter((r) => r.status === 'paid')
      .map((r) => toReceipt(r, leaseList.find((l) => l.id === r.leaseId)))
      .reverse(),
  }
}

export type LeaseDetail = { lease: Lease; rents: RentInstallment[]; receipts: Receipt[] }

export async function fetchLease(userId: string, id: string): Promise<LeaseDetail> {
  if (USE_MOCKS) {
    const all = mockRentals(userId)
    const lease = all.leases.find((l) => l.id === id)
    if (!lease) return mockError('notFound')
    return mockResponse({ lease, rents: all.rents.filter((r) => r.leaseId === id), receipts: all.receipts.filter((r) => r.leaseId === id) })
  }
  const [{ data: lease }, rentList] = await Promise.all([api.get<Lease>(`/me/leases/${id}`), fetchAll<RentInstallment>('/me/rent-installments')])
  const all = apiRentals([], [lease], rentList.filter((r) => r.leaseId === id))
  return { lease, rents: all.rents, receipts: all.receipts }
}

export const canSign = (l: Lease) => l.signatureStatus === 'toSign' || l.signatureStatus === 'partiallySigned'

/* ---------- Signature électronique par code à usage unique ---------- */

export async function requestSignatureCode(userId: string, id: string): Promise<{ sentTo: string }> {
  if (USE_MOCKS) {
    const lease = leases.find((l) => l.id === id && l.tenantId === userId)
    return lease && canSign(lease) ? mockResponse({ sentTo: 'sms' }, 400) : mockError('notFound')
  }
  const { data } = await api.post<{ sentTo: string; channel: 'sms' | 'email' }>(`/me/leases/${id}/signature-code`)
  return data
}

export async function signLease(userId: string, id: string, code: string): Promise<Lease> {
  if (USE_MOCKS) {
    const lease = leases.find((l) => l.id === id && l.tenantId === userId)
    if (!lease || !canSign(lease)) return mockError('notFound')
    if (code !== DEMO_SIGNATURE_CODE) return mockError('invalidCode', 500)
    lease.signatureStatus = 'signed'
    if (lease.status === 'draft') lease.status = 'active'
    pushNotification(userId, 'leaseSigned', { number: lease.number }, CLIENT_PATHS.lease(lease.id))
    pushNotification(lease.landlordId, 'partnerLeaseSigned', { number: lease.number, name: lease.tenantName }, `${ROUTES.partner}/contrats`)
    return mockResponse(lease, 600)
  }
  const { data } = await api.post<Lease>(`/me/leases/${id}/sign`, { code: code.trim() })
  return data
}

/* ---------- Paiement d'un loyer via FlexPay (simulé en démo) ---------- */

export type PaymentDetails = { method: PaymentMethod; phone?: string; cardLast4?: string }

export async function payRent(userId: string, rentId: string, details: PaymentDetails): Promise<RentInstallment> {
  if (USE_MOCKS) {
    const rent = rents.find((r) => r.id === rentId)
    const lease = rent && leases.find((l) => l.id === rent.leaseId && l.tenantId === userId)
    if (!rent || !lease) return mockError('notFound')
    if (rent.status === 'paid') return mockError('alreadyPaid')
    const now = new Date().toISOString()
    rent.status = 'paid'
    rent.paidAt = now
    rent.receiptUrl = '#'
    const total = rent.amount + rent.serviceFee
    payments.push({
      id: mockId('pay'), reference: `FPX-${Math.floor(90000 + Math.random() * 9999)}`, kind: 'rent', payerId: userId, payerName: lease.tenantName,
      amount: total, serviceFee: rent.serviceFee, method: details.method, status: 'paid', objectLabel: `${lease.number} · ${rent.period}`, createdAt: now,
    })
    payouts.push({
      id: mockId('po'), reference: `REV-${Math.floor(7200 + Math.random() * 700)}`, kind: 'rentPayout', beneficiaryId: lease.landlordId, beneficiaryName: lease.landlordName,
      gross: rent.amount, penalties: 0, net: rent.amount, status: 'scheduled', objectLabel: `${lease.number} · ${rent.period}`, scheduledAt: now, requiresApproval: false,
    })
    pushNotification(userId, 'rentPaid', { period: rent.period, amount: formatAmount(total) }, CLIENT_PATHS.lease(lease.id))
    pushNotification(lease.landlordId, 'partnerRentPaid', { number: lease.number, period: rent.period }, `${ROUTES.partner}/contrats`)
    return mockResponse(rent, 1200)
  }
  await payAndWait('rent', rentId, details)
  const list = await fetchAll<RentInstallment>('/me/rent-installments')
  const rent = list.find((r) => r.id === rentId)
  if (!rent) throw Object.assign(new Error('notFound'), { code: 'notFound' })
  return { ...rent, receiptUrl: apiFileUrl(rent.receiptUrl) }
}
