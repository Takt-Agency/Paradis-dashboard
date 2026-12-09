import type { InspectionKind, Lease, LeaseAmendment, LeaseInspection, PaymentMethod, RentInstallment, RentalApplication } from '@/domain/types'
import { api, fetchAll } from '@/lib/api'
import { API_URL } from '@/lib/env'
import { formatAmount } from '@/lib/format'
import { ROUTES } from '@/lib/routes'
import { applications, leaseAmendments, leaseInspections, leases, payments, payouts, rents } from '@/mocks/db'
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

export type LeaseDetail = { lease: Lease; rents: RentInstallment[]; receipts: Receipt[]; amendments: LeaseAmendment[] }

export async function fetchLease(userId: string, id: string): Promise<LeaseDetail> {
  if (USE_MOCKS) {
    const all = mockRentals(userId)
    const lease = all.leases.find((l) => l.id === id)
    if (!lease) return mockError('notFound')
    return mockResponse({ lease, rents: all.rents.filter((r) => r.leaseId === id), receipts: all.receipts.filter((r) => r.leaseId === id), amendments: leaseAmendments.filter((a) => a.leaseId === id) })
  }
  const [{ data: lease }, rentList] = await Promise.all([api.get<Lease>(`/me/leases/${id}`), fetchAll<RentInstallment>('/me/rent-installments')])
  const all = apiRentals([], [lease], rentList.filter((r) => r.leaseId === id))
  return { lease, rents: all.rents, receipts: all.receipts, amendments: lease.amendments ?? [] }
}

export const canSign = (l: Pick<Lease, 'signatureStatus'>) => l.signatureStatus === 'toSign' || l.signatureStatus === 'partiallySigned'

/** Le locataire n'a pas encore signé cet avenant */
export const canSignAmendment = (a: LeaseAmendment) => canSign(a) && !a.signatures.some((s) => s.role === 'tenant' && s.signed)

/* ---------- Contrat PDF ---------- */

/** URL (temporaire) du contrat PDF généré par le back-end ; `notFound` tant qu'aucun document n'a été généré */
export async function fetchLeaseDocumentUrl(userId: string, id: string): Promise<string> {
  if (USE_MOCKS) {
    const lease = leases.find((l) => l.id === id && l.tenantId === userId)
    return lease?.documentUrl ? mockResponse(lease.documentUrl, 200) : mockError('notFound')
  }
  const { data } = await api.get<{ url: string }>(`/me/leases/${id}/document`)
  return data.url
}

/* ---------- Avenants : signature par code à usage unique ---------- */

export async function requestAmendmentSignatureCode(userId: string, leaseId: string, amendmentId: string): Promise<{ sentTo: string }> {
  if (USE_MOCKS) {
    const a = leaseAmendments.find((x) => x.id === amendmentId && x.leaseId === leaseId)
    const lease = leases.find((l) => l.id === leaseId && l.tenantId === userId)
    return a && lease && canSignAmendment(a) ? mockResponse({ sentTo: 'sms' }, 400) : mockError('notFound')
  }
  const { data } = await api.post<{ sentTo: string; channel: 'sms' | 'email' }>(`/me/leases/${leaseId}/amendments/${amendmentId}/signature-code`)
  return data
}

export async function signAmendment(userId: string, leaseId: string, amendmentId: string, code: string): Promise<LeaseAmendment> {
  if (USE_MOCKS) {
    const a = leaseAmendments.find((x) => x.id === amendmentId && x.leaseId === leaseId)
    const lease = leases.find((l) => l.id === leaseId && l.tenantId === userId)
    if (!a || !lease || !canSignAmendment(a)) return mockError('notFound')
    if (code !== DEMO_SIGNATURE_CODE) return mockError('invalidCode', 500)
    const now = new Date().toISOString()
    a.signatures = a.signatures.map((s) => (s.role === 'tenant' ? { ...s, signed: true, signedAt: now } : s))
    const complete = a.signatures.every((s) => s.signed)
    a.signatureStatus = complete ? 'signed' : 'partiallySigned'
    if (complete) {
      // Avenant appliqué au contrat et aux échéances à venir
      a.appliedAt = now
      if (a.changes.rent !== undefined) lease.rent = a.changes.rent
      if (a.changes.charges !== undefined) lease.charges = a.changes.charges
      if (a.changes.endDate) lease.endDate = a.changes.endDate
      rents.filter((r) => r.leaseId === leaseId && r.status === 'upcoming' && r.dueDate >= a.effectiveDate).forEach((r) => (r.amount = lease.rent + lease.charges))
    }
    pushNotification(userId, 'amendmentSigned', { number: a.number }, CLIENT_PATHS.lease(leaseId))
    return mockResponse(a, 600)
  }
  const { data } = await api.post<Lease>(`/me/leases/${leaseId}/amendments/${amendmentId}/sign`, { code: code.trim() })
  const updated = data.amendments?.find((x) => x.id === amendmentId)
  if (!updated) throw Object.assign(new Error('notFound'), { code: 'notFound' })
  return updated
}

/* ---------- États des lieux ---------- */

export async function fetchLeaseInspections(userId: string, leaseId: string): Promise<LeaseInspection[]> {
  if (USE_MOCKS) {
    const lease = leases.find((l) => l.id === leaseId && l.tenantId === userId)
    if (!lease) return mockError('notFound')
    return mockResponse(leaseInspections.filter((i) => i.leaseId === leaseId), 200)
  }
  const { data } = await api.get<LeaseInspection[]>(`/me/leases/${leaseId}/inspections`)
  return data
}

/** Un état des lieux réalisé attend l'accord (ou le désaccord motivé) du locataire */
export const canAcknowledgeInspection = (i: LeaseInspection) => i.status === 'done' && i.tenantAgreed === undefined

export async function acknowledgeInspection(userId: string, leaseId: string, kind: InspectionKind, input: { agreed: boolean; note?: string }): Promise<LeaseInspection> {
  if (USE_MOCKS) {
    const lease = leases.find((l) => l.id === leaseId && l.tenantId === userId)
    const i = leaseInspections.find((x) => x.leaseId === leaseId && x.kind === kind)
    if (!lease || !i) return mockError('notFound')
    if (!canAcknowledgeInspection(i)) return mockError('invalidState')
    i.tenantAgreed = input.agreed
    i.tenantNote = input.note || undefined
    if (!input.agreed) i.status = 'disputed'
    return mockResponse(i, 400)
  }
  const { data } = await api.post<LeaseInspection>(`/me/leases/${leaseId}/inspections/${kind}/acknowledge`, { agreed: input.agreed, note: input.note?.trim() || undefined })
  return data
}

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
