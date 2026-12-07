import type { IconDefinition } from '@fortawesome/fontawesome-svg-core'
import { faBell, faCalendarCheck, faCreditCard, faHeart, faMessage } from '@fortawesome/free-regular-svg-icons'
import { faArrowRight, faBed, faFileSignature, faHouseChimney, faLifeRing, faLocationDot, faReply, faTicket, faHouseChimneyUser } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { useCurrentUser } from '@/auth/AuthProvider'
import { Badge, StatusBadge } from '@/components/ui/Badge'
import { Button, buttonClass } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/EmptyState'
import { PageHeader } from '@/components/ui/PageHeader'
import { Skeleton } from '@/components/ui/Skeleton'
import { cn } from '@/lib/cn'
import { SITE_URL } from '@/lib/env'
import { formatAmount, formatDate, formatDateRange, formatRelative } from '@/lib/format'
import { fetchNotifications } from '@/services/notifications'
import { Countdown } from '../components/Countdown'
import { Cover } from '../components/Cover'
import { bookingTab, nightsBetween } from '../lib/booking'
import { useNow } from '../lib/useNow'
import { CLIENT_PATHS } from '../nav'
import { fetchMyBookings } from '../services/bookings'
import { fetchMyClaims } from '../services/claims'
import { clientKeys, notificationsKey } from '../services/keys'
import { canSign, fetchMyRentals } from '../services/rentals'

type PendingAction = { key: string; icon: IconDefinition; title: string; body: ReactNode; to: string; cta: string; urgent?: boolean }

// Accueil de l'Espace Client (CDC §13.1) : prochain séjour, actions en attente, raccourcis, notifications
export function HomePage() {
  const { t } = useTranslation('client')
  const user = useCurrentUser()
  const now = useNow(30_000)
  const bookings = useQuery({ queryKey: clientKeys.bookings(user.id), queryFn: () => fetchMyBookings(user.id) })
  const rentals = useQuery({ queryKey: clientKeys.rentals(user.id), queryFn: () => fetchMyRentals(user.id) })
  const claims = useQuery({ queryKey: clientKeys.claims(user.id), queryFn: () => fetchMyClaims(user.id) })
  const notifications = useQuery({ queryKey: notificationsKey(user.id), queryFn: () => fetchNotifications(user.id) })

  const next = bookings.data
    ?.filter((b) => bookingTab(b, now) === 'upcoming' && new Date(b.checkIn) > now)
    .sort((a, b) => a.checkIn.localeCompare(b.checkIn))[0]
  const loadingActions = bookings.isPending || rentals.isPending || claims.isPending

  const actions: PendingAction[] = [
    ...(bookings.data ?? [])
      .filter((b) => b.paymentStatus === 'pending' && b.status === 'pending')
      .map((b) => ({
        key: `pay-${b.id}`,
        icon: faCreditCard,
        title: t('home.actions.paymentPending', { reference: b.reference }),
        body: `${b.establishmentName} · ${formatAmount(b.total)}`,
        to: CLIENT_PATHS.booking(b.id),
        cta: t('home.actions.pay'),
        urgent: true,
      })),
    ...(rentals.data?.leases ?? []).filter(canSign).map((l) => ({
      key: `sign-${l.id}`,
      icon: faFileSignature,
      title: t('home.actions.contractToSign', { number: l.number }),
      body: l.listingTitle,
      to: `${CLIENT_PATHS.lease(l.id)}?signer=1`,
      cta: t('home.actions.sign'),
    })),
    ...(rentals.data?.rents ?? [])
      .filter((r) => r.status === 'due' || r.status === 'late')
      .map((r) => ({
        key: `rent-${r.id}`,
        icon: faHouseChimney,
        title: t(r.status === 'late' ? 'home.actions.rentLate' : 'home.actions.rentDue', { amount: formatAmount(r.amount + r.serviceFee) }),
        body: t('home.actions.rentDueBody', { date: formatDate(r.dueDate) }),
        to: `${CLIENT_PATHS.lease(r.leaseId)}?payer=${r.id}`,
        cta: t('home.actions.pay'),
        urgent: r.status === 'late',
      })),
    ...(claims.data ?? [])
      .filter((c) => c.unreadReply)
      .map((c) => ({
        key: `claim-${c.id}`,
        icon: faReply,
        title: t('home.actions.supportReply', { number: c.number }),
        body: c.subject,
        to: CLIENT_PATHS.claim(c.id),
        cta: t('home.actions.read'),
      })),
  ]

  const shortcuts = [
    { href: `${SITE_URL}/hebergements`, icon: faBed, label: t('home.shortcuts.book'), external: true },
    { to: CLIENT_PATHS.tickets, icon: faTicket, label: t('home.shortcuts.tickets') },
    { to: CLIENT_PATHS.newClaim, icon: faLifeRing, label: t('home.shortcuts.claim') },
    { to: CLIENT_PATHS.messages, icon: faMessage, label: t('home.shortcuts.assistant') },
    { to: CLIENT_PATHS.payments, icon: faCreditCard, label: t('home.shortcuts.payments') },
    { to: CLIENT_PATHS.favorites, icon: faHeart, label: t('home.shortcuts.favorites') },
  ]

  return (
    <>
      <PageHeader icon={faHouseChimneyUser} title={t('home.title', { name: user.firstName })} subtitle={t('home.subtitle')} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {/* Prochain séjour */}
          {bookings.isPending ? (
            <Skeleton className="h-72 w-full rounded-2xl" />
          ) : next ? (
            <Link
              to={CLIENT_PATHS.booking(next.id)}
              className="group relative block min-h-72 overflow-hidden rounded-2xl bg-navy-700 text-white"
              aria-label={t('home.next.open', { name: next.establishmentName })}
            >
              <Cover src={next.coverUrl} className="absolute inset-0 size-full transition-transform duration-500 group-hover:scale-105" />
              <div className="absolute inset-0 bg-gradient-to-t from-navy-900/90 via-navy-900/50 to-navy-900/10" />
              <div className="relative flex min-h-72 flex-col justify-end gap-4 p-5 sm:p-7">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="brand" className="bg-white/90">{t('home.next.label')}</Badge>
                  <StatusBadge family="booking" status={next.status} className="bg-white/90" />
                </div>
                <div>
                  <h2 className="font-display text-2xl font-bold sm:text-3xl">{next.establishmentName}</h2>
                  <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-white/85">
                    <span>
                      <FontAwesomeIcon icon={faLocationDot} className="mr-1.5 text-xs" />
                      {next.establishmentCity}
                    </span>
                    <span>
                      <FontAwesomeIcon icon={faCalendarCheck} className="mr-1.5 text-xs" />
                      {formatDateRange(next.checkIn, next.checkOut)} · {t('common.nights', { count: nightsBetween(next.checkIn, next.checkOut) })}
                    </span>
                    <span>{t('common:domain.guests', { count: next.guests })}</span>
                  </p>
                </div>
                <div className="flex flex-wrap items-end justify-between gap-4">
                  <div>
                    <p className="mb-2 text-xs font-semibold tracking-wide text-white/75 uppercase">{t('home.next.countdown')}</p>
                    <Countdown target={next.checkIn} now={now} variant="blocks" />
                  </div>
                  <span className={buttonClass({ variant: 'primary', className: 'pointer-events-none' })}>
                    {t('home.next.cta')}
                    <FontAwesomeIcon icon={faArrowRight} className="text-[0.85em]" />
                  </span>
                </div>
              </div>
            </Link>
          ) : (
            <Card>
              <EmptyState
                icon={faCalendarCheck}
                title={t('home.next.emptyTitle')}
                description={t('home.next.emptyBody')}
                action={
                  <a href={`${SITE_URL}/hebergements`} className={buttonClass({})}>
                    {t('home.shortcuts.book')}
                  </a>
                }
              />
            </Card>
          )}

          {/* Actions en attente */}
          <Card>
            <CardHeader title={t('home.actions.title')} subtitle={t('home.actions.subtitle')} />
            <CardBody className="pt-4">
              {loadingActions ? (
                <div className="space-y-3">
                  <Skeleton className="h-16 w-full" />
                  <Skeleton className="h-16 w-full" />
                </div>
              ) : actions.length === 0 ? (
                <p className="rounded-xl bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700">{t('home.actions.none')}</p>
              ) : (
                <ul className="divide-y divide-navy-50">
                  {actions.map((a) => (
                    <li key={a.key} className="flex flex-wrap items-center gap-3 py-3 first:pt-0 last:pb-0 sm:flex-nowrap">
                      <span className={cn('grid size-11 shrink-0 place-items-center rounded-xl', a.urgent ? 'bg-brand-50 text-brand-600' : 'bg-navy-50 text-navy-600')}>
                        <FontAwesomeIcon icon={a.icon} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-navy-700">{a.title}</p>
                        <p className="truncate text-sm text-navy-400">{a.body}</p>
                      </div>
                      <Button to={a.to} size="sm" variant={a.urgent ? 'primary' : 'outline'} className="max-sm:w-full">
                        {a.cta}
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </CardBody>
          </Card>
        </div>

        <div className="space-y-6">
          {/* Raccourcis */}
          <Card>
            <CardHeader title={t('home.shortcuts.title')} />
            <CardBody className="grid grid-cols-2 gap-2 pt-4 sm:grid-cols-3 lg:grid-cols-2">
              {shortcuts.map((s) => {
                const content = (
                  <>
                    <span className="grid size-10 place-items-center rounded-xl bg-white text-brand-500 shadow-sm">
                      <FontAwesomeIcon icon={s.icon} />
                    </span>
                    <span className="text-sm leading-tight font-semibold text-navy-700">{s.label}</span>
                  </>
                )
                const cls = 'flex flex-col items-start gap-3 rounded-2xl bg-mist-blue p-4 transition-colors hover:bg-navy-50'
                return s.external ? (
                  <a key={s.label} href={s.href} className={cls}>
                    {content}
                  </a>
                ) : (
                  <Link key={s.label} to={s.to!} className={cls}>
                    {content}
                  </Link>
                )
              })}
            </CardBody>
          </Card>

          {/* Dernières notifications */}
          <Card>
            <CardHeader
              title={t('home.notifications')}
              action={
                <Link to={CLIENT_PATHS.notifications} className="text-sm font-semibold text-turquoise-600 hover:underline">
                  {t('common:actions.seeAll')}
                </Link>
              }
            />
            <CardBody className="pt-3">
              {notifications.isPending ? (
                <Skeleton className="h-32 w-full" />
              ) : (notifications.data ?? []).length === 0 ? (
                <p className="py-6 text-center text-sm text-navy-400">{t('common:notifications.empty')}</p>
              ) : (
                <ul className="space-y-1">
                  {notifications.data!.slice(0, 4).map((n) => (
                    <li key={n.id}>
                      <Link to={n.to ?? CLIENT_PATHS.notifications} className="-mx-2 flex gap-3 rounded-xl px-2 py-2.5 hover:bg-navy-50">
                        <span className={cn('mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg text-sm', n.read ? 'bg-navy-50 text-navy-300' : 'bg-brand-50 text-brand-500')}>
                          <FontAwesomeIcon icon={faBell} />
                        </span>
                        <span className="min-w-0">
                          <span className={cn('block truncate text-sm', n.read ? 'text-navy-600' : 'font-semibold text-navy-700')}>{n.title}</span>
                          <span className="block text-xs text-navy-400">{formatRelative(n.at)}</span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </CardBody>
          </Card>
        </div>
      </div>
    </>
  )
}
