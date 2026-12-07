import { faBuilding } from '@fortawesome/free-regular-svg-icons'
import { faCheck, faFileSignature, faHourglassHalf, faMoneyBillWave, faXmark } from '@fortawesome/free-solid-svg-icons'
import { useQuery } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router-dom'
import type { Lease, Listing, RentalApplication } from '@/domain/types'
import { FilterSelect } from '@/components/forms/inputs'
import { SearchInput } from '@/components/forms/SearchInput'
import { Alert } from '@/components/ui/Alert'
import { Badge, StatusBadge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { DataTable, type Column } from '@/components/ui/DataTable'
import { EmptyState } from '@/components/ui/EmptyState'
import { PageHeader } from '@/components/ui/PageHeader'
import { StatCard } from '@/components/ui/StatCard'
import { Tabs } from '@/components/ui/Tabs'
import { formatAmount, formatDate, formatDateTime } from '@/lib/format'
import { matches } from '@/lib/text'
import { AdminConfirm, ReasonDialog } from '../components/Dialogs'
import { ExportButton, ListToolbar } from '../components/ListToolbar'
import { TextCell, ThumbCell } from '../components/Thumb'
import { ADMIN_QK, useAdminMutation, useCan, useDialog, useUrlFilters } from '../hooks'
import { ADMIN_PATHS } from '../nav'
import { fetchApplications, fetchDeposits, fetchLeases, fetchListings, fetchRentSchedules, reviewListing, type DepositRow, type RentRow } from '../services/rentals'
import { datedName, downloadCsv } from '../utils/csv'
import { statusOptions } from '../utils/options'

const TABS = ['listings', 'applications', 'leases', 'rents', 'deposits'] as const
type Tab = (typeof TABS)[number]
type Review = { listing: Listing; decision: 'validate' | 'reject' }

const DEPOSIT_TONE = { held: 'info', returned: 'neutral', partiallyReturned: 'warning' } as const
const tabHref = (tab: Tab, status?: string) => `${ADMIN_PATHS.rentals}?tab=${tab}${status ? `&status=${status}` : ''}`

// Locations longue durée et agence Paradis : annonces, candidatures, contrats, échéanciers, impayés, cautions
export function RentalsPage() {
  const { t } = useTranslation('admin')
  const can = useCan()
  const [, setParams] = useSearchParams()
  const { filters, setFilter, activeCount } = useUrlFilters({ tab: 'listings', q: '', status: '', agency: '' })
  const tab: Tab = (TABS as readonly string[]).includes(filters.tab) ? (filters.tab as Tab) : 'listings'

  const listingsQ = useQuery({ queryKey: [ADMIN_QK, 'listings'], queryFn: fetchListings })
  const applicationsQ = useQuery({ queryKey: [ADMIN_QK, 'applications'], queryFn: fetchApplications })
  const leasesQ = useQuery({ queryKey: [ADMIN_QK, 'leases'], queryFn: fetchLeases })
  const rentsQ = useQuery({ queryKey: [ADMIN_QK, 'rent-schedules'], queryFn: fetchRentSchedules })
  const depositsQ = useQuery({ queryKey: [ADMIN_QK, 'leases', 'deposits'], queryFn: fetchDeposits })

  const review = useDialog<Review>()
  const [lastReview, setLastReview] = useState<Review | null>(null)
  if (review.value && review.value !== lastReview) setLastReview(review.value)
  const reviewMutation = useAdminMutation(reviewListing, { success: (_, v) => t(`rentals.done.${v.decision}`), onSuccess: review.close })

  // Changer d'onglet réinitialise les filtres propres à l'onglet
  const changeTab = (next: Tab) =>
    setParams(
      (prev) => {
        const p = new URLSearchParams(prev)
        ;['q', 'status', 'agency'].forEach((k) => p.delete(k))
        if (next === 'listings') p.delete('tab')
        else p.set('tab', next)
        return p
      },
      { replace: true },
    )

  const q = filters.q
  const status = filters.status
  const listings = useMemo(
    () =>
      listingsQ.data?.filter(
        (l) =>
          matches(q, l.title, l.ownerName, l.city, l.district) &&
          (!status || l.status === status) &&
          (filters.agency === '' || (filters.agency === '1') === l.managedByAgency),
      ),
    [listingsQ.data, q, status, filters.agency],
  )
  const applications = useMemo(() => applicationsQ.data?.filter((a) => matches(q, a.listingTitle, a.applicantName) && (!status || a.status === status)), [applicationsQ.data, q, status])
  const leases = useMemo(() => leasesQ.data?.filter((l) => matches(q, l.number, l.listingTitle, l.tenantName, l.landlordName) && (!status || l.signatureStatus === status)), [leasesQ.data, q, status])
  const rents = useMemo(() => rentsQ.data?.filter((r) => matches(q, r.leaseNumber, r.tenantName, r.listingTitle, r.period) && (!status || r.effectiveStatus === status)), [rentsQ.data, q, status])
  const deposits = useMemo(() => depositsQ.data?.filter((d) => matches(q, d.leaseNumber, d.tenantName, d.listingTitle) && (!status || d.status === status)), [depositsQ.data, q, status])

  const lateRents = rentsQ.data?.filter((r) => r.effectiveStatus === 'late') ?? []
  const unpaidTotal = lateRents.reduce((s, r) => s + r.amount, 0)
  const pendingListings = listingsQ.data?.filter((l) => l.status === 'pending').length ?? 0
  const toSign = leasesQ.data?.filter((l) => l.signatureStatus === 'toSign' || l.signatureStatus === 'partiallySigned').length ?? 0
  const publishedListings = listingsQ.data?.filter((l) => l.status === 'published').length ?? 0

  /* ---------- Colonnes ---------- */

  const listingColumns: Column<Listing>[] = [
    {
      key: 'title',
      header: t('rentals.columns.listing'),
      cell: (l) => <ThumbCell src={l.coverUrl} title={l.title} subtitle={`${l.district}, ${l.city} · ${t(`common:domain.propertyTypes.${l.type}`)}`} />,
      sortValue: (l) => l.title,
    },
    {
      key: 'owner',
      header: t('rentals.columns.owner'),
      cell: (l) => (l.managedByAgency ? <Badge tone="brand">{t('rentals.agency')}</Badge> : l.ownerName),
      sortValue: (l) => l.ownerName,
      hideBelow: 'md',
    },
    {
      key: 'rent',
      header: t('rentals.columns.rent'),
      cell: (l) => <TextCell title={formatAmount(l.rent)} subtitle={l.charges ? t('rentals.charges', { amount: formatAmount(l.charges) }) : undefined} />,
      sortValue: (l) => l.rent,
      align: 'right',
      hideBelow: 'sm',
    },
    { key: 'available', header: t('rentals.columns.available'), cell: (l) => formatDate(l.availableFrom), sortValue: (l) => l.availableFrom, hideBelow: 'lg' },
    { key: 'status', header: t('common.status'), cell: (l) => <StatusBadge family="listing" status={l.status} />, sortValue: (l) => l.status },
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
    { key: 'listing', header: t('rentals.columns.listing'), cell: (a) => <TextCell title={a.listingTitle} subtitle={a.message} />, sortValue: (a) => a.listingTitle },
    { key: 'applicant', header: t('rentals.columns.applicant'), cell: (a) => a.applicantName, sortValue: (a) => a.applicantName },
    { key: 'visit', header: t('rentals.columns.visit'), cell: (a) => (a.visitAt ? formatDateTime(a.visitAt) : t('common.none')), hideBelow: 'lg' },
    { key: 'documents', header: t('rentals.columns.documents'), cell: (a) => t('rentals.documentsCount', { count: a.documents.length }), hideBelow: 'md' },
    { key: 'created', header: t('common.createdAt'), cell: (a) => formatDate(a.createdAt), sortValue: (a) => a.createdAt, hideBelow: 'sm' },
    { key: 'status', header: t('common.status'), cell: (a) => <StatusBadge family="application" status={a.status} />, sortValue: (a) => a.status },
  ]

  const leaseColumns: Column<Lease>[] = [
    { key: 'number', header: t('rentals.columns.lease'), cell: (l) => <TextCell title={l.number} subtitle={l.listingTitle} />, sortValue: (l) => l.number },
    { key: 'tenant', header: t('rentals.columns.tenant'), cell: (l) => l.tenantName, sortValue: (l) => l.tenantName, hideBelow: 'sm' },
    { key: 'landlord', header: t('rentals.columns.landlord'), cell: (l) => l.landlordName, hideBelow: 'lg' },
    { key: 'period', header: t('rentals.columns.period'), cell: (l) => `${formatDate(l.startDate)} – ${formatDate(l.endDate)}`, sortValue: (l) => l.startDate, hideBelow: 'lg' },
    { key: 'rent', header: t('rentals.columns.rent'), cell: (l) => formatAmount(l.rent + l.charges), sortValue: (l) => l.rent, align: 'right', hideBelow: 'md' },
    { key: 'signature', header: t('rentals.columns.signature'), cell: (l) => <StatusBadge family="signature" status={l.signatureStatus} />, sortValue: (l) => l.signatureStatus },
    { key: 'status', header: t('common.status'), cell: (l) => <StatusBadge family="lease" status={l.status} />, sortValue: (l) => l.status, hideBelow: 'md' },
  ]

  const rentColumns: Column<RentRow>[] = [
    { key: 'period', header: t('rentals.columns.periodMonth'), cell: (r) => <TextCell title={r.period} subtitle={r.leaseNumber} />, sortValue: (r) => r.period },
    { key: 'tenant', header: t('rentals.columns.tenant'), cell: (r) => <TextCell title={r.tenantName} subtitle={r.listingTitle} />, sortValue: (r) => r.tenantName, hideBelow: 'sm' },
    { key: 'due', header: t('rentals.columns.dueDate'), cell: (r) => formatDate(r.dueDate), sortValue: (r) => r.dueDate, hideBelow: 'md' },
    { key: 'amount', header: t('common.amount'), cell: (r) => formatAmount(r.amount), sortValue: (r) => r.amount, align: 'right' },
    { key: 'paid', header: t('rentals.columns.paidAt'), cell: (r) => (r.paidAt ? formatDate(r.paidAt) : t('common.none')), hideBelow: 'lg' },
    { key: 'status', header: t('common.status'), cell: (r) => <StatusBadge family="rent" status={r.effectiveStatus} />, sortValue: (r) => r.effectiveStatus },
  ]

  const depositColumns: Column<DepositRow>[] = [
    { key: 'lease', header: t('rentals.columns.lease'), cell: (d) => <TextCell title={d.leaseNumber} subtitle={d.listingTitle} />, sortValue: (d) => d.leaseNumber },
    { key: 'tenant', header: t('rentals.columns.tenant'), cell: (d) => d.tenantName, hideBelow: 'sm' },
    { key: 'holder', header: t('rentals.columns.holder'), cell: (d) => (d.heldByAgency ? t('rentals.agency') : d.landlordName), hideBelow: 'md' },
    { key: 'since', header: t('rentals.columns.since'), cell: (d) => formatDate(d.since), sortValue: (d) => d.since, hideBelow: 'lg' },
    { key: 'amount', header: t('common.amount'), cell: (d) => formatAmount(d.amount), sortValue: (d) => d.amount, align: 'right' },
    { key: 'status', header: t('common.status'), cell: (d) => <Badge tone={DEPOSIT_TONE[d.status]}>{t(`rentals.deposit.${d.status}`)}</Badge> },
  ]

  const exportRents = () =>
    downloadCsv(
      datedName('echeanciers-loyers'),
      [t('rentals.columns.periodMonth'), t('rentals.columns.lease'), t('rentals.columns.tenant'), t('rentals.columns.landlord'), t('rentals.columns.dueDate'), t('common.amount'), t('rentals.columns.serviceFee'), t('common.status'), t('rentals.columns.paidAt')],
      (rents ?? []).map((r) => [r.period, r.leaseNumber, r.tenantName, r.landlordName, r.dueDate.slice(0, 10), r.amount, r.serviceFee, t(`common:status.rent.${r.effectiveStatus}`), r.paidAt?.slice(0, 10)]),
    )

  /* ---------- Filtres de l'onglet ---------- */

  const statusFilter = {
    listings: statusOptions(t, 'listing'),
    applications: statusOptions(t, 'application'),
    leases: statusOptions(t, 'signature'),
    rents: statusOptions(t, 'rent'),
    deposits: [{ value: '', label: t('common.allStatuses') }, ...(['held', 'partiallyReturned', 'returned'] as const).map((s) => ({ value: s, label: t(`rentals.deposit.${s}`) }))],
  }[tab] ?? statusOptions(t, 'listing')

  const empty = <EmptyState title={t('common:states.noResults')} />
  const totalDeposits = (deposits ?? []).filter((d) => d.status === 'held').reduce((s, d) => s + d.amount, 0)

  return (
    <>
      <PageHeader title={t('rentals.title')} subtitle={t('rentals.subtitle')} />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label={t('rentals.stats.published')} value={publishedListings} icon={faBuilding} to={tabHref('listings', 'published')} />
        <StatCard label={t('rentals.stats.pending')} value={pendingListings} icon={faHourglassHalf} tone={pendingListings ? 'warning' : 'default'} to={tabHref('listings', 'pending')} />
        <StatCard label={t('rentals.stats.toSign')} value={toSign} icon={faFileSignature} to={tabHref('leases', 'toSign')} />
        <StatCard
          label={t('rentals.stats.unpaid')}
          value={formatAmount(unpaidTotal)}
          hint={t('rentals.stats.unpaidCount', { count: lateRents.length })}
          icon={faMoneyBillWave}
          tone={unpaidTotal ? 'danger' : 'default'}
          to={tabHref('rents', 'late')}
        />
      </div>

      <Tabs<Tab>
        className="mb-6"
        value={tab}
        onChange={changeTab}
        items={[
          { key: 'listings', label: t('rentals.tabs.listings'), count: listingsQ.data?.length },
          { key: 'applications', label: t('rentals.tabs.applications'), count: applicationsQ.data?.length },
          { key: 'leases', label: t('rentals.tabs.leases'), count: leasesQ.data?.length },
          { key: 'rents', label: t('rentals.tabs.rents'), count: rentsQ.data?.length },
          { key: 'deposits', label: t('rentals.tabs.deposits'), count: depositsQ.data?.length },
        ]}
      />

      {tab === 'rents' && lateRents.length > 0 && status !== 'late' && (
        <Alert
          tone="danger"
          className="mb-6"
          title={t('rentals.unpaidAlert', { count: lateRents.length, amount: formatAmount(unpaidTotal) })}
          action={
            <Button size="sm" variant="outline" onClick={() => setFilter('status', 'late')}>
              {t('common:actions.view')}
            </Button>
          }
        />
      )}
      {tab === 'deposits' && depositsQ.data && (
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
          <SearchInput value={q} onChange={(v) => setFilter('q', v)} placeholder={t('rentals.searchPlaceholder')} />
          <FilterSelect label={t('common.status')} value={status} onChange={(e) => setFilter('status', e.target.value)} options={statusFilter} />
          {tab === 'listings' && (
            <FilterSelect
              label={t('rentals.columns.owner')}
              value={filters.agency}
              onChange={(e) => setFilter('agency', e.target.value)}
              options={[
                { value: '', label: t('rentals.ownersAll') },
                { value: '1', label: t('rentals.ownersAgency') },
                { value: '0', label: t('rentals.ownersPartners') },
              ]}
            />
          )}
        </ListToolbar>

        {tab === 'listings' && <DataTable rows={listings} loading={listingsQ.isPending} columns={listingColumns} rowKey={(l) => l.id} empty={empty} />}
        {tab === 'applications' && <DataTable rows={applications} loading={applicationsQ.isPending} columns={applicationColumns} rowKey={(a) => a.id} empty={empty} />}
        {tab === 'leases' && <DataTable rows={leases} loading={leasesQ.isPending} columns={leaseColumns} rowKey={(l) => l.id} empty={empty} />}
        {tab === 'rents' && <DataTable rows={rents} loading={rentsQ.isPending} columns={rentColumns} rowKey={(r) => r.id} empty={empty} />}
        {tab === 'deposits' && <DataTable rows={deposits} loading={depositsQ.isPending} columns={depositColumns} rowKey={(d) => d.leaseId} empty={empty} />}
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
