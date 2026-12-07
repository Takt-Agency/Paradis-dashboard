import { faCalendarCheck, faCircleCheck, faCoins, faTicket, faHouseCircleExclamation, faMoneyBillTrendUp, faPlaneArrival, faPlaneDeparture, faChartSimple } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { hasActivity } from '@/auth/permissions'
import { Badge, StatusBadge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/EmptyState'
import { PageHeader } from '@/components/ui/PageHeader'
import { ProgressBar } from '@/components/ui/ProgressBar'
import { QueryState } from '@/components/ui/QueryState'
import { Skeleton } from '@/components/ui/Skeleton'
import { StatCard } from '@/components/ui/StatCard'
import { cn } from '@/lib/cn'
import { formatAmount, formatDate, formatDateTime, formatPercent, formatRelative } from '@/lib/format'
import { CancellationMeter } from '../components/CancellationMeter'
import { PeriodSelector } from '../components/PeriodSelector'
import { RevenueChart } from '../components/RevenueChart'
import { usePartnerAccess } from '../hooks/usePartnerAccess'
import { PARTNER_PATHS } from '../nav'
import { fetchPartnerStats } from '../services/stats'
import type { PeriodKey, TodoItem } from '../types'

const TODO_TONE: Record<TodoItem['kind'], 'danger' | 'info' | 'warning' | 'brand'> = { review: 'danger', visit: 'info', application: 'warning', claim: 'brand' }

// Tableau de bord partenaire : indicateurs selon les activités (CDC §15.1)
export function DashboardPage() {
  const { t } = useTranslation('partner')
  const { user, readOnly } = usePartnerAccess()
  const [period, setPeriod] = useState<PeriodKey>('30d')
  const query = useQuery({ queryKey: ['partner', 'stats', user.id, period], queryFn: () => fetchPartnerStats(user.id, period), placeholderData: (prev) => prev })
  const host = hasActivity(user, 'host')
  const organizer = hasActivity(user, 'organizer')
  const landlord = hasActivity(user, 'landlord')
  const periodLabel = t(`common:period.${period}`)

  return (
    <>
      <PageHeader
        icon={faChartSimple}
        title={t('dashboard.title', { name: user.firstName })}
        subtitle={user.partner?.companyName}
        actions={<PeriodSelector value={period} onChange={setPeriod} />}
      />
      <QueryState
        query={query}
        skeleton={
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {Array.from({ length: 4 }, (_, i) => (
              <Skeleton key={i} className="h-32" />
            ))}
          </div>
        }
      >
        {(s) => (
          <div className="space-y-6">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {host && (
                <StatCard
                  label={t('dashboard.stats.bookings', { period: periodLabel })}
                  value={s.bookings.total}
                  icon={faCalendarCheck}
                  hint={t('dashboard.stats.bookingsHint', { modified: s.bookings.modified, cancelled: s.bookings.cancelled })}
                  to={PARTNER_PATHS.bookings}
                />
              )}
              <StatCard
                label={t('dashboard.stats.revenue', { period: periodLabel })}
                value={formatAmount(s.revenue.net)}
                icon={faMoneyBillTrendUp}
                hint={
                  s.revenue.nextPayout
                    ? t('dashboard.stats.nextPayout', { amount: formatAmount(s.revenue.nextPayout.amount), date: formatDate(s.revenue.nextPayout.at) })
                    : t('dashboard.stats.noNextPayout')
                }
                to={PARTNER_PATHS.payouts}
              />
              {landlord && (
                <>
                  <StatCard label={t('dashboard.stats.rentsCollected', { period: periodLabel })} value={formatAmount(s.rents.collected)} icon={faCoins} to={PARTNER_PATHS.leases} />
                  <StatCard
                    label={t('dashboard.stats.rentsUnpaid')}
                    value={formatAmount(s.rents.unpaid)}
                    icon={faHouseCircleExclamation}
                    tone={s.rents.unpaidCount > 0 ? 'danger' : 'default'}
                    hint={t('dashboard.stats.rentsUnpaidHint', { count: s.rents.unpaidCount })}
                    to={PARTNER_PATHS.leases}
                  />
                </>
              )}
              {!landlord && organizer && (
                <StatCard
                  label={t('dashboard.stats.ticketsSold')}
                  value={s.events.reduce((n, e) => n + e.sold, 0)}
                  icon={faTicket}
                  hint={t('dashboard.stats.ticketsSoldHint', { count: s.events.length })}
                  to={PARTNER_PATHS.events}
                />
              )}
            </div>

            <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
              <div className="space-y-6 xl:col-span-2">
                <Card>
                  <CardHeader title={t('dashboard.revenueChart.title')} subtitle={t('dashboard.revenueChart.subtitle')} />
                  <CardBody>
                    <RevenueChart data={s.revenueByMonth} />
                  </CardBody>
                </Card>

                {host && (
                  <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                    <Card>
                      <CardHeader title={t('dashboard.movements.title')} subtitle={t('dashboard.movements.subtitle')} />
                      <CardBody>
                        {s.movements.length === 0 ? (
                          <p className="text-sm text-navy-400">{t('dashboard.movements.empty')}</p>
                        ) : (
                          <ul className="divide-y divide-navy-50">
                            {s.movements.map((m) => (
                              <li key={`${m.bookingId}-${m.kind}`}>
                                <Link to={PARTNER_PATHS.booking(m.bookingId)} className="-mx-2 flex items-center gap-3 rounded-xl px-2 py-2.5 hover:bg-mist-blue">
                                  <span
                                    className={cn(
                                      'grid size-9 shrink-0 place-items-center rounded-xl',
                                      m.kind === 'arrival' ? 'bg-emerald-50 text-emerald-600' : 'bg-navy-50 text-navy-500',
                                    )}
                                  >
                                    <FontAwesomeIcon icon={m.kind === 'arrival' ? faPlaneArrival : faPlaneDeparture} />
                                  </span>
                                  <span className="min-w-0 flex-1">
                                    <span className="block truncate text-sm font-semibold text-navy-700">
                                      {t(`dashboard.movements.${m.kind}`)} · {m.clientName}
                                    </span>
                                    <span className="block truncate text-xs text-navy-400">
                                      {m.establishmentName} · {t('common:domain.guests', { count: m.guests })}
                                    </span>
                                  </span>
                                  <span className="shrink-0 text-right text-xs font-medium text-navy-500">{formatDateTime(m.at)}</span>
                                </Link>
                              </li>
                            ))}
                          </ul>
                        )}
                      </CardBody>
                    </Card>

                    <Card>
                      <CardHeader title={t('dashboard.occupancy.title')} subtitle={t('dashboard.occupancy.subtitle')} />
                      <CardBody className="space-y-4">
                        {s.occupancy.length === 0 ? (
                          <p className="text-sm text-navy-400">{t('dashboard.occupancy.empty')}</p>
                        ) : (
                          s.occupancy.map((o) => (
                            <div key={o.establishmentId}>
                              <div className="mb-1.5 flex items-center justify-between gap-3 text-sm">
                                <span className="truncate font-medium text-navy-700">{o.name}</span>
                                <span className="font-semibold text-navy-600">{formatPercent(o.rate)}</span>
                              </div>
                              <ProgressBar value={o.rate * 100} max={100} tone="navy" label={o.name} />
                            </div>
                          ))
                        )}
                      </CardBody>
                    </Card>
                  </div>
                )}

                {organizer && (
                  <Card>
                    <CardHeader
                      title={t('dashboard.events.title')}
                      action={
                        <Button size="sm" variant="ghost" to={PARTNER_PATHS.events}>
                          {t('common:actions.seeAll')}
                        </Button>
                      }
                    />
                    <CardBody className="space-y-4">
                      {s.events.length === 0 ? (
                        <p className="text-sm text-navy-400">{t('dashboard.events.empty')}</p>
                      ) : (
                        s.events.map((e) => (
                          <Link key={e.eventId} to={PARTNER_PATHS.event(e.eventId)} className="-mx-2 block rounded-xl px-2 py-1.5 hover:bg-mist-blue">
                            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-sm">
                              <span className="flex min-w-0 items-center gap-2">
                                <span className="truncate font-semibold text-navy-700">{e.title}</span>
                                <StatusBadge family="event" status={e.status} />
                              </span>
                              <span className="text-navy-500">{t('dashboard.events.sold', { sold: e.sold, capacity: e.capacity })}</span>
                            </div>
                            <ProgressBar value={e.sold} max={e.capacity} tone={e.sold >= e.capacity ? 'brand' : 'navy'} label={e.title} />
                            <p className="mt-1 text-xs text-navy-400">{formatDate(e.startAt)}</p>
                          </Link>
                        ))
                      )}
                    </CardBody>
                  </Card>
                )}
              </div>

              <div className="space-y-6">
                {host && (
                  <Card>
                    <CardHeader
                      title={t('dashboard.cancellations.title')}
                      subtitle={t('dashboard.cancellations.subtitle')}
                      action={
                        <Button size="sm" variant="ghost" to={PARTNER_PATHS.cancellations}>
                          {t('common:actions.details')}
                        </Button>
                      }
                    />
                    <CardBody>
                      <CancellationMeter count={s.cancellations.count} tolerance={s.cancellations.tolerance} blocked={readOnly} />
                    </CardBody>
                  </Card>
                )}

                <Card>
                  <CardHeader title={t('dashboard.todo.title')} />
                  <CardBody className="pt-3">
                    {s.todo.length === 0 ? (
                      <EmptyState icon={faCircleCheck} title={t('dashboard.todo.empty')} className="py-6" />
                    ) : (
                      <ul className="divide-y divide-navy-50">
                        {s.todo.map((item) => (
                          <li key={`${item.kind}-${item.id}`}>
                            <Link to={item.to} className="-mx-2 block rounded-xl px-2 py-3 hover:bg-mist-blue">
                              <Badge tone={TODO_TONE[item.kind]}>{t(`dashboard.todo.kinds.${item.kind}`)}</Badge>
                              <p className="mt-1.5 text-sm font-semibold text-navy-700">{item.label}</p>
                              {item.note && <p className="mt-0.5 text-sm text-red-700">{item.note}</p>}
                              {item.at && <p className="mt-0.5 text-xs text-navy-400">{formatRelative(item.at)}</p>}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    )}
                  </CardBody>
                </Card>
              </div>
            </div>
          </div>
        )}
      </QueryState>
    </>
  )
}
