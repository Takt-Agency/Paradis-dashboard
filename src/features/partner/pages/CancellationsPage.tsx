import { faBan, faCircleCheck } from '@fortawesome/free-solid-svg-icons'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/components/ui/Badge'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { DataTable, type Column } from '@/components/ui/DataTable'
import { EmptyState } from '@/components/ui/EmptyState'
import { PageHeader } from '@/components/ui/PageHeader'
import { QueryState } from '@/components/ui/QueryState'
import { RULES } from '@/domain/rules'
import type { PartnerCancellation } from '@/domain/types'
import { cn } from '@/lib/cn'
import { formatAmount, formatDate } from '@/lib/format'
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
