import { faCalendarXmark } from '@fortawesome/free-regular-svg-icons'
import { faTicket } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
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
import { Tabs } from '@/components/ui/Tabs'
import type { BookingStatus } from '@/domain/types'
import { SITE_URL } from '@/lib/env'
import { BookingCard } from '../components/BookingCard'
import { bookingTab, type BookingTab } from '../lib/booking'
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

  const changeTab = (next: BookingTab) => {
    setStatus('')
    setParams(next === 'upcoming' ? {} : { onglet: next }, { replace: true })
  }

  return (
    <>
      <PageHeader title={t('bookings.title')} subtitle={t('bookings.subtitle')} />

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
