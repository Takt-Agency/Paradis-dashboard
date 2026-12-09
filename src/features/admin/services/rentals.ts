import type { ApplicationStatus, Lease, LeaseStatus, LeaseTemplate, LeaseTemplateVariable, Listing, ListingStatus, RentalApplication, RentInstallment, RentStatus } from '@/domain/types'
import i18n from '@/i18n'
import { api, fetchAll, fetchPage, type ListParams, type Paginated } from '@/lib/api'
import { applications, findUser, leases, listings, notifications, rents } from '@/mocks/db'
import { csvValues, inFilter, mockError, mockId, mockPage, mockResponse, USE_MOCKS } from '@/mocks/mock'
import { LEASE_TEMPLATE_VARIABLES, leaseTemplates } from '@/mocks/platform'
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

/* ---------- Listes paginées côté serveur ---------- */

/** Liste de référence (baux, annonces) mise en cache quelques secondes : les lignes paginées la complètent sans la recharger à chaque page */
function cached<T>(load: () => Promise<T>, ttl = 30_000) {
  let value: { at: number; promise: Promise<T> } | undefined
  return () => {
    if (!value || Date.now() - value.at > ttl) {
      const promise = load()
      value = { at: Date.now(), promise }
      promise.catch(() => (value = undefined))
    }
    return value.promise
  }
}
const allLeases = cached(() => fetchAll<Lease>('/admin/leases'))
const allListings = cached(() => fetchAll<Listing>('/admin/listings'))

const agencyMatches = (value: unknown, managedByAgency: boolean) => value === undefined || value === '' || String(managedByAgency) === String(value)

/** Une page des annonces : tri (rent, updatedAt), recherche et filtres (statut(s), agence, ville) côté serveur */
export async function fetchListingsPage(params: ListParams): Promise<Paginated<Listing>> {
  if (USE_MOCKS)
    return mockPage(
      listings.filter((l) => inFilter(params.status, l.status) && agencyMatches(params.agency, l.managedByAgency) && (!params.city || l.city.toLowerCase() === String(params.city).toLowerCase())),
      params,
      { search: (l) => [l.title, l.ownerName, l.city, l.district], sorters: { rent: (l) => l.rent, updatedAt: (l) => l.availableFrom } },
    )
  return fetchPage<Listing>('/admin/listings', params)
}

/** Une page des candidatures (tri fixe : création décroissante) : statut(s), annonce, agence */
export async function fetchApplicationsPage(params: ListParams): Promise<Paginated<RentalApplication>> {
  if (USE_MOCKS)
    return mockPage(
      applications.filter(
        (a) =>
          inFilter(params.status, a.status) &&
          (!params.listingId || a.listingId === params.listingId) &&
          agencyMatches(params.agency, Boolean(listings.find((l) => l.id === a.listingId)?.managedByAgency)),
      ),
      params,
      { search: (a) => [a.listingTitle, a.applicantName], sorters: { createdAt: (a) => a.createdAt }, defaultSort: '-createdAt' },
    )
  return fetchPage<RentalApplication>('/admin/applications', params)
}

/** Une page des contrats (tri fixe : création décroissante) : statut(s) du bail */
export async function fetchLeasesPage(params: ListParams): Promise<Paginated<Lease>> {
  if (USE_MOCKS)
    return mockPage(leases.filter((l) => inFilter(params.status, l.status)), params, {
      search: (l) => [l.number, l.listingTitle, l.tenantName, l.landlordName],
      sorters: { startDate: (l) => l.startDate },
      defaultSort: '-startDate',
    })
  return fetchPage<Lease>('/admin/leases', params)
}

const mockRentRows = (): RentRow[] =>
  rents.map((r) => {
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

type ApiRentRow = RentInstallment & { effectiveStatus: RentStatus; leaseNumber: string; tenantName: string }
const withLease = (r: ApiRentRow, leaseList: Lease[]): RentRow => {
  const lease = leaseList.find((l) => l.id === r.leaseId)
  return { ...r, landlordName: lease?.landlordName ?? '', listingTitle: lease?.listingTitle ?? '' }
}

/** Une page des échéances (tri fixe : échéance décroissante) : statut(s), bail. Pas de recherche côté API. */
export async function fetchRentSchedulesPage(params: ListParams): Promise<Paginated<RentRow>> {
  if (USE_MOCKS)
    return mockPage(
      mockRentRows().filter((r) => inFilter(params.status, r.effectiveStatus) && (!params.leaseId || r.leaseId === params.leaseId)),
      params,
      { search: (r) => [r.leaseNumber, r.tenantName, r.listingTitle, r.period], sorters: { dueDate: (r) => r.dueDate }, defaultSort: '-dueDate' },
    )
  const [page, leaseList] = await Promise.all([fetchPage<ApiRentRow>('/admin/rent-installments', params), allLeases()])
  return { ...page, items: page.items.map((r) => withLease(r, leaseList)) }
}

/** Toutes les échéances correspondant aux filtres (export CSV) */
export async function fetchRentSchedulesFiltered(params: ListParams): Promise<RentRow[]> {
  if (USE_MOCKS) return (await fetchRentSchedulesPage({ ...params, page: 1, pageSize: 10_000 })).items
  const [rows, leaseList] = await Promise.all([fetchAll<ApiRentRow>('/admin/rent-installments', { ...params, page: undefined, pageSize: undefined }), allLeases()])
  return rows.map((r) => withLease(r, leaseList))
}

/** Statuts de caution des écrans → statuts de l'API (retenue totale ou partielle = « restituée en partie ») */
const DEPOSIT_API_STATUS: Record<DepositStatus, string> = { held: 'held', returned: 'returned', partiallyReturned: 'retained,partiallyRetained' }

/** Une page des cautions (tri fixe : encaissement décroissant) : statut(s). Pas de recherche côté API. */
export async function fetchDepositsPage(params: ListParams): Promise<Paginated<DepositRow>> {
  if (USE_MOCKS) {
    const rows = await fetchDeposits()
    return mockPage(rows.filter((d) => inFilter(params.status, d.status)), params, { search: (d) => [d.leaseNumber, d.tenantName, d.listingTitle], sorters: { since: (d) => d.since }, defaultSort: '-since' }, 0)
  }
  type ApiDeposit = { leaseId: string; leaseNumber: string; tenantName: string; amount: number; status: string; heldAt?: string }
  const status = csvValues(params.status)?.map((s) => DEPOSIT_API_STATUS[s as DepositStatus] ?? s).join(',')
  const [page, leaseList, listingList] = await Promise.all([fetchPage<ApiDeposit>('/admin/deposits', { ...params, status }), allLeases(), allListings()])
  const statusOf = (s: string): DepositStatus => (s === 'returned' ? 'returned' : s === 'retained' || s === 'partiallyRetained' ? 'partiallyReturned' : 'held')
  return {
    ...page,
    items: page.items.map((d) => {
      const lease = leaseList.find((l) => l.id === d.leaseId)
      return {
        leaseId: d.leaseId,
        leaseNumber: d.leaseNumber,
        listingTitle: lease?.listingTitle ?? '',
        tenantName: d.tenantName,
        heldByAgency: Boolean(listingList.find((x) => x.id === lease?.listingId)?.managedByAgency),
        landlordName: lease?.landlordName ?? '',
        amount: d.amount,
        since: d.heldAt ?? lease?.startDate ?? '',
        status: statusOf(d.status),
      }
    }),
  }
}

type Counts<S extends string> = { total: number; byStatus: Partial<Record<S, number>> }
export type RentalsSummary = {
  listings: Counts<ListingStatus>
  applications: Counts<ApplicationStatus>
  leases: Counts<LeaseStatus>
  rents: Counts<RentStatus> & { amountByStatus: Partial<Record<RentStatus, number>> }
  depositsHeld: { count: number; amount: number }
}

const countBy = <T, S extends string>(rows: T[], key: (row: T) => S): Counts<S> => {
  const byStatus: Partial<Record<S, number>> = {}
  for (const r of rows) byStatus[key(r)] = (byStatus[key(r)] ?? 0) + 1
  return { total: rows.length, byStatus }
}

/** Compteurs des onglets et cartes KPI, indépendants des filtres */
export async function fetchRentalsSummary(): Promise<RentalsSummary> {
  if (USE_MOCKS) {
    const rentRows = mockRentRows()
    const amountByStatus: Partial<Record<RentStatus, number>> = {}
    for (const r of rentRows) amountByStatus[r.effectiveStatus] = (amountByStatus[r.effectiveStatus] ?? 0) + r.amount
    const held = (await fetchDeposits()).filter((d) => d.status === 'held')
    return mockResponse({
      listings: countBy(listings, (l) => l.status),
      applications: countBy(applications, (a) => a.status),
      leases: countBy(leases, (l) => l.status),
      rents: { ...countBy(rentRows, (r) => r.effectiveStatus), amountByStatus },
      depositsHeld: { count: held.length, amount: held.reduce((s, d) => s + d.amount, 0) },
    })
  }
  const { data } = await api.get<RentalsSummary>('/admin/rentals/summary')
  return data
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

/* ---------- Modèles de contrats ---------- */

/** Une page des modèles (recherche sur le nom, filtre actif) : le modèle par défaut d'abord */
export async function fetchLeaseTemplatesPage(params: ListParams): Promise<Paginated<LeaseTemplate>> {
  if (USE_MOCKS) {
    const rows = leaseTemplates.filter((t) => params.active === undefined || params.active === '' || String(t.active) === String(params.active))
    const sorted = [...rows].sort((a, b) => Number(b.isDefault) - Number(a.isDefault) || a.name.localeCompare(b.name))
    return mockPage(sorted, params, { search: (t) => [t.name, t.description] })
  }
  return fetchPage<LeaseTemplate>('/admin/lease-templates', params)
}

export async function fetchLeaseTemplateVariables(): Promise<LeaseTemplateVariable[]> {
  if (USE_MOCKS) return mockResponse(LEASE_TEMPLATE_VARIABLES, 150)
  const { data } = await api.get<LeaseTemplateVariable[]>('/admin/lease-templates/variables')
  return data
}

export type LeaseTemplateInput = { id?: string; name: string; description?: string; body: LeaseTemplate['body']; isDefault?: boolean; active?: boolean }

export async function saveLeaseTemplate(input: LeaseTemplateInput, _actor: Actor): Promise<LeaseTemplate> {
  const { id, ...body } = input
  if (USE_MOCKS) {
    const now = new Date().toISOString()
    let tpl = id ? leaseTemplates.find((t) => t.id === id) : undefined
    if (id && !tpl) return mockError('notFound')
    // Le modèle par défaut ne peut être ni désactivé ni rétrogradé : en choisir un autre d'abord
    if (tpl?.isDefault && (body.isDefault === false || body.active === false)) return mockError('invalidState')
    const becomesDefault = body.isDefault || (!tpl && !leaseTemplates.some((t) => t.isDefault))
    if (becomesDefault) leaseTemplates.forEach((t) => (t.isDefault = false))
    if (tpl) Object.assign(tpl, body, { isDefault: becomesDefault || tpl.isDefault, updatedAt: now })
    else {
      tpl = { id: mockId('lt'), name: body.name, description: body.description, body: body.body, isDefault: Boolean(becomesDefault), active: body.active ?? true, usedBy: 0, updatedAt: now }
      leaseTemplates.push(tpl)
    }
    return mockResponse(tpl)
  }
  const { data } = id ? await api.patch<LeaseTemplate>(`/admin/lease-templates/${id}`, body) : await api.post<LeaseTemplate>('/admin/lease-templates', body)
  return data
}

export async function deleteLeaseTemplate(id: string, _actor: Actor) {
  if (USE_MOCKS) {
    const i = leaseTemplates.findIndex((t) => t.id === id)
    if (i < 0) return mockError('notFound')
    if (leaseTemplates[i].usedBy > 0 || leaseTemplates[i].isDefault) return mockError('invalidState')
    leaseTemplates.splice(i, 1)
    return mockResponse(null)
  }
  await api.delete(`/admin/lease-templates/${id}`)
}
