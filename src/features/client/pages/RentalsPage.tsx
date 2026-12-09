import { faCalendar } from '@fortawesome/free-regular-svg-icons'
import { faChevronRight, faFileContract, faHouseChimney, faReceipt, faShieldHalved, faWallet } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { useCurrentUser } from '@/auth/AuthProvider'
import { StatusBadge } from '@/components/ui/Badge'
import { Button, buttonClass } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/EmptyState'
import { PageHeader } from '@/components/ui/PageHeader'
import { QueryState } from '@/components/ui/QueryState'
import { Skeleton } from '@/components/ui/Skeleton'
import { StatCard, StatGrid } from '@/components/ui/StatCard'
import { SITE_URL } from '@/lib/env'
import { formatAmount, formatDate, formatDateTime } from '@/lib/format'
import { ContractButton, formatPeriod, RentSchedule, SignButton, useDownloadReceipt, useLeaseActions } from '../components/RentalBlocks'
import { CLIENT_PATHS } from '../nav'
import { clientKeys } from '../services/keys'
import { canSign, fetchMyRentals } from '../services/rentals'

// Mes locations longue durée (CDC §13.4) : candidatures, contrats, échéancier, quittances, dépôt de garantie
export function RentalsPage() {
  const { t } = useTranslation('client')
  const user = useCurrentUser()
  const query = useQuery({ queryKey: clientKeys.rentals(user.id), queryFn: () => fetchMyRentals(user.id) })
  const { openSign, openPay, modals } = useLeaseActions()
  const downloadReceipt = useDownloadReceipt()

  return (
    <>
      <PageHeader title={t('rentals.title')} subtitle={t('rentals.subtitle')} />
      <QueryState
        query={query}
        skeleton={
          <div className="space-y-4">
            <Skeleton className="h-28 w-full rounded-2xl" />
            <Skeleton className="h-64 w-full rounded-2xl" />
          </div>
        }
      >
        {({ applications, leases, rents, receipts }) => {
          if (applications.length === 0 && leases.length === 0) {
            return (
              <Card>
                <EmptyState
                  icon={faHouseChimney}
                  title={t('rentals.emptyTitle')}
                  description={t('rentals.emptyBody')}
                  action={
                    <a href={`${SITE_URL}/locations-longue-duree`} className={buttonClass({})}>
                      {t('rentals.browse')}
                    </a>
                  }
                />
              </Card>
            )
          }
          const active = leases.find((l) => l.status === 'active')
          const nextRent = rents.find((r) => r.status !== 'paid')
          const deposits = leases.filter((l) => l.deposit > 0)
          return (
            <div className="space-y-6">
              {active && (
                <StatGrid className="mb-0 xl:grid-cols-3">
                  <StatCard label={t('rentals.monthly')} value={formatAmount(active.rent + active.charges)} icon={faHouseChimney} hint={active.listingTitle} accent="navy" />
                  <StatCard
                    label={t('rentals.nextDue')}
                    value={nextRent ? formatAmount(nextRent.amount + nextRent.serviceFee) : '—'}
                    icon={faCalendar}
                    accent="turquoise"
                    tone={nextRent?.status === 'due' || nextRent?.status === 'late' ? 'warning' : 'default'}
                    hint={nextRent ? t('rentals.dueOn', { date: formatDate(nextRent.dueDate) }) : undefined}
                  />
                  <StatCard label={t('rentals.deposit')} value={formatAmount(active.deposit)} icon={faShieldHalved} hint={t('rentals.depositHeld')} accent="brand" />
                </StatGrid>
              )}

              <Card>
                <CardHeader title={t('rentals.contracts')} />
                <CardBody className="pt-4">
                  {leases.length === 0 ? (
                    <p className="text-sm text-navy-400">{t('rentals.noContracts')}</p>
                  ) : (
                    <ul className="divide-y divide-navy-50">
                      {leases.map((l) => (
                        <li key={l.id} className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center">
                          <span className="hidden size-11 shrink-0 place-items-center rounded-xl bg-navy-50 text-navy-600 sm:grid">
                            <FontAwesomeIcon icon={faFileContract} />
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-semibold tracking-wide text-navy-400 uppercase">{l.number}</p>
                            <Link to={CLIENT_PATHS.lease(l.id)} className="font-semibold text-navy-700 hover:underline">
                              {l.listingTitle}
                            </Link>
                            <p className="text-sm text-navy-400">
                              {formatDate(l.startDate)} – {formatDate(l.endDate)} · {t('rentals.perMonth', { amount: formatAmount(l.rent + l.charges) })}
                            </p>
                            {l.termination && <p className="mt-0.5 text-sm font-medium text-amber-700">{t('rentals.termination.short', { date: formatDate(l.termination.effectiveDate) })}</p>}
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <StatusBadge family="signature" status={l.signatureStatus} />
                            <StatusBadge family="lease" status={l.status} />
                          </div>
                          <div className="flex flex-wrap gap-2">
                            {canSign(l) && <SignButton lease={l} onSign={openSign} />}
                            {l.signatureStatus !== 'toSign' && <ContractButton lease={l} />}
                            <Button to={CLIENT_PATHS.lease(l.id)} size="sm" variant="outline" iconRight={faChevronRight}>
                              {t('common:actions.view')}
                            </Button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </CardBody>
              </Card>

              <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
                <Card className="xl:col-span-2">
                  <CardHeader title={t('rentals.schedule')} subtitle={t('rentals.scheduleSubtitle')} />
                  <CardBody className="px-0 pt-3 sm:px-0">
                    <RentSchedule rents={rents} leases={leases} onPay={openPay} onReceipt={downloadReceipt} receipts={receipts} />
                  </CardBody>
                </Card>

                <Card>
                  <CardHeader title={t('rentals.receipts')} />
                  <CardBody className="pt-3">
                    {receipts.length === 0 ? (
                      <p className="text-sm text-navy-400">{t('rentals.noReceipts')}</p>
                    ) : (
                      <ul className="space-y-1">
                        {receipts.map((r) => (
                          <li key={r.id}>
                            <button type="button" onClick={() => downloadReceipt(r)} className="-mx-2 flex w-[calc(100%+1rem)] items-center gap-3 rounded-xl px-2 py-2.5 text-left hover:bg-navy-50">
                              <FontAwesomeIcon icon={faReceipt} className="text-navy-300" />
                              <span className="min-w-0 flex-1">
                                <span className="block text-sm font-semibold text-navy-700 capitalize">{formatPeriod(r.period)}</span>
                                <span className="block text-xs text-navy-400">
                                  {r.leaseNumber} · {formatAmount(r.amount)}
                                </span>
                              </span>
                              <span className="text-xs font-semibold text-turquoise-600">{t('common:actions.download')}</span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </CardBody>
                </Card>
              </div>

              <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
                <Card>
                  <CardHeader title={t('rentals.applications')} />
                  <CardBody className="pt-4">
                    {applications.length === 0 ? (
                      <p className="text-sm text-navy-400">{t('rentals.noApplications')}</p>
                    ) : (
                      <ul className="divide-y divide-navy-50">
                        {applications.map((a) => (
                          <li key={a.id} className="flex flex-wrap items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
                            <div className="min-w-0">
                              <p className="font-semibold text-navy-700">{a.listingTitle}</p>
                              <p className="text-sm text-navy-400">
                                {t('rentals.appliedOn', { date: formatDate(a.createdAt) })} · {t('rentals.documents', { count: a.documents.length })}
                              </p>
                              {a.visitAt && <p className="mt-0.5 text-sm text-navy-500">{t('rentals.visitAt', { date: formatDateTime(a.visitAt) })}</p>}
                            </div>
                            <StatusBadge family="application" status={a.status} />
                          </li>
                        ))}
                      </ul>
                    )}
                  </CardBody>
                </Card>

                <Card>
                  <CardHeader title={t('rentals.deposit')} />
                  <CardBody className="pt-4">
                    {deposits.length === 0 ? (
                      <p className="text-sm text-navy-400">{t('rentals.noDeposit')}</p>
                    ) : (
                      <ul className="space-y-3">
                        {deposits.map((l) => (
                          <li key={l.id} className="flex items-start gap-3 rounded-xl bg-mist-blue p-4">
                            <FontAwesomeIcon icon={faWallet} className="mt-1 text-navy-400" />
                            <div className="text-sm">
                              <p className="font-display text-lg font-bold text-navy-700">{formatAmount(l.deposit)}</p>
                              <p className="text-navy-500">{l.number} · {l.listingTitle}</p>
                              <p className="mt-1 text-navy-400">{t('rentals.depositReturn', { date: formatDate(l.endDate) })}</p>
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </CardBody>
                </Card>
              </div>
            </div>
          )
        }}
      </QueryState>
      {modals}
    </>
  )
}
