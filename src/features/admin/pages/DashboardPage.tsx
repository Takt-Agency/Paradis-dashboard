import { faBuilding } from '@fortawesome/free-regular-svg-icons'
import {
  faArrowRightArrowLeft,
  faBan,
  faCalendarCheck,
  faChartLine,
  faCoins,
  faFaceSmile,
  faFileSignature,
  faGaugeHigh,
  faHandshake,
  faHouse,
  faHourglassHalf,
  faLayerGroup,
  faLifeRing,
  faMoneyBillTransfer,
  faMoneyBillWave,
  faPenToSquare,
  faReceipt,
  faRobot,
  faRotateLeft,
  faShieldHalved,
  faStopwatch,
  faTicket,
  faTriangleExclamation,
  faUserClock,
  faUserLock,
  faUsers,
  faWallet,
  faCommentDots,
  faCircleCheck,
  faChartSimple,
  faCalendarDays,
  faFileExcel,
} from '@fortawesome/free-solid-svg-icons'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useCurrentUser } from '@/auth/AuthProvider'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { PageHeader } from '@/components/ui/PageHeader'
import { QueryState } from '@/components/ui/QueryState'
import { Skeleton } from '@/components/ui/Skeleton'
import { useToast } from '@/components/ui/Toast'
import { formatAmount, formatDate, formatNumber, formatPercent } from '@/lib/format'
import { DashboardPeriodPicker } from '../components/dashboard/DashboardPeriodPicker'
import { PERIODS } from '../components/dashboard/PeriodSelect'
import { StatSection } from '../components/dashboard/StatSection'
import { TrendChart, TrendLegend } from '../components/dashboard/TrendChart'
import { ValidationQueue, type QueueGroup } from '../components/dashboard/ValidationQueue'
import { ADMIN_QK, useCan, useUrlFilters } from '../hooks'
import { ADMIN_PATHS } from '../nav'
import { exportAdminStats, fetchAdminStats, isValidRange, statsParams, type AdminStats, type StatsQuery } from '../services/stats'
import type { StatsPeriod } from '../types'

const P = ADMIN_PATHS

// Tableau de bord du back-office (CDC §16.1) : chaque bloc dépend des permissions du rôle
export function DashboardPage() {
  const { t } = useTranslation('admin')
  const user = useCurrentUser()
  const toast = useToast()
  const { filters, setFilters } = useUrlFilters({ period: '30d', from: '', to: '' })
  const custom = filters.period === 'custom'
  const period = (PERIODS.includes(filters.period as StatsPeriod) ? filters.period : '30d') as StatsPeriod
  const rangeOk = custom && isValidRange(filters.from, filters.to)
  // Plage personnalisée incomplète ou invalide : la dernière requête valide reste affichée
  const statsQuery: StatsQuery = rangeOk ? { period: 'custom', from: filters.from, to: filters.to } : { period }
  const query = useQuery({
    queryKey: [ADMIN_QK, 'stats', statsParams(statsQuery)],
    queryFn: () => fetchAdminStats(statsQuery),
    placeholderData: keepPreviousData,
    enabled: !custom || rangeOk,
  })
  const [exporting, setExporting] = useState(false)
  const exportXlsx = async () => {
    setExporting(true)
    try {
      await exportAdminStats(statsQuery)
    } catch {
      toast.error(t('dashboard.exportError'))
    } finally {
      setExporting(false)
    }
  }
  const rangeError = custom && filters.from && filters.to && !rangeOk ? t('dashboard.rangeInvalid') : undefined

  return (
    <>
      <PageHeader
        icon={faChartSimple}
        title={t('dashboard.title')}
        subtitle={t('dashboard.subtitle', { name: user.firstName })}
        actions={
          <div className="flex flex-wrap items-start justify-end gap-2">
            <DashboardPeriodPicker
              value={{ period: custom ? 'custom' : period, from: filters.from, to: filters.to }}
              onChange={(v) => setFilters({ period: v.period, from: v.from, to: v.to })}
              error={rangeError}
            />
            <Button variant="outline" icon={faFileExcel} loading={exporting} disabled={custom && !rangeOk} onClick={exportXlsx}>
              {t('dashboard.exportXlsx')}
            </Button>
          </div>
        }
        meta={query.data && t('dashboard.range', { from: formatDate(query.data.range?.from ?? query.data.from), to: formatDate(query.data.range?.to ?? query.data.to) })}
      />
      {custom && !rangeOk && !query.data ? (
        <Alert tone="info">{t('dashboard.rangeHint')}</Alert>
      ) : (
        <QueryState query={query} skeleton={<DashboardSkeleton />}>
          {(stats) => <DashboardContent stats={stats} />}
        </QueryState>
      )}
    </>
  )
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-72 w-full rounded-2xl" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 8 }, (_, i) => (
          <Skeleton key={i} className="h-32 rounded-2xl" />
        ))}
      </div>
    </div>
  )
}

function DashboardContent({ stats }: { stats: AdminStats }) {
  const { t } = useTranslation('admin')
  const can = useCan()
  const { catalog, activity, finance, reliability, support, assistant, agency, queue } = stats
  const hours = (v: number) => t('dashboard.hoursValue', { value: formatNumber(Math.round(v)) })

  const candidates: (QueueGroup | false)[] = [
    can('partners', 'validate') && {
      key: 'partners', label: t('dashboard.queue.partners'), icon: faHouse, items: queue.partners,
      href: (i) => P.partner(i.id), listHref: `${P.partners}?status=pending`,
    },
    can('catalog', 'validate') && {
      key: 'establishments', label: t('dashboard.queue.establishments'), icon: faBuilding, items: queue.establishments,
      href: (i) => P.establishment(i.id), listHref: `${P.establishments}?status=pending`,
    },
    can('catalog', 'validate') && {
      key: 'events', label: t('dashboard.queue.events'), icon: faCalendarDays, items: queue.events,
      href: () => `${P.events}?status=pending`, listHref: `${P.events}?status=pending`,
    },
    can('rentals', 'validate') && {
      key: 'listings', label: t('dashboard.queue.listings'), icon: faFileSignature, items: queue.listings,
      href: () => `${P.rentals}?tab=listings&status=pending`, listHref: `${P.rentals}?tab=listings&status=pending`,
    },
  ]
  const queueGroups = candidates.filter((g): g is QueueGroup => Boolean(g))

  const showChart = can('bookings') || can('payments')

  return (
    <div className="space-y-8">
      {(showChart || queueGroups.length > 0) && (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-5">
          {showChart && (
            <Card className={queueGroups.length > 0 ? 'xl:col-span-3' : 'xl:col-span-5'}>
              <CardHeader
                icon={faChartLine}
                title={t('dashboard.chart.title')}
                subtitle={t(stats.granularity === 'month' ? 'dashboard.chart.byMonth' : 'dashboard.chart.byDay')}
                action={<TrendLegend />}
              />
              <CardBody>
                <TrendChart data={stats.series} granularity={stats.granularity} />
              </CardBody>
            </Card>
          )}
          {queueGroups.length > 0 && (
            <div className={showChart ? 'xl:col-span-2' : 'xl:col-span-5'}>
              <ValidationQueue groups={queueGroups} />
            </div>
          )}
        </div>
      )}

      <StatSection
        title={t('dashboard.blocks.catalog')}
        icon={faLayerGroup}
        items={[
          { key: 'users', label: t('dashboard.cards.users'), value: formatNumber(catalog.users), icon: faUsers, trend: catalog.usersTrend, to: P.users, visible: can('users') },
          { key: 'pActive', label: t('dashboard.cards.partnersActive'), value: formatNumber(catalog.partnersActive), icon: faHandshake, to: `${P.partners}?status=active`, visible: can('partners') },
          {
            key: 'pPending', label: t('dashboard.cards.partnersPending'), value: formatNumber(catalog.partnersPending), icon: faUserClock,
            to: `${P.partners}?status=pending`, tone: catalog.partnersPending ? 'warning' : 'default', visible: can('partners'),
          },
          {
            key: 'pBlocked', label: t('dashboard.cards.partnersBlocked'), value: formatNumber(catalog.partnersBlocked), icon: faUserLock,
            to: `${P.partners}?status=blocked`, tone: catalog.partnersBlocked ? 'danger' : 'default', visible: can('partners'),
          },
          { key: 'est', label: t('dashboard.cards.establishments'), value: formatNumber(catalog.establishments), icon: faBuilding, to: P.establishments, visible: can('catalog') },
          { key: 'events', label: t('dashboard.cards.events'), value: formatNumber(catalog.events), icon: faTicket, to: P.events, visible: can('catalog') },
          { key: 'listings', label: t('dashboard.cards.listings'), value: formatNumber(catalog.listings), icon: faHouse, to: `${P.rentals}?tab=listings`, visible: can('rentals') },
        ]}
      />

      {can('bookings') && (
        <StatSection
          title={t('dashboard.blocks.activity')}
          icon={faChartLine}
          items={[
            { key: 'bookings', label: t('dashboard.cards.bookings'), value: formatNumber(activity.bookings.value), metric: activity.bookings, icon: faCalendarCheck, to: P.bookings },
            {
              key: 'mods', label: t('dashboard.cards.modifications'), value: formatNumber(activity.modifications.value), metric: activity.modifications,
              icon: faPenToSquare, to: `${P.bookings}?status=modified`,
            },
            {
              key: 'cClient', label: t('dashboard.cards.cancellationsClient'), value: formatNumber(activity.cancellationsClient.value), metric: activity.cancellationsClient,
              deltaInverted: true, icon: faBan, to: `${P.bookings}?origin=client`,
            },
            {
              key: 'cPartner', label: t('dashboard.cards.cancellationsPartner'), value: formatNumber(activity.cancellationsPartner.value), metric: activity.cancellationsPartner,
              deltaInverted: true, icon: faBan, to: `${P.bookings}?origin=partner`, tone: activity.cancellationsPartner.value ? 'warning' : 'default',
            },
            {
              key: 'cAdmin', label: t('dashboard.cards.cancellationsAdmin'), value: formatNumber(activity.cancellationsAdmin.value), metric: activity.cancellationsAdmin,
              deltaInverted: true, icon: faShieldHalved, to: `${P.bookings}?origin=admin`,
            },
            { key: 'tickets', label: t('dashboard.cards.ticketsSold'), value: formatNumber(activity.ticketsSold.value), metric: activity.ticketsSold, icon: faTicket, to: P.events, visible: can('catalog') },
          ]}
        />
      )}

      {can('payments') && (
        <StatSection
          title={t('dashboard.blocks.finance')}
          icon={faCoins}
          items={[
            { key: 'collected', label: t('dashboard.cards.collected'), value: formatAmount(finance.collected.value), metric: finance.collected, icon: faMoneyBillWave, to: `${P.payments}?tab=payments` },
            { key: 'payouts', label: t('dashboard.cards.payouts'), value: formatAmount(finance.payouts.value), metric: finance.payouts, icon: faMoneyBillTransfer, to: `${P.payments}?tab=payouts` },
            {
              key: 'refunds', label: t('dashboard.cards.refunds'), value: formatAmount(finance.refunds.value), metric: finance.refunds, deltaInverted: true,
              icon: faRotateLeft, to: `${P.payments}?tab=refunds`,
            },
            { key: 'fees', label: t('dashboard.cards.serviceFees'), value: formatAmount(finance.serviceFees.value), metric: finance.serviceFees, icon: faReceipt, to: `${P.payments}?tab=payments` },
            {
              key: 'approval', label: t('dashboard.cards.pendingApproval'), value: formatNumber(finance.pendingApproval.count), icon: faHourglassHalf,
              hint: formatAmount(finance.pendingApproval.amount), to: `${P.payments}?tab=payouts&approval=pending`, tone: finance.pendingApproval.count ? 'warning' : 'default',
            },
          ]}
        />
      )}

      {can('penalties') && (
        <StatSection
          title={t('dashboard.blocks.reliability')}
          icon={faGaugeHigh}
          items={[
            {
              key: 'penalties', label: t('dashboard.cards.penalties'), value: formatNumber(reliability.penalties.value), metric: reliability.penalties, deltaInverted: true,
              icon: faTriangleExclamation, to: `${P.penalties}?tab=cancellations`,
            },
            {
              key: 'blocked', label: t('dashboard.cards.blockedPartners'), value: formatNumber(reliability.blockedPartners), icon: faUserLock,
              to: `${P.penalties}?tab=blocks`, tone: reliability.blockedPartners ? 'danger' : 'default',
            },
            {
              key: 'threshold', label: t('dashboard.cards.atThreshold'), value: formatNumber(reliability.atThreshold), icon: faBan,
              hint: t('dashboard.cards.atThresholdHint'), to: `${P.partners}?risk=threshold`, tone: reliability.atThreshold ? 'warning' : 'default',
            },
          ]}
        />
      )}

      {can('claims') && (
        <StatSection
          title={t('dashboard.blocks.support')}
          icon={faLifeRing}
          items={[
            { key: 'open', label: t('dashboard.cards.openClaims'), value: formatNumber(support.openClaims), icon: faLifeRing, to: P.claims },
            {
              key: 'firstResponse', label: t('dashboard.cards.firstResponse'), value: hours(support.avgFirstResponseHours.value), metric: support.avgFirstResponseHours,
              deltaInverted: true, icon: faStopwatch, to: P.claims,
            },
            {
              key: 'overdue', label: t('dashboard.cards.overdue48h'), value: formatNumber(support.overdue48h.value), metric: support.overdue48h, deltaInverted: true,
              icon: faTriangleExclamation, to: `${P.claims}?overdue=1`, tone: support.overdue48h.value ? 'danger' : 'default',
            },
          ]}
        />
      )}

      {can('assistant') && (
        <StatSection
          title={t('dashboard.blocks.assistant')}
          icon={faRobot}
          items={[
            {
              key: 'conv', label: t('dashboard.cards.conversations'), value: formatNumber(assistant.conversations.value), metric: assistant.conversations,
              icon: faCommentDots, to: `${P.assistant}?tab=conversations`,
            },
            {
              key: 'aiRate', label: t('dashboard.cards.aiResolution'), value: formatPercent(assistant.aiResolutionRate.value), metric: assistant.aiResolutionRate,
              icon: faCircleCheck, to: `${P.assistant}?tab=insights`,
            },
            {
              key: 'transfers', label: t('dashboard.cards.transfers'), value: formatNumber(assistant.transfers.value), metric: assistant.transfers, deltaInverted: true,
              icon: faArrowRightArrowLeft, to: `${P.assistant}?tab=conversations&transferred=1`,
            },
            {
              key: 'satisfaction', label: t('dashboard.cards.satisfaction'),
              value: t('dashboard.outOf5', { value: formatNumber(Math.round(assistant.satisfaction.value * 10) / 10) }), metric: assistant.satisfaction,
              icon: faFaceSmile, to: `${P.assistant}?tab=insights`,
            },
          ]}
        />
      )}

      {can('rentals') && (
        <StatSection
          title={t('dashboard.blocks.agency')}
          icon={faFileSignature}
          items={[
            {
              key: 'rents', label: t('dashboard.cards.rentsCollected'), value: formatAmount(agency.rentsCollected.value), metric: agency.rentsCollected,
              icon: faWallet, to: `${P.rentals}?tab=rents&status=paid`,
            },
            {
              key: 'unpaid', label: t('dashboard.cards.unpaid'), value: formatNumber(agency.unpaidCount), hint: formatAmount(agency.unpaidAmount), icon: faTriangleExclamation,
              to: `${P.rentals}?tab=rents&status=late`, tone: agency.unpaidCount ? 'danger' : 'default',
            },
            {
              key: 'toSign', label: t('dashboard.cards.leasesToSign'), value: formatNumber(agency.leasesToSign), icon: faFileSignature,
              to: `${P.rentals}?tab=leases&status=toSign`, tone: agency.leasesToSign ? 'warning' : 'default',
            },
          ]}
        />
      )}
    </div>
  )
}
