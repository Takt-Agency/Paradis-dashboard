import { faCalendarXmark } from '@fortawesome/free-regular-svg-icons'
import { faCalendarCheck, faClockRotateLeft, faSuitcaseRolling, faTicket } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { useCurrentUser } from '@/auth/AuthProvider'
import { FilterSelect } from '@/components/forms/inputs'
import { buttonClass } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { ListFooter } from '@/components/ui/DataTable'
import { EmptyState } from '@/components/ui/EmptyState'
import { PageHeader } from '@/components/ui/PageHeader'
import { QueryState } from '@/components/ui/QueryState'
import { Skeleton } from '@/components/ui/Skeleton'
import { StatCard, StatGrid } from '@/components/ui/StatCard'
import { Tabs } from '@/components/ui/Tabs'
import type { BookingStatus } from '@/domain/types'
import { useListParams } from '@/hooks/useListParams'
import { cn } from '@/lib/cn'
import { SITE_URL } from '@/lib/env'
import { formatAmount, formatNumber } from '@/lib/format'
import { BookingCard } from '../components/BookingCard'
import { CLIENT_PATHS } from '../nav'
import { fetchMyBookingsPage, fetchMyBookingsSummary, type BookingListTab } from '../services/bookings'
import { clientKeys } from '../services/keys'

const TABS: BookingListTab[] = ['upcoming', 'past', 'cancelled', 'pending']

// Mes réservations de séjours (CDC §13.3) — liste paginée par l'API, onglet et filtres dans l'URL (?onglet=past&status=…&page=2)
export function BookingsPage() {
  const { t } = useTranslation('client')
  const user = useCurrentUser()
  const list = useListParams({ filters: { onglet: 'upcoming', status: '' }, pageSize: 10 })
  const tab = (TABS.includes(list.filters.onglet as BookingListTab) ? list.filters.onglet : 'upcoming') as BookingListTab
  const status = list.filters.status as '' | BookingStatus
  // L'URL garde « onglet » (lien partagé depuis l'accueil) ; l'API attend « tab »
  const apiParams = { ...list.params, onglet: undefined, tab }
  const query = useQuery({
    queryKey: [...clientKeys.bookings(user.id), 'page', apiParams],
    queryFn: () => fetchMyBookingsPage(user.id, apiParams),
    placeholderData: keepPreviousData,
  })
  const summary = useQuery({ queryKey: [...clientKeys.bookings(user.id), 'summary'], queryFn: () => fetchMyBookingsSummary(user.id) })
  const stats = summary.data
  const counts: Record<BookingListTab, number | undefined> = {
    upcoming: stats?.upcoming,
    past: stats?.completed,
    cancelled: stats ? stats.cancelled + (stats.byStatus.expired ?? 0) : undefined,
    pending: stats?.pending,
  }
  // L'onglet « en attente de paiement » n'apparaît que s'il a quelque chose à montrer
  const tabs = TABS.filter((k) => k !== 'pending' || tab === 'pending' || (counts.pending ?? 0) > 0)
  const statuses = Object.keys(stats?.byStatus ?? {}) as BookingStatus[]

  const changeTab = (next: BookingListTab) => list.setFilters({ onglet: next, status: '' })

  return (
    <>
      <PageHeader title={t('bookings.title')} subtitle={t('bookings.subtitle')} />
      <StatGrid>
        <StatCard
          label={t('bookings.stats.total')}
          value={stats ? formatNumber(stats.total) : '—'}
          icon={faSuitcaseRolling}
          hint={stats && t('bookings.stats.totalHint', { amount: formatAmount(stats.spent) })}
          accent="navy"
        />
        <StatCard
          label={t('bookings.stats.upcoming')}
          value={stats ? formatNumber(stats.upcoming) : '—'}
          icon={faCalendarCheck}
          hint={stats && (stats.pending ? t('bookings.stats.awaitingPayment', { count: stats.pending }) : stats.upcoming ? undefined : t('bookings.stats.noUpcoming'))}
          to={CLIENT_PATHS.bookings}
          tone={stats?.pending ? 'warning' : 'default'}
          accent="turquoise"
        />
        <StatCard
          label={t('bookings.stats.past')}
          value={stats ? formatNumber(stats.completed) : '—'}
          icon={faClockRotateLeft}
          to={`${CLIENT_PATHS.bookings}?onglet=past`}
          accent="amber"
        />
        <StatCard
          label={t('bookings.stats.cancelled')}
          value={stats ? formatNumber(stats.cancelled) : '—'}
          icon={faCalendarXmark}
          to={`${CLIENT_PATHS.bookings}?onglet=cancelled`}
          accent="brand"
        />
      </StatGrid>

      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <Tabs items={tabs.map((k) => ({ key: k, label: t(`bookings.tabs.${k}`), count: counts[k] }))} value={tab} onChange={changeTab} className="flex-1" />
        {statuses.length > 1 && (
          <FilterSelect
            label={t('bookings.statusFilter')}
            value={status}
            onChange={(e) => list.setFilter('status', e.target.value)}
            options={[{ value: '', label: t('bookings.allStatuses') }, ...statuses.map((s) => ({ value: s, label: t(`common:status.booking.${s}`) }))]}
          />
        )}
      </div>

      <QueryState
        query={query}
        skeleton={
          <div className="space-y-4">
            <Skeleton className="h-44 w-full rounded-2xl" />
            <Skeleton className="h-44 w-full rounded-2xl" />
          </div>
        }
      >
        {(page) => (
          <>
            {page.items.length === 0 ? (
              <Card>
                <EmptyState
                  icon={faCalendarXmark}
                  title={t(`bookings.empty.${tab}`)}
                  description={tab === 'upcoming' ? t('bookings.empty.upcomingBody') : undefined}
                  action={
                    tab === 'upcoming' && (
                      <a href={`${SITE_URL}/hebergements`} className={buttonClass({})}>
                        {t('home.shortcuts.book')}
                      </a>
                    )
                  }
                />
              </Card>
            ) : (
              <>
                <ul className={cn('grid grid-cols-1 gap-4 transition-opacity xl:grid-cols-2', query.isFetching && 'opacity-60')} aria-busy={query.isFetching || undefined}>
                  {page.items.map((b) => (
                    <li key={b.id}>
                      <BookingCard booking={b} />
                    </li>
                  ))}
                </ul>
                <ListFooter className="mt-5" total={page.total} page={list.page} pageSize={list.pageSize} onPageChange={list.setPage} onPageSizeChange={list.setPageSize} count={page.items.length} />
              </>
            )}

            <p className="mt-6 flex items-center gap-2 text-sm text-navy-400">
              <FontAwesomeIcon icon={faTicket} />
              {t('bookings.ticketsHint')}{' '}
              <Link to={CLIENT_PATHS.tickets} className="font-semibold text-turquoise-600 hover:underline">
                {t('nav.tickets')}
              </Link>
            </p>
          </>
        )}
      </QueryState>
    </>
  )
}
