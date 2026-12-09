import { faBuilding } from '@fortawesome/free-regular-svg-icons'
import { faCheck, faFileSignature, faHourglassHalf, faMoneyBillWave, faXmark } from '@fortawesome/free-solid-svg-icons'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Lease, Listing, RentalApplication } from '@/domain/types'
import { useListParams } from '@/hooks/useListParams'
import { FilterSelect } from '@/components/forms/inputs'
import { SearchInput } from '@/components/forms/SearchInput'
import { Alert } from '@/components/ui/Alert'
import { Badge, StatusBadge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { DataTable, type Column } from '@/components/ui/DataTable'
import { EmptyState } from '@/components/ui/EmptyState'
import { PageHeader } from '@/components/ui/PageHeader'
import { StatCard, StatGrid } from '@/components/ui/StatCard'
import { Tabs } from '@/components/ui/Tabs'
import { formatAmount, formatDate, formatDateTime } from '@/lib/format'
import { AdminConfirm, ReasonDialog } from '../components/Dialogs'
import { ExportButton, ListToolbar } from '../components/ListToolbar'
import { TextCell, ThumbCell } from '../components/Thumb'
import { ADMIN_QK, useAdminMutation, useCan, useDialog } from '../hooks'
import { ADMIN_PATHS } from '../nav'
import {
  fetchApplicationsPage,
  fetchDepositsPage,
  fetchLeasesPage,
  fetchListingsPage,
  fetchRentalsSummary,
  fetchRentSchedulesFiltered,
  fetchRentSchedulesPage,
  reviewListing,
  type DepositRow,
  type RentRow,
} from '../services/rentals'
import { datedName, downloadCsv } from '../utils/csv'
import { statusOptions } from '../utils/options'

const TABS = ['listings', 'applications', 'leases', 'rents', 'deposits'] as const
type Tab = (typeof TABS)[number]
type Review = { listing: Listing; decision: 'validate' | 'reject' }

const DEPOSIT_TONE = { held: 'info', returned: 'neutral', partiallyReturned: 'warning' } as const
const tabHref = (tab: Tab, status?: string) => `${ADMIN_PATHS.rentals}?tab=${tab}${status ? `&status=${status}` : ''}`

// Locations longue durée et agence Paradis : annonces, candidatures, contrats, échéanciers, impayés, cautions.
// Chaque onglet est une liste paginée par l'API ; onglet, recherche, statut et filtre agence sont conservés dans l'URL.
export function RentalsPage() {
  const { t } = useTranslation('admin')
  const can = useCan()
  const list = useListParams({ filters: { tab: 'listings', status: '', agency: '' } })
  const { filters, q, setFilter, setQ, activeCount } = list
  const tab: Tab = (TABS as readonly string[]).includes(filters.tab) ? (filters.tab as Tab) : 'listings'
  // Paramètres envoyés à l'API : l'onglet reste dans l'URL seulement ; le filtre agence ne concerne que les annonces et candidatures
  const { tab: _tab, agency, ...rest } = list.params
  const apiParams = { ...rest, ...(tab === 'listings' || tab === 'applications' ? { agency } : {}) }
  const paged = { placeholderData: keepPreviousData } as const

  const listingsQ = useQuery({ queryKey: [ADMIN_QK, 'listings', apiParams], queryFn: () => fetchListingsPage(apiParams), enabled: tab === 'listings', ...paged })
  const applicationsQ = useQuery({ queryKey: [ADMIN_QK, 'applications', apiParams], queryFn: () => fetchApplicationsPage(apiParams), enabled: tab === 'applications', ...paged })
  const leasesQ = useQuery({ queryKey: [ADMIN_QK, 'leases', apiParams], queryFn: () => fetchLeasesPage(apiParams), enabled: tab === 'leases', ...paged })
  const rentsQ = useQuery({ queryKey: [ADMIN_QK, 'rent-schedules', apiParams], queryFn: () => fetchRentSchedulesPage(apiParams), enabled: tab === 'rents', ...paged })
  const depositsQ = useQuery({ queryKey: [ADMIN_QK, 'leases', 'deposits', apiParams], queryFn: () => fetchDepositsPage(apiParams), enabled: tab === 'deposits', ...paged })
  // Compteurs des onglets et cartes KPI, indépendants des filtres
  const summary = useQuery({ queryKey: [ADMIN_QK, 'rentals', 'summary'], queryFn: fetchRentalsSummary })
  const s = summary.data

  const review = useDialog<Review>()
  const [lastReview, setLastReview] = useState<Review | null>(null)
  if (review.value && review.value !== lastReview) setLastReview(review.value)
  const reviewMutation = useAdminMutation(reviewListing, { success: (_, v) => t(`rentals.done.${v.decision}`), onSuccess: review.close })

  // Changer d'onglet réinitialise les filtres propres à l'onglet (une seule mise à jour de l'URL)
  const changeTab = (next: Tab) => list.setFilters({ tab: next, q: '', status: '', agency: '', sort: undefined })

  const status = filters.status
  const lateCount = s?.rents.byStatus.late ?? 0
  const unpaidTotal = s?.rents.amountByStatus.late ?? 0
  const pendingListings = s?.listings.byStatus.pending ?? 0
  // Contrats rédigés, en attente de signature
  const toSign = s?.leases.byStatus.draft ?? 0
  const publishedListings = s?.listings.byStatus.published ?? 0
  const show = (n: number) => (s ? n : '—')

  /* ---------- Colonnes ---------- */

  const listingColumns: Column<Listing>[] = [
    {
      key: 'title',
      header: t('rentals.columns.listing'),
      cell: (l) => <ThumbCell src={l.coverUrl} title={l.title} subtitle={`${l.district}, ${l.city} · ${t(`common:domain.propertyTypes.${l.type}`)}`} />,
    },
    {
      key: 'owner',
      header: t('rentals.columns.owner'),
      cell: (l) => (l.managedByAgency ? <Badge tone="brand">{t('rentals.agency')}</Badge> : l.ownerName),
      hideBelow: 'md',
    },
    {
      key: 'rent',
      header: t('rentals.columns.rent'),
      cell: (l) => <TextCell title={formatAmount(l.rent)} subtitle={l.charges ? t('rentals.charges', { amount: formatAmount(l.charges) }) : undefined} />,
      sortKey: 'rent',
      align: 'right',
      hideBelow: 'sm',
    },
    { key: 'available', header: t('rentals.columns.available'), cell: (l) => formatDate(l.availableFrom), hideBelow: 'lg' },
    { key: 'status', header: t('common.status'), cell: (l) => <StatusBadge family="listing" status={l.status} /> },
    {
      key: 'actions',
      header: t('common.actions'),
      align: 'right',
      cell: (l) =>
        l.status === 'pending' && can('rentals', 'validate') ? (
          <div className="flex justify-end gap-2">
            <Button size="sm" icon={faCheck} onClick={() => review.open({ listing: l, decision: 'validate' })}>
              {t('common:actions.approve')}
            </Button>
            <Button size="sm" variant="outline" icon={faXmark} onClick={() => review.open({ listing: l, decision: 'reject' })}>
              {t('common:actions.reject')}
            </Button>
          </div>
        ) : null,
    },
  ]

  const applicationColumns: Column<RentalApplication>[] = [
    { key: 'listing', header: t('rentals.columns.listing'), cell: (a) => <TextCell title={a.listingTitle} subtitle={a.message} /> },
    { key: 'applicant', header: t('rentals.columns.applicant'), cell: (a) => a.applicantName },
    { key: 'visit', header: t('rentals.columns.visit'), cell: (a) => (a.visitAt ? formatDateTime(a.visitAt) : t('common.none')), hideBelow: 'lg' },
    { key: 'documents', header: t('rentals.columns.documents'), cell: (a) => t('rentals.documentsCount', { count: a.documents.length }), hideBelow: 'md' },
    { key: 'created', header: t('common.createdAt'), cell: (a) => formatDate(a.createdAt), hideBelow: 'sm' },
    { key: 'status', header: t('common.status'), cell: (a) => <StatusBadge family="application" status={a.status} /> },
  ]

  const leaseColumns: Column<Lease>[] = [
    { key: 'number', header: t('rentals.columns.lease'), cell: (l) => <TextCell title={l.number} subtitle={l.listingTitle} /> },
    { key: 'tenant', header: t('rentals.columns.tenant'), cell: (l) => l.tenantName, hideBelow: 'sm' },
    { key: 'landlord', header: t('rentals.columns.landlord'), cell: (l) => l.landlordName, hideBelow: 'lg' },
    { key: 'period', header: t('rentals.columns.period'), cell: (l) => `${formatDate(l.startDate)} – ${formatDate(l.endDate)}`, hideBelow: 'lg' },
    { key: 'rent', header: t('rentals.columns.rent'), cell: (l) => formatAmount(l.rent + l.charges), align: 'right', hideBelow: 'md' },
    { key: 'signature', header: t('rentals.columns.signature'), cell: (l) => <StatusBadge family="signature" status={l.signatureStatus} /> },
    { key: 'status', header: t('common.status'), cell: (l) => <StatusBadge family="lease" status={l.status} />, hideBelow: 'md' },
  ]

  const rentColumns: Column<RentRow>[] = [
    { key: 'period', header: t('rentals.columns.periodMonth'), cell: (r) => <TextCell title={r.period} subtitle={r.leaseNumber} /> },
    { key: 'tenant', header: t('rentals.columns.tenant'), cell: (r) => <TextCell title={r.tenantName} subtitle={r.listingTitle} />, hideBelow: 'sm' },
    { key: 'due', header: t('rentals.columns.dueDate'), cell: (r) => formatDate(r.dueDate), hideBelow: 'md' },
    { key: 'amount', header: t('common.amount'), cell: (r) => formatAmount(r.amount), align: 'right' },
    { key: 'paid', header: t('rentals.columns.paidAt'), cell: (r) => (r.paidAt ? formatDate(r.paidAt) : t('common.none')), hideBelow: 'lg' },
    { key: 'status', header: t('common.status'), cell: (r) => <StatusBadge family="rent" status={r.effectiveStatus} /> },
  ]

  const depositColumns: Column<DepositRow>[] = [
    { key: 'lease', header: t('rentals.columns.lease'), cell: (d) => <TextCell title={d.leaseNumber} subtitle={d.listingTitle} /> },
    { key: 'tenant', header: t('rentals.columns.tenant'), cell: (d) => d.tenantName, hideBelow: 'sm' },
    { key: 'holder', header: t('rentals.columns.holder'), cell: (d) => (d.heldByAgency ? t('rentals.agency') : d.landlordName), hideBelow: 'md' },
    { key: 'since', header: t('rentals.columns.since'), cell: (d) => formatDate(d.since), hideBelow: 'lg' },
    { key: 'amount', header: t('common.amount'), cell: (d) => formatAmount(d.amount), align: 'right' },
    { key: 'status', header: t('common.status'), cell: (d) => <Badge tone={DEPOSIT_TONE[d.status]}>{t(`rentals.deposit.${d.status}`)}</Badge> },
  ]

  // Export de toutes les échéances correspondant aux filtres (pas seulement la page affichée)
  const exportRents = async () =>
    downloadCsv(
      datedName('echeanciers-loyers'),
      [t('rentals.columns.periodMonth'), t('rentals.columns.lease'), t('rentals.columns.tenant'), t('rentals.columns.landlord'), t('rentals.columns.dueDate'), t('common.amount'), t('rentals.columns.serviceFee'), t('common.status'), t('rentals.columns.paidAt')],
      (await fetchRentSchedulesFiltered(apiParams)).map((r) => [r.period, r.leaseNumber, r.tenantName, r.landlordName, r.dueDate.slice(0, 10), r.amount, r.serviceFee, t(`common:status.rent.${r.effectiveStatus}`), r.paidAt?.slice(0, 10)]),
    )

  /* ---------- Filtres de l'onglet ---------- */

  const statusFilter = {
    listings: statusOptions(t, 'listing'),
    applications: statusOptions(t, 'application'),
    leases: statusOptions(t, 'lease'),
    rents: statusOptions(t, 'rent'),
    deposits: [{ value: '', label: t('common.allStatuses') }, ...(['held', 'partiallyReturned', 'returned'] as const).map((s) => ({ value: s, label: t(`rentals.deposit.${s}`) }))],
  }[tab] ?? statusOptions(t, 'listing')

  const empty = <EmptyState title={t('common:states.noResults')} />
  const totalDeposits = s?.depositsHeld.amount ?? 0
  // Props communes du mode serveur du tableau
  const serverProps = (query: { data?: { total: number }; isFetching: boolean; isPending: boolean }) => ({
    total: query.data?.total ?? 0,
    page: list.page,
    pageSize: list.pageSize,
    onPageChange: list.setPage,
    onPageSizeChange: list.setPageSize,
    sort: list.sort,
    onSortChange: list.setSort,
    fetching: query.isFetching && !query.isPending,
    loading: query.isPending,
    empty,
  })

  return (
    <>
      <PageHeader title={t('rentals.title')} subtitle={t('rentals.subtitle')} />

      <StatGrid>
        <StatCard label={t('rentals.stats.published')} value={show(publishedListings)} icon={faBuilding} to={tabHref('listings', 'published')} />
        <StatCard label={t('rentals.stats.pending')} value={show(pendingListings)} icon={faHourglassHalf} tone={pendingListings ? 'warning' : 'default'} to={tabHref('listings', 'pending')} />
        <StatCard label={t('rentals.stats.toSign')} value={show(toSign)} icon={faFileSignature} to={tabHref('leases', 'draft')} />
        <StatCard
          label={t('rentals.stats.unpaid')}
          value={s ? formatAmount(unpaidTotal) : '—'}
          hint={s ? t('rentals.stats.unpaidCount', { count: lateCount }) : undefined}
          icon={faMoneyBillWave}
          tone={unpaidTotal ? 'danger' : 'default'}
          to={tabHref('rents', 'late')}
        />
      </StatGrid>

      <Tabs<Tab>
        className="mb-6"
        value={tab}
        onChange={changeTab}
        items={[
          { key: 'listings', label: t('rentals.tabs.listings'), count: s?.listings.total },
          { key: 'applications', label: t('rentals.tabs.applications'), count: s?.applications.total },
          { key: 'leases', label: t('rentals.tabs.leases'), count: s?.leases.total },
          { key: 'rents', label: t('rentals.tabs.rents'), count: s?.rents.total },
          { key: 'deposits', label: t('rentals.tabs.deposits'), count: s?.depositsHeld.count },
        ]}
      />

      {tab === 'rents' && lateCount > 0 && status !== 'late' && (
        <Alert
          tone="danger"
          className="mb-6"
          title={t('rentals.unpaidAlert', { count: lateCount, amount: formatAmount(unpaidTotal) })}
          action={
            <Button size="sm" variant="outline" onClick={() => setFilter('status', 'late')}>
              {t('common:actions.view')}
            </Button>
          }
        />
      )}
      {tab === 'deposits' && s && (
        <Alert tone="info" className="mb-6">
          {t('rentals.depositsHeld', { amount: formatAmount(totalDeposits) })}
        </Alert>
      )}

      <Card>
        <ListToolbar
          activeCount={activeCount - (filters.tab !== 'listings' ? 1 : 0)}
          onReset={() => changeTab(tab)}
          actions={tab === 'rents' ? <ExportButton onExport={exportRents} /> : undefined}
        >
          <SearchInput value={q} onChange={setQ} placeholder={t('rentals.searchPlaceholder')} />
          <FilterSelect label={t('common.status')} value={status} onChange={(e) => setFilter('status', e.target.value)} options={statusFilter} />
          {(tab === 'listings' || tab === 'applications') && (
            <FilterSelect
              label={t('rentals.columns.owner')}
              value={filters.agency}
              onChange={(e) => setFilter('agency', e.target.value)}
              options={[
                { value: '', label: t('rentals.ownersAll') },
                { value: 'true', label: t('rentals.ownersAgency') },
                { value: 'false', label: t('rentals.ownersPartners') },
              ]}
            />
          )}
        </ListToolbar>

        {tab === 'listings' && <DataTable rows={listingsQ.data?.items} columns={listingColumns} rowKey={(l) => l.id} {...serverProps(listingsQ)} />}
        {tab === 'applications' && <DataTable rows={applicationsQ.data?.items} columns={applicationColumns} rowKey={(a) => a.id} {...serverProps(applicationsQ)} />}
        {tab === 'leases' && <DataTable rows={leasesQ.data?.items} columns={leaseColumns} rowKey={(l) => l.id} {...serverProps(leasesQ)} />}
        {tab === 'rents' && <DataTable rows={rentsQ.data?.items} columns={rentColumns} rowKey={(r) => r.id} {...serverProps(rentsQ)} />}
        {tab === 'deposits' && <DataTable rows={depositsQ.data?.items} columns={depositColumns} rowKey={(d) => d.leaseId} {...serverProps(depositsQ)} />}
      </Card>

      <AdminConfirm
        open={review.value?.decision === 'validate'}
        onClose={review.close}
        onConfirm={() => lastReview && reviewMutation.mutate({ id: lastReview.listing.id, decision: 'validate' })}
        title={t('rentals.dialogs.validateTitle', { name: lastReview?.listing.title })}
        confirmLabel={t('common:actions.approve')}
        loading={reviewMutation.isPending}
      >
        <p className="text-sm text-navy-500">{t('rentals.dialogs.validateBody')}</p>
      </AdminConfirm>
      <ReasonDialog
        open={review.value?.decision === 'reject'}
        onClose={review.close}
        onConfirm={(reason) => lastReview && reviewMutation.mutate({ id: lastReview.listing.id, decision: 'reject', reason })}
        title={t('rentals.dialogs.rejectTitle', { name: lastReview?.listing.title })}
        confirmLabel={t('common:actions.reject')}
        tone="danger"
        loading={reviewMutation.isPending}
      >
        {t('rentals.dialogs.rejectBody')}
      </ReasonDialog>
    </>
  )
}
