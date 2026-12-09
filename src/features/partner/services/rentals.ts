import type { Listing, RentalApplication, RentInstallment, RentStatus } from '@/domain/types'
import { api, fetchAll } from '@/lib/api'
import { formatAmount } from '@/lib/format'
import { applications, findUser, leases, listings, rents } from '@/mocks/db'
import { mockError, mockId, mockResponse, USE_MOCKS } from '@/mocks/mock'
import { leaseInventory, listingDetails, setListingDetails } from '../mocks'
import type { LeaseWithSchedule, ListingFull, ListingInput } from '../types'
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

export type ApplicationDecision = 'accept' | 'reject' | 'confirmVisit'

export async function decideApplication(partnerId: string, id: string, decision: ApplicationDecision) {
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
    }
    pushDemoNotification(a.applicantId, `application_${decision}`, { title: a.listingTitle })
    return mockResponse(null)
  }
  if (decision === 'accept') {
    await api.post(`/partner/applications/${id}/accept`, {})
  } else if (decision === 'reject') {
    await api.post(`/partner/applications/${id}/reject`, { reason: 'Candidature non retenue par le bailleur' })
  } else {
    // Confirme le créneau demandé par le candidat (à défaut : demain 10 h)
    const app = (await fetchAll<RentalApplication>('/partner/applications')).find((a) => a.id === id)
    const fallback = new Date()
    fallback.setDate(fallback.getDate() + 1)
    fallback.setHours(10, 0, 0, 0)
    const visitAt = app?.visitAt && new Date(app.visitAt) > new Date() ? app.visitAt : fallback.toISOString()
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
      }))
    return mockResponse(list)
  }
  return fetchAll<LeaseWithSchedule>('/partner/leases')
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
