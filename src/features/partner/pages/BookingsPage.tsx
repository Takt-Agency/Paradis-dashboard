import { faBan, faCalendarCheck, faHourglassHalf, faListCheck } from '@fortawesome/free-solid-svg-icons'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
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
import { useListParams } from '@/hooks/useListParams'
import type { ListParams } from '@/lib/api'
import { formatAmount, formatDateRange, formatNumber, formatPercent } from '@/lib/format'
import { usePartnerAccess } from '../hooks/usePartnerAccess'
import { PARTNER_PATHS } from '../nav'
import { ACTIVE_STATUSES, CANCELLED_STATUSES, fetchMyBookingsPage, fetchMyBookingsSummary } from '../services/bookings'

type Tab = 'upcoming' | 'past' | 'cancelled' | 'all'
const TABS: Tab[] = ['upcoming', 'past', 'cancelled', 'all']

/** Date locale (yyyy-MM-dd) décalée de N jours */
const dayOffset = (days: number) => {
  const d = new Date()
  d.setDate(d.getDate() + days)
  return d.toLocaleDateString('en-CA')
}

/**
 * Onglets → filtres de l'API (GET /partner/bookings : status=a,b · from / to = date d'arrivée) :
 * - à venir : séjours actifs (pending, confirmed, modified) dont l'arrivée est aujourd'hui ou plus tard, triés par arrivée croissante
 * - passées : séjours non annulés (confirmed, modified, completed) dont l'arrivée est avant aujourd'hui
 * - annulées : statuts annulés / remboursés
 * - toutes : aucun filtre de statut (l'API masque déjà les retenues expirées)
 */
const tabParams = (tab: Tab): ListParams => {
  switch (tab) {
    case 'upcoming':
      return { status: ACTIVE_STATUSES.join(','), from: dayOffset(0), sort: 'checkIn' }
    case 'past':
      return { status: ['confirmed', 'modified', 'completed'].join(','), to: dayOffset(-1) }
    case 'cancelled':
      return { status: CANCELLED_STATUSES.join(',') }
    default:
      return {}
  }
}

// Réservations reçues (CDC §15.2) : liste paginée par l'API, onglet et recherche dans l'URL
export function BookingsPage() {
  const { t } = useTranslation('partner')
  const { user } = usePartnerAccess()
  const list = useListParams({ filters: { tab: 'upcoming' } })
  const tab = (TABS.includes(list.filters.tab as Tab) ? list.filters.tab : 'upcoming') as Tab
  // Le tri choisi par l'utilisateur l'emporte sur le tri par défaut de l'onglet
  const params = useMemo(() => {
    const { tab: _tab, ...rest } = list.params
    const base = tabParams(tab)
    return { ...base, ...rest, sort: rest.sort ?? base.sort }
  }, [list.params, tab])
  const query = useQuery({ queryKey: ['partner', 'bookings', user.id, params], queryFn: () => fetchMyBookingsPage(user.id, params), placeholderData: keepPreviousData })
  const rows = query.data?.items

  // Indicateurs et compteurs d'onglets : résumé indépendant de l'onglet et de la recherche
  const summary = useQuery({ queryKey: ['partner', 'bookings', user.id, 'summary'], queryFn: () => fetchMyBookingsSummary(user.id) })
  const s = summary.data
  const stats = s && {
    total: s.total,
    upcoming: s.upcoming,
    arrivals: s.arrivalsToday,
    pending: s.pending,
    revenue: s.revenue,
    cancelled: s.cancelled,
    cancelledRate: s.total ? s.cancelled / s.total : 0,
  }
  const counts: Record<Tab, number | undefined> = {
    upcoming: s?.upcoming,
    past: s ? Math.max(0, s.total - s.upcoming - s.cancelled) : undefined,
    cancelled: s?.cancelled,
    all: s?.total,
  }

  const columns: Column<Booking>[] = [
    {
      key: 'reference',
      header: t('bookings.columns.reference'),
      sortKey: 'createdAt',
      cell: (b) => (
        <span>
          <span className="block font-semibold text-navy-700">{b.reference}</span>
          <span className="block text-xs text-navy-400 sm:hidden">{b.clientName}</span>
        </span>
      ),
    },
    { key: 'client', header: t('bookings.columns.client'), cell: (b) => b.clientName, hideBelow: 'sm' },
    { key: 'establishment', header: t('bookings.columns.establishment'), cell: (b) => b.establishmentName, hideBelow: 'lg' },
    { key: 'dates', header: t('bookings.columns.dates'), sortKey: 'checkIn', cell: (b) => <span className="whitespace-nowrap">{formatDateRange(b.checkIn, b.checkOut)}</span> },
    { key: 'guests', header: t('bookings.columns.guests'), cell: (b) => b.guests, align: 'center', hideBelow: 'md' },
    { key: 'amount', header: t('bookings.columns.amount'), sortKey: 'total', cell: (b) => formatAmount(b.stayAmount), align: 'right', hideBelow: 'md' },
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
          hint={stats ? t('bookings.stats.arrivalsToday', { count: stats.arrivals }) : undefined}
          accent="turquoise"
        />
        <StatCard
          label={t('bookings.stats.pending')}
          value={stats ? formatNumber(stats.pending) : '—'}
          icon={faHourglassHalf}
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
          items={TABS.map((k) => ({ key: k, label: t(`bookings.tabs.${k}`), count: counts[k] }))}
          value={tab}
          onChange={(k) => list.setFilters({ tab: k })}
          className="px-4 pt-4"
        />
        <div className="border-b border-navy-50 p-4">
          <SearchInput value={list.q} onChange={list.setQ} placeholder={t('bookings.search')} className="max-w-sm" />
        </div>
        <DataTable
          rows={rows}
          loading={query.isPending}
          fetching={query.isFetching && !query.isPending}
          total={query.data?.total ?? 0}
          page={list.page}
          pageSize={list.pageSize}
          onPageChange={list.setPage}
          onPageSizeChange={list.setPageSize}
          sort={list.sort}
          onSortChange={list.setSort}
          columns={columns}
          rowKey={(b) => b.id}
          rowHref={(b) => PARTNER_PATHS.booking(b.id)}
          empty={<EmptyState icon={faCalendarCheck} title={list.q ? t('common:states.noResults') : t('bookings.empty')} />}
        />
      </Card>
    </>
  )
}
