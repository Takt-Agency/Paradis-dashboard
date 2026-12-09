import { faCalendarCheck, faCalendarXmark, faCircleCheck, faHourglassHalf } from '@fortawesome/free-solid-svg-icons'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { inputClass } from '@/components/forms/Field'
import { FilterSelect } from '@/components/forms/inputs'
import { SearchInput } from '@/components/forms/SearchInput'
import { StatusBadge } from '@/components/ui/Badge'
import { Card } from '@/components/ui/Card'
import type { Column } from '@/components/ui/DataTable'
import { DataTable } from '@/components/ui/DataTable'
import { PageHeader } from '@/components/ui/PageHeader'
import { StatCard, StatGrid } from '@/components/ui/StatCard'
import type { Booking } from '@/domain/types'
import { useListParams } from '@/hooks/useListParams'
import { cn } from '@/lib/cn'
import { formatAmount, formatDate, formatDateRange, formatNumber } from '@/lib/format'
import { ExportButton, ListToolbar } from '../components/ListToolbar'
import { TextCell, ThumbCell } from '../components/Thumb'
import { ADMIN_QK } from '../hooks'
import { ADMIN_PATHS } from '../nav'
import { fetchBookingsFiltered, fetchBookingsPage, fetchBookingsSummary, nightsOf } from '../services/bookings'
import { fetchEstablishments } from '../services/catalog'
import { datedName, downloadCsv } from '../utils/csv'
import { statusOptions } from '../utils/options'

// Réservations : liste paginée par l'API, filtres dans l'URL (statut, paiement, établissement, période) — CDC §16.4
export function BookingsPage() {
  const { t } = useTranslation('admin')
  const list = useListParams({ filters: { status: '', paymentStatus: '', establishmentId: '', from: '', to: '' } })
  const { filters, q, setFilter, setQ, reset, activeCount } = list
  const query = useQuery({ queryKey: [ADMIN_QK, 'bookings', list.params], queryFn: () => fetchBookingsPage(list.params), placeholderData: keepPreviousData })
  const rows = query.data?.items

  // Liste de référence des établissements pour le filtre (petite liste : chargée en entier)
  const establishments = useQuery({ queryKey: [ADMIN_QK, 'establishments'], queryFn: fetchEstablishments })
  const establishmentOptions = useMemo(
    () => [{ value: '', label: t('bookings.filters.allEstablishments') }, ...(establishments.data ?? []).map((e) => ({ value: e.id, label: e.name }))],
    [establishments.data, t],
  )

  // Répartition par statut et montants (données non filtrées)
  const summary = useQuery({ queryKey: [ADMIN_QK, 'bookings', 'summary'], queryFn: fetchBookingsSummary })
  const s = summary.data
  const stats = {
    total: s?.total ?? 0,
    collected: s?.value ?? 0,
    confirmed: s?.confirmed ?? 0,
    completed: s?.byStatus.completed ?? 0,
    pending: s?.pending ?? 0,
    cancelled: s?.cancelled ?? 0,
    byPartner: s?.byStatus.cancelledByPartner ?? 0,
  }
  const show = (n: number) => (s ? formatNumber(n) : '—')

  const columns: Column<Booking>[] = [
    {
      key: 'reference',
      header: t('common.reference'),
      cell: (b) => <TextCell title={b.reference} subtitle={formatDate(b.createdAt)} />,
      sortKey: 'createdAt',
    },
    {
      key: 'establishment',
      header: t('bookings.columns.establishment'),
      cell: (b) => <ThumbCell src={b.coverUrl} title={b.establishmentName} subtitle={b.establishmentCity} />,
    },
    { key: 'client', header: t('common.client'), cell: (b) => <TextCell title={b.clientName} subtitle={b.clientEmail} />, hideBelow: 'md' },
    {
      key: 'dates',
      header: t('bookings.columns.stay'),
      cell: (b) => <TextCell title={formatDateRange(b.checkIn, b.checkOut)} subtitle={t('bookings.nights', { count: nightsOf(b) })} />,
      sortKey: 'checkIn',
      hideBelow: 'sm',
    },
    { key: 'total', header: t('common:domain.total'), cell: (b) => <span className="font-semibold">{formatAmount(b.total)}</span>, sortKey: 'total', align: 'right', hideBelow: 'lg' },
    { key: 'status', header: t('common.status'), cell: (b) => <StatusBadge family="booking" status={b.status} /> },
    { key: 'payment', header: t('bookings.columns.payment'), cell: (b) => <StatusBadge family="payment" status={b.paymentStatus} />, hideBelow: 'lg' },
  ]

  // Export de toutes les lignes correspondant aux filtres (pas seulement la page affichée)
  const exportCsv = async () =>
    downloadCsv(
      datedName('reservations'),
      [
        t('common.reference'), t('common.createdAt'), t('bookings.columns.establishment'), t('common.city'), t('common.client'), t('common.email'),
        t('bookings.detail.checkIn'), t('bookings.detail.checkOut'), t('bookings.detail.guests'), t('common:domain.stayAmount'),
        t('common:domain.serviceFee'), t('common:domain.total'), t('common.status'), t('bookings.columns.payment'), t('bookings.filters.origin'),
      ],
      (await fetchBookingsFiltered(list.params)).map((b) => [
        b.reference, b.createdAt, b.establishmentName, b.establishmentCity, b.clientName, b.clientEmail, b.checkIn, b.checkOut, b.guests,
        b.stayAmount, b.serviceFee, b.total, t(`common:status.booking.${b.status}`), t(`common:status.payment.${b.paymentStatus}`),
        b.cancellation ? t(`bookings.origins.${b.cancellation.by}`) : '',
      ]),
    )

  return (
    <>
      <PageHeader title={t('bookings.title')} subtitle={t('bookings.subtitle')} />
      <StatGrid>
        <StatCard
          label={t('bookings.stats.total')}
          value={show(stats.total)}
          icon={faCalendarCheck}
          hint={s ? t('bookings.stats.collectedHint', { amount: formatAmount(stats.collected) }) : undefined}
          to={ADMIN_PATHS.bookings}
          accent="navy"
        />
        <StatCard
          label={t('bookings.stats.confirmed')}
          value={show(stats.confirmed)}
          icon={faCircleCheck}
          hint={stats.completed ? t('bookings.stats.completedHint', { count: stats.completed }) : undefined}
          to={`${ADMIN_PATHS.bookings}?status=confirmed`}
          accent="turquoise"
        />
        <StatCard
          label={t('bookings.stats.pending')}
          value={show(stats.pending)}
          icon={faHourglassHalf}
          tone={stats.pending ? 'warning' : 'default'}
          to={`${ADMIN_PATHS.bookings}?status=pending`}
          accent="amber"
        />
        <StatCard
          label={t('bookings.stats.cancelled')}
          value={show(stats.cancelled)}
          icon={faCalendarXmark}
          hint={stats.byPartner ? t('bookings.stats.partnerHint', { count: stats.byPartner }) : undefined}
          accent="brand"
        />
      </StatGrid>
      <Card>
        <ListToolbar activeCount={activeCount} onReset={reset} actions={<ExportButton onExport={exportCsv} />}>
          <SearchInput value={q} onChange={setQ} placeholder={t('bookings.searchPlaceholder')} />
          <FilterSelect label={t('common.status')} value={filters.status} onChange={(e) => setFilter('status', e.target.value)} options={statusOptions(t, 'booking')} />
          <FilterSelect
            label={t('bookings.columns.payment')}
            value={filters.paymentStatus}
            onChange={(e) => setFilter('paymentStatus', e.target.value)}
            options={statusOptions(t, 'payment')}
          />
          <FilterSelect
            label={t('bookings.columns.establishment')}
            value={filters.establishmentId}
            onChange={(e) => setFilter('establishmentId', e.target.value)}
            options={establishmentOptions}
          />
          <label className="flex items-center gap-2 text-sm text-navy-400">
            {t('bookings.filters.from')}
            <input type="date" value={filters.from} onChange={(e) => setFilter('from', e.target.value)} className={cn(inputClass, 'h-10 w-auto px-3 text-sm')} />
          </label>
          <label className="flex items-center gap-2 text-sm text-navy-400">
            {t('bookings.filters.to')}
            <input type="date" value={filters.to} onChange={(e) => setFilter('to', e.target.value)} className={cn(inputClass, 'h-10 w-auto px-3 text-sm')} />
          </label>
        </ListToolbar>
        <DataTable
          rows={rows}
          columns={columns}
          rowKey={(b) => b.id}
          loading={query.isPending}
          fetching={query.isFetching && !query.isPending}
          total={query.data?.total ?? 0}
          page={list.page}
          pageSize={list.pageSize}
          onPageChange={list.setPage}
          onPageSizeChange={list.setPageSize}
          sort={list.sort}
          onSortChange={list.setSort}
          rowHref={(b) => ADMIN_PATHS.booking(b.id)}
        />
      </Card>
    </>
  )
}
