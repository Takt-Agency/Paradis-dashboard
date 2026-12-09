import type { ApplicationStatus, Listing, RentalApplication, RentInstallment, RentStatus } from '@/domain/types'
import { api, fetchAll, fetchPage, type ListParams, type Paginated } from '@/lib/api'
import { formatAmount } from '@/lib/format'
import { applications, findUser, leases, listings, rents } from '@/mocks/db'
import { inFilter, mockError, mockFieldsError, mockId, mockPage, mockResponse, USE_MOCKS } from '@/mocks/mock'
import { dayKey } from '../lib/dates'
import { DEMO_SIGNATURE_CODE, leaseAmendments, leaseInspections, leaseInventory, leaseTermination, listingDetails, setLeaseTermination, setListingDetails } from '../mocks'
import type { AmendmentInput, InspectionKind, InspectionUpdate, LeaseAmendment, LeaseInspection, LeaseWithSchedule, ListingFull, ListingInput, TerminationInput } from '../types'
import { pushDemoNotification } from './notify'

// Location longue durée côté bailleur : biens, candidatures, contrats et loyers (CDC §12, §15.4)

const full = (l: Listing): ListingFull => ({ ...l, ...listingDetails(l) })

export async function fetchMyListings(partnerId: string): Promise<ListingFull[]> {
  if (USE_MOCKS) return mockResponse(listings.filter((l) => l.ownerId === partnerId).map(full))
  const list = await fetchAll<Listing>('/partner/listings')
  return list.map((l) => ({ description: '', visitSlots: [], ...l }))
}

export async function fetchListing(partnerId: string, id: string): Promise<ListingFull | null> {
  if (USE_MOCKS) {
    const l = listings.find((x) => x.id === id && x.ownerId === partnerId)
    return mockResponse(l ? full(l) : null)
  }
  const { data } = await api.get<ListingFull>(`/partner/listings/${id}`)
  return data
}

export async function saveListing(partnerId: string, id: string | undefined, input: ListingInput): Promise<ListingFull> {
  if (USE_MOCKS) {
    let l = id ? listings.find((x) => x.id === id && x.ownerId === partnerId) : undefined
    if (id && !l) return mockError('notFound')
    if (!l) {
      l = { ...input, id: mockId('ls'), status: 'draft', ownerId: partnerId, ownerName: findUser(partnerId)?.partner?.companyName ?? '', managedByAgency: false }
      listings.unshift(l)
    }
    const { description, visitSlots, ...fields } = input
    Object.assign(l, fields)
    setListingDetails(l.id, { description, visitSlots: [...visitSlots].toSorted() })
    return mockResponse(full(l))
  }
  const { data } = id ? await api.patch<ListingFull>(`/partner/listings/${id}`, input) : await api.post<ListingFull>('/partner/listings', input)
  return data
}

export async function submitListing(partnerId: string, id: string) {
  if (USE_MOCKS) {
    const l = listings.find((x) => x.id === id && x.ownerId === partnerId)
    if (!l) return mockError('notFound')
    l.status = 'pending'
    return mockResponse(null)
  }
  await api.post(`/partner/listings/${id}/submit`)
}

/* ---------- Candidatures ---------- */

export async function fetchMyApplications(partnerId: string): Promise<RentalApplication[]> {
  if (USE_MOCKS) return mockResponse(applications.filter((a) => a.ownerId === partnerId).toSorted((a, b) => b.createdAt.localeCompare(a.createdAt)))
  return fetchAll<RentalApplication>('/partner/applications')
}

/** Une page des candidatures reçues : filtres statut (?status=a,b) et bien (?listingId), recherche (bien, candidat), tri fixe du plus récent */
export async function fetchMyApplicationsPage(partnerId: string, params: ListParams): Promise<Paginated<RentalApplication>> {
  if (USE_MOCKS) {
    const list = applications.filter((a) => a.ownerId === partnerId && inFilter(params.status, a.status) && (!params.listingId || a.listingId === params.listingId))
    return mockPage(list, params, { search: (a) => [a.listingTitle, a.applicantName], sorters: { createdAt: (a) => a.createdAt }, defaultSort: '-createdAt' })
  }
  return fetchPage<RentalApplication>('/partner/applications', params)
}

export type MyApplicationsSummary = { total: number; byStatus: Partial<Record<ApplicationStatus, number>> }

/** Répartition des candidatures par statut (cartes KPI), indépendante des filtres */
export async function fetchMyApplicationsSummary(partnerId: string): Promise<MyApplicationsSummary> {
  if (USE_MOCKS) {
    const list = applications.filter((a) => a.ownerId === partnerId)
    const byStatus: Partial<Record<ApplicationStatus, number>> = {}
    for (const a of list) byStatus[a.status] = (byStatus[a.status] ?? 0) + 1
    return mockResponse({ total: list.length, byStatus })
  }
  const { data } = await api.get<MyApplicationsSummary>('/partner/applications/summary')
  return data
}

export type ApplicationDecision = 'accept' | 'reject' | 'confirmVisit'

/** Détail saisi par le bailleur : motif du refus (transmis au candidat) ou date de la visite confirmée */
export type ApplicationDecisionInput = { reason?: string; visitAt?: string }

/** Créneau par défaut d'une visite : celui demandé par le candidat s'il est à venir, sinon demain 10 h */
export function defaultVisitAt(app?: Pick<RentalApplication, 'visitAt'>) {
  if (app?.visitAt && new Date(app.visitAt) > new Date()) return app.visitAt
  const fallback = new Date()
  fallback.setDate(fallback.getDate() + 1)
  fallback.setHours(10, 0, 0, 0)
  return fallback.toISOString()
}

export async function decideApplication(partnerId: string, id: string, decision: ApplicationDecision, input: ApplicationDecisionInput = {}) {
  if (USE_MOCKS) {
    const a = applications.find((x) => x.id === id && x.ownerId === partnerId)
    if (!a) return mockError('notFound')
    if (findUser(partnerId)?.status === 'blocked') return mockError('readOnly')
    if (decision === 'accept') {
      a.status = 'accepted'
      const l = listings.find((x) => x.id === a.listingId)
      if (l?.status === 'published') l.status = 'reserved'
    } else if (decision === 'reject') {
      a.status = 'rejected'
    } else {
      a.status = 'visitConfirmed'
      a.visitAt = input.visitAt ?? defaultVisitAt(a)
    }
    pushDemoNotification(a.applicantId, `application_${decision}`, { title: a.listingTitle })
    return mockResponse(null)
  }
  if (decision === 'accept') {
    await api.post(`/partner/applications/${id}/accept`, {})
  } else if (decision === 'reject') {
    await api.post(`/partner/applications/${id}/reject`, { reason: input.reason?.trim() || 'Candidature non retenue par le bailleur' })
  } else {
    const visitAt = input.visitAt ?? defaultVisitAt((await fetchAll<RentalApplication>('/partner/applications')).find((a) => a.id === id))
    await api.post(`/partner/applications/${id}/confirm-visit`, { visitAt })
  }
}

/* ---------- Contrats et loyers ---------- */

/** Une échéance « à payer » dont la date est passée est un impayé */
export const effectiveRentStatus = (r: Pick<RentInstallment, 'status' | 'dueDate'>, now = new Date()): RentStatus =>
  r.status === 'due' && new Date(r.dueDate) < now ? 'late' : r.status

export async function fetchMyLeases(partnerId: string): Promise<LeaseWithSchedule[]> {
  if (USE_MOCKS) {
    const list = leases
      .filter((l) => l.landlordId === partnerId)
      .map((l) => ({
        ...l,
        rents: rents
          .filter((r) => r.leaseId === l.id)
          .toSorted((a, b) => a.dueDate.localeCompare(b.dueDate))
          .map((r) => ({ ...r, effectiveStatus: effectiveRentStatus(r) })),
        inventory: leaseInventory(l.id),
        amendments: leaseAmendments(l.id),
        inspections: leaseInspections(l.id),
        termination: leaseTermination(l.id),
      }))
    return mockResponse(list)
  }
  const list = await fetchAll<LeaseWithSchedule>('/partner/leases')
  return list.map((l) => ({ ...l, amendments: l.amendments ?? [] }))
}

/* ---------- Document, avenants, résiliation, états des lieux (contrat d'API 2026-12-09) ---------- */

/** URL (signée, temporaire) du contrat PDF ; `notFound` tant qu'il n'a pas été généré (envoi en signature) */
export async function fetchLeaseDocumentUrl(partnerId: string, leaseId: string): Promise<string> {
  if (USE_MOCKS) {
    const l = leases.find((x) => x.id === leaseId && x.landlordId === partnerId)
    if (!l?.documentUrl) return mockError('notFound')
    return mockResponse(l.documentUrl)
  }
  const { data } = await api.get<{ url: string }>(`/partner/leases/${leaseId}/document`)
  return data.url
}

const ownLease = (partnerId: string, leaseId: string) => leases.find((x) => x.id === leaseId && x.landlordId === partnerId)

export async function createAmendment(partnerId: string, leaseId: string, input: AmendmentInput): Promise<LeaseAmendment> {
  if (USE_MOCKS) {
    const l = ownLease(partnerId, leaseId)
    if (!l) return mockError('notFound')
    if (findUser(partnerId)?.status === 'blocked') return mockError('readOnly')
    if (l.status !== 'active' || leaseTermination(leaseId)) return mockError('invalidState')
    if (input.effectiveDate < dayKey(l.startDate)) return mockFieldsError('validation', { effectiveDate: 'beforeStart' })
    if (input.kind !== 'other' && Object.values(input.changes).every((v) => v === undefined)) return mockFieldsError('validation', { changes: 'required' })
    const list = leaseAmendments(leaseId)
    const a: LeaseAmendment = {
      id: mockId('am'), leaseId, number: `AV-${l.number.replace(/^BAIL-/, '')}-${list.length + 1}`, kind: input.kind, description: input.description.trim(),
      effectiveDate: input.effectiveDate, changes: input.changes, signatureStatus: 'toSign', createdAt: new Date().toISOString(),
      signatures: [{ role: 'landlord', signed: false }, { role: 'tenant', signed: false }],
    }
    list.push(a)
    pushDemoNotification(l.tenantId, 'leaseAmendmentToSign', { number: a.number }, '/espace-client/locations')
    return mockResponse(a)
  }
  const { data } = await api.post<LeaseAmendment>(`/partner/leases/${leaseId}/amendments`, input)
  return data
}

/** Code à usage unique pour signer l'avenant (SMS / e-mail) */
export async function requestAmendmentCode(partnerId: string, leaseId: string, amendmentId: string): Promise<{ sentTo: string }> {
  if (USE_MOCKS) {
    const a = ownLease(partnerId, leaseId) && leaseAmendments(leaseId).find((x) => x.id === amendmentId)
    if (!a) return mockError('notFound')
    return mockResponse({ sentTo: '•••• 0002' })
  }
  const { data } = await api.post<{ sentTo: string }>(`/partner/leases/${leaseId}/amendments/${amendmentId}/signature-code`)
  return data
}

/** Signature du bailleur ; l'avenant signé par toutes les parties est appliqué au bail et aux prochaines échéances */
export async function signAmendment(partnerId: string, leaseId: string, amendmentId: string, code: string) {
  if (USE_MOCKS) {
    const l = ownLease(partnerId, leaseId)
    const a = l && leaseAmendments(leaseId).find((x) => x.id === amendmentId)
    if (!l || !a) return mockError('notFound')
    if (code.trim() !== DEMO_SIGNATURE_CODE) return mockError('invalidCode')
    const mine = a.signatures.find((s) => s.role === 'landlord')
    if (mine) Object.assign(mine, { signed: true, signedAt: new Date().toISOString() })
    const complete = a.signatures.every((s) => s.signed)
    a.signatureStatus = complete ? 'signed' : 'partiallySigned'
    if (complete) {
      a.appliedAt = new Date().toISOString()
      a.documentUrl = '#'
      if (a.changes.rent !== undefined) l.rent = a.changes.rent
      if (a.changes.charges !== undefined) l.charges = a.changes.charges
      if (a.changes.endDate) l.endDate = new Date(a.changes.endDate).toISOString()
    }
    return mockResponse(null)
  }
  await api.post(`/partner/leases/${leaseId}/amendments/${amendmentId}/sign`, { code: code.trim() })
}

/** Préavis de résiliation : les échéances postérieures à la date d'effet sont supprimées */
export async function terminateLease(partnerId: string, leaseId: string, input: TerminationInput) {
  if (USE_MOCKS) {
    const l = ownLease(partnerId, leaseId)
    if (!l) return mockError('notFound')
    if (findUser(partnerId)?.status === 'blocked') return mockError('readOnly')
    if (l.status !== 'active' || leaseTermination(leaseId)) return mockError('invalidState')
    if (input.effectiveDate < dayKey(l.startDate)) return mockFieldsError('validation', { effectiveDate: 'beforeStart' })
    if (input.effectiveDate > dayKey(l.endDate)) return mockFieldsError('validation', { effectiveDate: 'afterEnd' })
    setLeaseTermination(leaseId, { noticeAt: new Date().toISOString(), effectiveDate: input.effectiveDate, reason: input.reason.trim() })
    for (let i = rents.length - 1; i >= 0; i--) {
      const r = rents[i]
      if (r.leaseId === leaseId && r.status === 'upcoming' && dayKey(r.dueDate) > input.effectiveDate) rents.splice(i, 1)
    }
    pushDemoNotification(l.tenantId, 'leaseTerminated', { number: l.number, date: input.effectiveDate }, '/espace-client/locations')
    return mockResponse(null)
  }
  await api.post(`/partner/leases/${leaseId}/terminate`, { effectiveDate: input.effectiveDate, reason: input.reason.trim() })
}

export async function fetchInspections(partnerId: string, leaseId: string): Promise<LeaseInspection[]> {
  if (USE_MOCKS) {
    if (!ownLease(partnerId, leaseId)) return mockError('notFound')
    return mockResponse(leaseInspections(leaseId))
  }
  const { data } = await api.get<LeaseInspection[]>(`/partner/leases/${leaseId}/inspections`)
  return data
}

/** Planification et grille d'un état des lieux non clôturé */
export async function updateInspection(partnerId: string, leaseId: string, kind: InspectionKind, input: InspectionUpdate): Promise<LeaseInspection> {
  if (USE_MOCKS) {
    if (!ownLease(partnerId, leaseId)) return mockError('notFound')
    const i = leaseInspections(leaseId).find((x) => x.kind === kind)!
    if (i.status === 'done' || i.status === 'disputed') return mockError('invalidState')
    const status = input.status ?? (input.scheduledAt && i.status === 'toSchedule' ? 'scheduled' : i.status)
    Object.assign(i, {
      status,
      ...(input.scheduledAt !== undefined ? { scheduledAt: input.scheduledAt } : {}),
      ...(input.items !== undefined ? { items: input.items } : {}),
      ...(input.notes !== undefined ? { notes: input.notes } : {}),
      updatedAt: new Date().toISOString(),
    })
    return mockResponse(i)
  }
  const { data } = await api.put<LeaseInspection>(`/partner/leases/${leaseId}/inspections/${kind}`, input)
  return data
}

/** Clôture : le rapport est généré et transmis au locataire pour accord */
export async function completeInspection(partnerId: string, leaseId: string, kind: InspectionKind, input: Pick<InspectionUpdate, 'items' | 'notes'>): Promise<LeaseInspection> {
  if (USE_MOCKS) {
    const l = ownLease(partnerId, leaseId)
    if (!l) return mockError('notFound')
    const i = leaseInspections(leaseId).find((x) => x.kind === kind)!
    if (i.status === 'done' || i.status === 'disputed') return mockError('invalidState')
    Object.assign(i, {
      status: 'done',
      doneAt: new Date().toISOString(),
      ...(input.items !== undefined ? { items: input.items } : {}),
      ...(input.notes !== undefined ? { notes: input.notes } : {}),
      documentUrl: '#',
      updatedAt: new Date().toISOString(),
    })
    pushDemoNotification(l.tenantId, 'inspectionToAcknowledge', { number: l.number }, '/espace-client/locations')
    return mockResponse(i)
  }
  const { data } = await api.post<LeaseInspection>(`/partner/leases/${leaseId}/inspections/${kind}/complete`, input)
  return data
}

/** Relance d'un loyer impayé (notification au locataire) */
export async function remindRent(partnerId: string, rentId: string) {
  if (USE_MOCKS) {
    const r = rents.find((x) => x.id === rentId)
    const lease = r && leases.find((l) => l.id === r.leaseId && l.landlordId === partnerId)
    if (!r || !lease) return mockError('notFound')
    pushDemoNotification(lease.tenantId, 'rentReminder', { period: r.period, amount: formatAmount(r.amount) }, '/espace-client/locations')
    return mockResponse({ id: mockId('rem') })
  }
  await api.post(`/partner/rent-installments/${rentId}/remind`)
}
