import { faCalendarCheck, faCalendarXmark, faCircleCheck, faHourglassHalf } from '@fortawesome/free-solid-svg-icons'
import { useQuery } from '@tanstack/react-query'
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
import { cn } from '@/lib/cn'
import { formatAmount, formatDate, formatDateRange, formatNumber } from '@/lib/format'
import { matches } from '@/lib/text'
import { ExportButton, ListToolbar } from '../components/ListToolbar'
import { TextCell, ThumbCell } from '../components/Thumb'
import { ADMIN_QK, useUrlFilters } from '../hooks'
import { ADMIN_PATHS } from '../nav'
import { fetchBookings, nightsOf } from '../services/bookings'
import { datedName, downloadCsv } from '../utils/csv'
import { keyOptions, statusOptions } from '../utils/options'

const ORIGINS = ['client', 'partner', 'admin'] as const

// Réservations : liste filtrable (statut, établissement, période, origine de l'annulation) — CDC §16.4
export function BookingsPage() {
  const { t } = useTranslation('admin')
  const query = useQuery({ queryKey: [ADMIN_QK, 'bookings'], queryFn: fetchBookings })
  const { filters, setFilter, reset, activeCount } = useUrlFilters({ q: '', status: '', establishment: '', from: '', to: '', origin: '' })

  const establishmentOptions = useMemo(() => {
    const map = new Map<string, string>()
    query.data?.forEach((b) => map.set(b.establishmentId, b.establishmentName))
    return [{ value: '', label: t('bookings.filters.allEstablishments') }, ...[...map].map(([value, label]) => ({ value, label }))]
  }, [query.data, t])

  // Répartition par statut et montants (données non filtrées)
  const stats = useMemo(() => {
    const list = query.data ?? []
    const pending = list.filter((b) => b.status === 'pending')
    const cancelled = list.filter((b) => b.cancellation)
    return {
      total: list.length,
      collected: list.filter((b) => b.paymentStatus === 'paid' || b.paymentStatus === 'partiallyRefunded').reduce((s, b) => s + b.total, 0),
      confirmed: list.filter((b) => b.status === 'confirmed').length,
      completed: list.filter((b) => b.status === 'completed').length,
      pending: pending.length,
      pendingAmount: pending.reduce((s, b) => s + b.total, 0),
      cancelled: cancelled.length,
      byPartner: cancelled.filter((b) => b.cancellation?.by === 'partner').length,
    }
  }, [query.data])
  const show = (n: number) => (query.data ? formatNumber(n) : '—')

  const rows = useMemo(
    () =>
      query.data?.filter((b) => {
        const day = b.checkIn.slice(0, 10)
        return (
          matches(filters.q, b.reference, b.clientName, b.clientEmail, b.establishmentName) &&
          (!filters.status || b.status === filters.status) &&
          (!filters.establishment || b.establishmentId === filters.establishment) &&
          (!filters.from || day >= filters.from) &&
          (!filters.to || day <= filters.to) &&
          (!filters.origin || b.cancellation?.by === filters.origin)
        )
      }),
    [query.data, filters],
  )

  const columns: Column<Booking>[] = [
    {
      key: 'reference',
      header: t('common.reference'),
      cell: (b) => <TextCell title={b.reference} subtitle={formatDate(b.createdAt)} />,
      sortValue: (b) => b.createdAt,
    },
    {
      key: 'establishment',
      header: t('bookings.columns.establishment'),
      cell: (b) => <ThumbCell src={b.coverUrl} title={b.establishmentName} subtitle={b.establishmentCity} />,
      sortValue: (b) => b.establishmentName,
    },
    { key: 'client', header: t('common.client'), cell: (b) => <TextCell title={b.clientName} subtitle={b.clientEmail} />, sortValue: (b) => b.clientName, hideBelow: 'md' },
    {
      key: 'dates',
      header: t('bookings.columns.stay'),
      cell: (b) => <TextCell title={formatDateRange(b.checkIn, b.checkOut)} subtitle={t('bookings.nights', { count: nightsOf(b) })} />,
      sortValue: (b) => b.checkIn,
      hideBelow: 'sm',
    },
    { key: 'total', header: t('common:domain.total'), cell: (b) => <span className="font-semibold">{formatAmount(b.total)}</span>, sortValue: (b) => b.total, align: 'right', hideBelow: 'lg' },
    { key: 'status', header: t('common.status'), cell: (b) => <StatusBadge family="booking" status={b.status} />, sortValue: (b) => b.status },
    { key: 'payment', header: t('bookings.columns.payment'), cell: (b) => <StatusBadge family="payment" status={b.paymentStatus} />, hideBelow: 'lg' },
  ]

  const exportCsv = () =>
    downloadCsv(
      datedName('reservations'),
      [
        t('common.reference'), t('common.createdAt'), t('bookings.columns.establishment'), t('common.city'), t('common.client'), t('common.email'),
        t('bookings.detail.checkIn'), t('bookings.detail.checkOut'), t('bookings.detail.guests'), t('common:domain.stayAmount'),
        t('common:domain.serviceFee'), t('common:domain.total'), t('common.status'), t('bookings.columns.payment'), t('bookings.filters.origin'),
      ],
      (rows ?? []).map((b) => [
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
          hint={query.data ? t('bookings.stats.collectedHint', { amount: formatAmount(stats.collected) }) : undefined}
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
          hint={stats.pending ? t('bookings.stats.pendingHint', { amount: formatAmount(stats.pendingAmount) }) : undefined}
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
          <SearchInput value={filters.q} onChange={(v) => setFilter('q', v)} placeholder={t('bookings.searchPlaceholder')} />
          <FilterSelect label={t('common.status')} value={filters.status} onChange={(e) => setFilter('status', e.target.value)} options={statusOptions(t, 'booking')} />
          <FilterSelect
            label={t('bookings.columns.establishment')}
            value={filters.establishment}
            onChange={(e) => setFilter('establishment', e.target.value)}
            options={establishmentOptions}
          />
          <FilterSelect
            label={t('bookings.filters.origin')}
            value={filters.origin}
            onChange={(e) => setFilter('origin', e.target.value)}
            options={keyOptions(t, ORIGINS, 'bookings.origins', t('bookings.filters.allOrigins'))}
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
        <DataTable rows={rows} columns={columns} rowKey={(b) => b.id} loading={query.isPending} rowHref={(b) => ADMIN_PATHS.booking(b.id)} />
      </Card>
    </>
  )
}
