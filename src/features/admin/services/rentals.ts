import type { Lease, Listing, RentalApplication, RentInstallment, RentStatus } from '@/domain/types'
import i18n from '@/i18n'
import { api, fetchAll } from '@/lib/api'
import { applications, findUser, leases, listings, notifications, rents } from '@/mocks/db'
import { mockError, mockId, mockResponse, USE_MOCKS } from '@/mocks/mock'
import { depositStatuses, type DepositStatus } from '../demo/catalog'
import type { Actor } from '../types'
import { logAudit } from './audit'

// Location longue durée et agence Paradis : annonces, candidatures, contrats, loyers, cautions (CDC §12, §16)

export async function fetchListings(): Promise<Listing[]> {
  if (USE_MOCKS) return mockResponse(listings)
  return fetchAll<Listing>('/admin/listings')
}

export async function fetchApplications(): Promise<RentalApplication[]> {
  if (USE_MOCKS) return mockResponse([...applications].sort((a, b) => b.createdAt.localeCompare(a.createdAt)))
  return fetchAll<RentalApplication>('/admin/applications')
}

export async function fetchLeases(): Promise<Lease[]> {
  if (USE_MOCKS) return mockResponse(leases)
  return fetchAll<Lease>('/admin/leases')
}

export type RentRow = RentInstallment & { effectiveStatus: RentStatus; leaseNumber: string; tenantName: string; landlordName: string; listingTitle: string }

/** Un loyer « à payer » dont l'échéance est dépassée est un impayé */
export const effectiveRentStatus = (r: RentInstallment, now = Date.now()): RentStatus =>
  r.status === 'due' && new Date(r.dueDate).getTime() < now ? 'late' : r.status

export async function fetchRentSchedules(): Promise<RentRow[]> {
  if (USE_MOCKS) {
    const rows = rents.map((r) => {
      const lease = leases.find((l) => l.id === r.leaseId)
      return {
        ...r,
        effectiveStatus: effectiveRentStatus(r),
        leaseNumber: lease?.number ?? r.leaseId,
        tenantName: lease?.tenantName ?? '',
        landlordName: lease?.landlordName ?? '',
        listingTitle: lease?.listingTitle ?? '',
      }
    })
    return mockResponse(rows.sort((a, b) => b.dueDate.localeCompare(a.dueDate)))
  }
  // Les échéances de l'API portent le numéro de bail et le locataire ; bailleur et bien viennent des baux
  const [rows, allLeases] = await Promise.all([
    fetchAll<RentInstallment & { effectiveStatus: RentStatus; leaseNumber: string; tenantName: string }>('/admin/rent-installments'),
    fetchAll<Lease>('/admin/leases'),
  ])
  return rows.map((r) => {
    const lease = allLeases.find((l) => l.id === r.leaseId)
    return { ...r, landlordName: lease?.landlordName ?? '', listingTitle: lease?.listingTitle ?? '' }
  })
}

export type DepositRow = {
  leaseId: string
  leaseNumber: string
  listingTitle: string
  tenantName: string
  /** Caution détenue par l'agence (bien sous mandat) ou par le bailleur */
  heldByAgency: boolean
  landlordName: string
  amount: number
  since: string
  status: DepositStatus
}

export async function fetchDeposits(): Promise<DepositRow[]> {
  if (USE_MOCKS) {
    const rows = leases
      .filter((l) => l.deposit > 0)
      .map((l) => ({
        leaseId: l.id,
        leaseNumber: l.number,
        listingTitle: l.listingTitle,
        tenantName: l.tenantName,
        heldByAgency: Boolean(listings.find((x) => x.id === l.listingId)?.managedByAgency),
        landlordName: l.landlordName,
        amount: l.deposit,
        since: l.startDate,
        status: depositStatuses[l.id] ?? (l.status === 'ended' || l.status === 'terminated' ? 'returned' : 'held'),
      }))
    return mockResponse(rows)
  }
  type ApiDeposit = { leaseId: string; leaseNumber: string; tenantName: string; amount: number; status: string; heldAt?: string }
  const [rows, allLeases, allListings] = await Promise.all([fetchAll<ApiDeposit>('/admin/deposits'), fetchAll<Lease>('/admin/leases'), fetchListings()])
  const statusOf = (s: string): DepositStatus => (s === 'returned' ? 'returned' : s === 'retained' || s === 'partiallyRetained' ? 'partiallyReturned' : 'held')
  return rows.map((d) => {
    const lease = allLeases.find((l) => l.id === d.leaseId)
    return {
      leaseId: d.leaseId,
      leaseNumber: d.leaseNumber,
      listingTitle: lease?.listingTitle ?? '',
      tenantName: d.tenantName,
      heldByAgency: Boolean(allListings.find((x) => x.id === lease?.listingId)?.managedByAgency),
      landlordName: lease?.landlordName ?? '',
      amount: d.amount,
      since: d.heldAt ?? lease?.startDate ?? '',
      status: statusOf(d.status),
    }
  })
}

/** Validation d'une annonce en attente (agence Paradis ou partenaire bailleur) */
export async function reviewListing(vars: { id: string; decision: 'validate' | 'reject'; reason?: string }, actor: Actor) {
  const { id, decision, reason } = vars
  if (USE_MOCKS) {
    const ls = listings.find((l) => l.id === id)
    if (!ls) return mockError('notFound')
    ls.status = decision === 'validate' ? 'published' : 'draft'
    logAudit(actor, decision === 'validate' ? 'listingValidate' : 'listingReject', { type: 'listing', id, label: ls.title }, reason)
    // Le bailleur partenaire est prévenu (pas de notification pour les biens de l'agence)
    if (!ls.managedByAgency) {
      const lng = findUser(ls.ownerId)?.language ?? 'fr'
      const key = decision === 'validate' ? 'validated' : 'rejected'
      notifications.push({
        id: mockId('n'),
        userId: ls.ownerId,
        title: i18n.t(`admin:rentals.notify.${key}Title`, { lng, name: ls.title }),
        body: i18n.t(`admin:rentals.notify.${key}Body`, { lng, name: ls.title, reason: reason ?? '' }),
        at: new Date().toISOString(),
        read: false,
        to: '/espace-partenaire/biens',
      })
    }
    return mockResponse(ls)
  }
  await api.post(`/admin/listings/${id}/${decision === 'validate' ? 'approve' : 'reject'}`, decision === 'reject' ? { reason } : undefined)
}
