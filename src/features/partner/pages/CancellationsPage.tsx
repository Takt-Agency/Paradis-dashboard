import { faBan, faCircleCheck, faClockRotateLeft, faCloudShowersHeavy, faCoins } from '@fortawesome/free-solid-svg-icons'
import { useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/components/ui/Badge'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { DataTable, type Column } from '@/components/ui/DataTable'
import { EmptyState } from '@/components/ui/EmptyState'
import { PageHeader } from '@/components/ui/PageHeader'
import { QueryState } from '@/components/ui/QueryState'
import { StatCard, StatGrid } from '@/components/ui/StatCard'
import { RULES } from '@/domain/rules'
import type { PartnerCancellation } from '@/domain/types'
import { cn } from '@/lib/cn'
import { formatAmount, formatDate, formatNumber } from '@/lib/format'
import { CancellationMeter } from '../components/CancellationMeter'
import { usePartnerAccess } from '../hooks/usePartnerAccess'
import { fetchMyCancellations } from '../services/bookings'

// Annulations et avertissements : compteur sur 12 mois glissants, historique, règle (CDC §10.5)
export function CancellationsPage() {
  const { t } = useTranslation('partner')
  const { user, readOnly } = usePartnerAccess()
  const query = useQuery({ queryKey: ['partner', 'cancellations', user.id], queryFn: () => fetchMyCancellations(user.id) })

  const windowStart = new Date()
  windowStart.setMonth(windowStart.getMonth() - RULES.partnerCancellationWindowMonths)

  // Compteur sur la période glissante, pénalités dues, force majeure et historique complet
  const stats = useMemo(() => {
    const data = query.data
    if (!data) return undefined
    const start = new Date()
    start.setMonth(start.getMonth() - data.windowMonths)
    const inWindow = data.items.filter((c) => new Date(c.at) >= start)
    return {
      count: data.count,
      tolerance: data.tolerance,
      remaining: Math.max(0, data.tolerance - data.count),
      penalties: inWindow.filter((c) => !c.penaltyWaived).reduce((s, c) => s + c.penalty, 0),
      forceMajeure: data.items.filter((c) => c.forceMajeure).length,
      total: data.items.length,
      outOfWindow: data.items.length - inWindow.length,
    }
  }, [query.data])
  const months = query.data?.windowMonths ?? RULES.partnerCancellationWindowMonths

  const columns: Column<PartnerCancellation>[] = [
    { key: 'at', header: t('cancellations.columns.date'), sortValue: (c) => c.at, cell: (c) => formatDate(c.at) },
    { key: 'booking', header: t('cancellations.columns.booking'), cell: (c) => <span className="font-semibold text-navy-700">{c.bookingReference}</span> },
    { key: 'reason', header: t('cancellations.columns.reason'), cell: (c) => c.reason, hideBelow: 'md', className: 'max-w-xs' },
    {
      key: 'penalty',
      header: t('cancellations.columns.penalty'),
      align: 'right',
      cell: (c) => <span className={cn(c.penaltyWaived && 'text-navy-300 line-through')}>{formatAmount(c.penalty)}</span>,
    },
    {
      key: 'flags',
      header: t('cancellations.columns.flags'),
      hideBelow: 'sm',
      cell: (c) => (
        <div className="flex flex-wrap gap-1.5">
          {c.forceMajeure && <Badge tone="info">{t('cancellations.forceMajeure')}</Badge>}
          {c.penaltyWaived && <Badge tone="success">{t('cancellations.penaltyWaived')}</Badge>}
          {new Date(c.at) < windowStart && <Badge tone="neutral">{t('cancellations.outOfWindow')}</Badge>}
          {!c.forceMajeure && !c.penaltyWaived && new Date(c.at) >= windowStart && <Badge tone="warning">{t('cancellations.counted')}</Badge>}
        </div>
      ),
    },
  ]

  return (
    <>
      <PageHeader title={t('cancellations.title')} subtitle={t('cancellations.subtitle')} />
      <StatGrid>
        <StatCard
          label={t('cancellations.stats.counter', { months })}
          value={stats ? `${formatNumber(stats.count)} / ${formatNumber(stats.tolerance)}` : '—'}
          icon={faBan}
          hint={stats ? (readOnly || stats.count > stats.tolerance ? t('cancellations.blockedHint') : t('cancellations.remaining', { count: stats.remaining })) : undefined}
          tone={!stats ? 'default' : readOnly || stats.count > stats.tolerance ? 'danger' : stats.count > 0 && stats.count >= stats.tolerance ? 'warning' : 'default'}
          accent="navy"
        />
        <StatCard
          label={t('cancellations.stats.penalties')}
          value={stats ? formatAmount(stats.penalties) : '—'}
          icon={faCoins}
          hint={t('cancellations.stats.penaltiesHint', { months })}
          tone={stats?.penalties ? 'warning' : 'default'}
          accent="amber"
        />
        <StatCard
          label={t('cancellations.stats.forceMajeure')}
          value={stats ? formatNumber(stats.forceMajeure) : '—'}
          icon={faCloudShowersHeavy}
          hint={t('cancellations.stats.forceMajeureHint')}
          accent="turquoise"
        />
        <StatCard
          label={t('cancellations.stats.total')}
          value={stats ? formatNumber(stats.total) : '—'}
          icon={faClockRotateLeft}
          hint={stats?.outOfWindow ? t('cancellations.stats.totalHint', { count: stats.outOfWindow }) : undefined}
          accent="brand"
        />
      </StatGrid>
      <QueryState query={query}>
        {(data) => (
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
            <div className="space-y-6">
              <Card>
                <CardHeader title={t('dashboard.cancellations.title')} subtitle={t('dashboard.cancellations.subtitle')} />
                <CardBody>
                  <CancellationMeter count={data.count} tolerance={data.tolerance} blocked={readOnly} />
                </CardBody>
              </Card>
              <Card>
                <CardHeader title={t('cancellations.rule.title')} />
                <CardBody>
                  <ul className="space-y-3 text-sm text-navy-600">
                    {(['window', 'deadline', 'penalty', 'block', 'forceMajeure'] as const).map((k) => (
                      <li key={k} className="flex gap-2.5">
                        <span aria-hidden className="mt-1.5 size-1.5 shrink-0 rounded-full bg-brand-500" />
                        {t(`cancellations.rule.${k}`, {
                          months: data.windowMonths,
                          tolerance: data.tolerance,
                          next: data.tolerance + 1,
                          hours: RULES.cancellationLimitHours,
                        })}
                      </li>
                    ))}
                  </ul>
                </CardBody>
              </Card>
            </div>
            <Card className="xl:col-span-2">
              <CardHeader title={t('cancellations.history')} />
              <div className="mt-4">
                <DataTable
                  rows={data.items}
                  columns={columns}
                  rowKey={(c) => c.id}
                  empty={<EmptyState icon={data.items.length ? faBan : faCircleCheck} title={t('cancellations.empty')} />}
                />
              </div>
            </Card>
          </div>
        )}
      </QueryState>
    </>
  )
}
