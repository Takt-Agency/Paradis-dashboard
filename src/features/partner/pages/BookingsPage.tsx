import { faBan, faCalendarCheck, faHourglassHalf, faListCheck } from '@fortawesome/free-solid-svg-icons'
import { useQuery } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { SearchInput } from '@/components/forms/SearchInput'
import { StatusBadge } from '@/components/ui/Badge'
import { Card } from '@/components/ui/Card'
import { DataTable, type Column } from '@/components/ui/DataTable'
import { EmptyState } from '@/components/ui/EmptyState'
import { PageHeader } from '@/components/ui/PageHeader'
import { StatCard, StatGrid } from '@/components/ui/StatCard'
import { Tabs } from '@/components/ui/Tabs'
import type { Booking } from '@/domain/types'
import { formatAmount, formatDateRange, formatNumber, formatPercent } from '@/lib/format'
import { matches } from '@/lib/text'
import { usePartnerAccess } from '../hooks/usePartnerAccess'
import { PARTNER_PATHS } from '../nav'
import { fetchMyBookings } from '../services/bookings'

type Tab = 'upcoming' | 'past' | 'cancelled' | 'all'

const isCancelled = (b: Booking) => b.status.startsWith('cancelled') || b.status === 'refunding' || b.status === 'refunded'

const FILTERS: Record<Tab, (b: Booking, now: string) => boolean> = {
  upcoming: (b, now) => !isCancelled(b) && b.checkOut >= now && b.status !== 'expired',
  past: (b, now) => !isCancelled(b) && (b.checkOut < now || b.status === 'completed' || b.status === 'expired'),
  cancelled: (b) => isCancelled(b),
  all: () => true,
}

// Réservations reçues (CDC §15.2)
export function BookingsPage() {
  const { t } = useTranslation('partner')
  const { user } = usePartnerAccess()
  const [tab, setTab] = useState<Tab>('upcoming')
  const [search, setSearch] = useState('')
  const query = useQuery({ queryKey: ['partner', 'bookings', user.id], queryFn: () => fetchMyBookings(user.id) })
  const [now] = useState(() => new Date().toISOString())

  const counts = useMemo(
    () => Object.fromEntries((Object.keys(FILTERS) as Tab[]).map((k) => [k, query.data?.filter((b) => FILTERS[k](b, now)).length])) as Record<Tab, number | undefined>,
    [query.data, now],
  )
  // Indicateurs calculés sur l'ensemble des réservations (indépendants de l'onglet et de la recherche)
  const stats = useMemo(() => {
    const list = query.data
    if (!list) return undefined
    const inWeek = new Date(Date.parse(now) + 7 * 24 * 3600 * 1000).toISOString()
    const active = list.filter((b) => !isCancelled(b) && b.status !== 'expired')
    const pending = active.filter((b) => b.status === 'pending')
    const confirmed = active.filter((b) => b.status !== 'pending')
    const cancelled = list.filter(isCancelled).length
    return {
      total: list.length,
      upcoming: list.filter((b) => FILTERS.upcoming(b, now)).length,
      arrivals: active.filter((b) => b.checkIn >= now && b.checkIn <= inWeek).length,
      pending: pending.length,
      pendingAmount: pending.reduce((s, b) => s + b.stayAmount, 0),
      revenue: confirmed.reduce((s, b) => s + b.stayAmount, 0),
      cancelled,
      cancelledRate: list.length ? cancelled / list.length : 0,
    }
  }, [query.data, now])
  const rows = useMemo(() => {
    const list = query.data?.filter((b) => FILTERS[tab](b, now) && matches(search, b.reference, b.clientName, b.establishmentName))
    return tab === 'upcoming' ? list?.toSorted((a, b) => a.checkIn.localeCompare(b.checkIn)) : list
  }, [query.data, tab, search, now])

  const columns: Column<Booking>[] = [
    {
      key: 'reference',
      header: t('bookings.columns.reference'),
      sortValue: (b) => b.reference,
      cell: (b) => (
        <span>
          <span className="block font-semibold text-navy-700">{b.reference}</span>
          <span className="block text-xs text-navy-400 sm:hidden">{b.clientName}</span>
        </span>
      ),
    },
    { key: 'client', header: t('bookings.columns.client'), sortValue: (b) => b.clientName, cell: (b) => b.clientName, hideBelow: 'sm' },
    { key: 'establishment', header: t('bookings.columns.establishment'), cell: (b) => b.establishmentName, hideBelow: 'lg' },
    { key: 'dates', header: t('bookings.columns.dates'), sortValue: (b) => b.checkIn, cell: (b) => <span className="whitespace-nowrap">{formatDateRange(b.checkIn, b.checkOut)}</span> },
    { key: 'guests', header: t('bookings.columns.guests'), cell: (b) => b.guests, align: 'center', hideBelow: 'md' },
    { key: 'amount', header: t('bookings.columns.amount'), sortValue: (b) => b.stayAmount, cell: (b) => formatAmount(b.stayAmount), align: 'right', hideBelow: 'md' },
    { key: 'status', header: t('bookings.columns.status'), cell: (b) => <StatusBadge family="booking" status={b.status} /> },
  ]

  return (
    <>
      <PageHeader title={t('bookings.title')} subtitle={t('bookings.subtitle')} />
      <StatGrid>
        <StatCard
          label={t('bookings.stats.total')}
          value={stats ? formatNumber(stats.total) : '—'}
          icon={faListCheck}
          hint={stats ? t('bookings.stats.totalHint', { amount: formatAmount(stats.revenue) }) : undefined}
          accent="navy"
        />
        <StatCard
          label={t('bookings.stats.upcoming')}
          value={stats ? formatNumber(stats.upcoming) : '—'}
          icon={faCalendarCheck}
          hint={stats ? t('bookings.stats.upcomingHint', { count: stats.arrivals }) : undefined}
          accent="turquoise"
        />
        <StatCard
          label={t('bookings.stats.pending')}
          value={stats ? formatNumber(stats.pending) : '—'}
          icon={faHourglassHalf}
          hint={stats?.pending ? t('bookings.stats.pendingHint', { amount: formatAmount(stats.pendingAmount) }) : undefined}
          tone={stats?.pending ? 'warning' : 'default'}
          accent="amber"
        />
        <StatCard
          label={t('bookings.stats.cancelled')}
          value={stats ? formatNumber(stats.cancelled) : '—'}
          icon={faBan}
          hint={stats ? t('bookings.stats.cancelledHint', { rate: formatPercent(stats.cancelledRate) }) : undefined}
          accent="brand"
        />
      </StatGrid>
      <Card>
        <Tabs
          items={(Object.keys(FILTERS) as Tab[]).map((k) => ({ key: k, label: t(`bookings.tabs.${k}`), count: counts[k] }))}
          value={tab}
          onChange={setTab}
          className="px-4 pt-4"
        />
        <div className="border-b border-navy-50 p-4">
          <SearchInput value={search} onChange={setSearch} placeholder={t('bookings.search')} className="max-w-sm" />
        </div>
        <DataTable
          rows={rows}
          loading={query.isPending}
          columns={columns}
          rowKey={(b) => b.id}
          rowHref={(b) => PARTNER_PATHS.booking(b.id)}
          empty={<EmptyState icon={faCalendarCheck} title={search ? t('common:states.noResults') : t('bookings.empty')} />}
        />
      </Card>
    </>
  )
}
