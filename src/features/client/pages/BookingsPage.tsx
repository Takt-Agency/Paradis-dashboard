import { faCalendarXmark } from '@fortawesome/free-regular-svg-icons'
import { faCalendarCheck, faClockRotateLeft, faSuitcaseRolling, faTicket } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useQuery } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router-dom'
import { useCurrentUser } from '@/auth/AuthProvider'
import { FilterSelect } from '@/components/forms/inputs'
import { buttonClass } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/EmptyState'
import { PageHeader } from '@/components/ui/PageHeader'
import { QueryState } from '@/components/ui/QueryState'
import { Skeleton } from '@/components/ui/Skeleton'
import { StatCard, StatGrid } from '@/components/ui/StatCard'
import { Tabs } from '@/components/ui/Tabs'
import type { BookingStatus } from '@/domain/types'
import { SITE_URL } from '@/lib/env'
import { formatAmount, formatDate, formatNumber } from '@/lib/format'
import { BookingCard } from '../components/BookingCard'
import { bookingTab, nightsBetween, type BookingTab } from '../lib/booking'
import { CLIENT_PATHS } from '../nav'
import { fetchMyBookings } from '../services/bookings'
import { clientKeys } from '../services/keys'

const TABS: BookingTab[] = ['upcoming', 'past', 'cancelled']

// Mes réservations de séjours (CDC §13.3) — les billets d'événements ont leur propre page
export function BookingsPage() {
  const { t } = useTranslation('client')
  const user = useCurrentUser()
  const [params, setParams] = useSearchParams()
  const tab = (TABS.includes(params.get('onglet') as BookingTab) ? params.get('onglet') : 'upcoming') as BookingTab
  const [status, setStatus] = useState<'' | BookingStatus>('')
  const query = useQuery({ queryKey: clientKeys.bookings(user.id), queryFn: () => fetchMyBookings(user.id) })

  // Total + répartition par onglet (à venir / passées / annulées), sur toutes les réservations
  const stats = useMemo(() => {
    if (!query.data) return null
    const now = new Date()
    const byTab = (k: BookingTab) => query.data.filter((b) => bookingTab(b, now) === k)
    const upcoming = byTab('upcoming')
    const past = byTab('past')
    const cancelled = byTab('cancelled')
    const paid = query.data.filter((b) => b.paymentStatus === 'paid' || b.paymentStatus === 'partiallyRefunded')
    return {
      total: query.data.length,
      spent: paid.reduce((s, b) => s + b.total - (b.refund?.amount ?? 0), 0),
      upcoming: upcoming.length,
      nextArrival: upcoming.reduce<string | undefined>((min, b) => (!min || b.checkIn < min ? b.checkIn : min), undefined),
      awaitingPayment: upcoming.filter((b) => b.paymentStatus === 'pending').length,
      past: past.length,
      pastNights: past.reduce((s, b) => s + nightsBetween(b.checkIn, b.checkOut), 0),
      cancelled: cancelled.length,
      refunded: cancelled.reduce((s, b) => s + (b.refund?.amount ?? 0), 0),
    }
  }, [query.data])

  const changeTab = (next: BookingTab) => {
    setStatus('')
    setParams(next === 'upcoming' ? {} : { onglet: next }, { replace: true })
  }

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
          hint={
            stats &&
            (stats.awaitingPayment
              ? t('bookings.stats.awaitingPayment', { count: stats.awaitingPayment })
              : stats.nextArrival
                ? t('bookings.stats.nextArrival', { date: formatDate(stats.nextArrival) })
                : t('bookings.stats.noUpcoming'))
          }
          to={CLIENT_PATHS.bookings}
          tone={stats?.awaitingPayment ? 'warning' : 'default'}
          accent="turquoise"
        />
        <StatCard
          label={t('bookings.stats.past')}
          value={stats ? formatNumber(stats.past) : '—'}
          icon={faClockRotateLeft}
          hint={stats && t('bookings.stats.nights', { count: stats.pastNights })}
          to={`${CLIENT_PATHS.bookings}?onglet=past`}
          accent="amber"
        />
        <StatCard
          label={t('bookings.stats.cancelled')}
          value={stats ? formatNumber(stats.cancelled) : '—'}
          icon={faCalendarXmark}
          hint={stats?.refunded ? t('bookings.stats.refunded', { amount: formatAmount(stats.refunded) }) : undefined}
          to={`${CLIENT_PATHS.bookings}?onglet=cancelled`}
          accent="brand"
        />
      </StatGrid>

      <QueryState
        query={query}
        skeleton={
          <div className="space-y-4">
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-44 w-full rounded-2xl" />
            <Skeleton className="h-44 w-full rounded-2xl" />
          </div>
        }
      >
        {(bookings) => {
          const now = new Date()
          const inTab = bookings.filter((b) => bookingTab(b, now) === tab).sort((a, b) => a.checkIn.localeCompare(b.checkIn))
          // Les séjours passés et annulés : du plus récent au plus ancien
          if (tab !== 'upcoming') inTab.reverse()
          const statuses = [...new Set(inTab.map((b) => b.status))]
          const visible = status ? inTab.filter((b) => b.status === status) : inTab
          return (
            <>
              <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                <Tabs
                  items={TABS.map((k) => ({ key: k, label: t(`bookings.tabs.${k}`), count: bookings.filter((b) => bookingTab(b, now) === k).length }))}
                  value={tab}
                  onChange={changeTab}
                  className="flex-1"
                />
                {statuses.length > 1 && (
                  <FilterSelect
                    label={t('bookings.statusFilter')}
                    value={status}
                    onChange={(e) => setStatus(e.target.value as BookingStatus | '')}
                    options={[{ value: '', label: t('bookings.allStatuses') }, ...statuses.map((s) => ({ value: s, label: t(`common:status.booking.${s}`) }))]}
                  />
                )}
              </div>

              {visible.length === 0 ? (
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
                <ul className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                  {visible.map((b) => (
                    <li key={b.id}>
                      <BookingCard booking={b} />
                    </li>
                  ))}
                </ul>
              )}

              <p className="mt-6 flex items-center gap-2 text-sm text-navy-400">
                <FontAwesomeIcon icon={faTicket} />
                {t('bookings.ticketsHint')}{' '}
                <Link to={CLIENT_PATHS.tickets} className="font-semibold text-turquoise-600 hover:underline">
                  {t('nav.tickets')}
                </Link>
              </p>
            </>
          )
        }}
      </QueryState>
    </>
  )
}
