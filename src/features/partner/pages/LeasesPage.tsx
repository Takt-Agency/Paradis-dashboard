import { faBell, faCalendarXmark, faFileContract, faFilePdf, faFileSignature, faTriangleExclamation } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useMutation, useQuery } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert } from '@/components/ui/Alert'
import { Badge, StatusBadge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { DescriptionList } from '@/components/ui/DescriptionList'
import { EmptyState } from '@/components/ui/EmptyState'
import { PageHeader } from '@/components/ui/PageHeader'
import { QueryState } from '@/components/ui/QueryState'
import { StatCard, StatGrid } from '@/components/ui/StatCard'
import { useToast } from '@/components/ui/Toast'
import { cn } from '@/lib/cn'
import { formatAmount, formatDate, formatNumber } from '@/lib/format'
import { AccessHint } from '../components/AccessHint'
import { usePartnerAccess } from '../hooks/usePartnerAccess'
import { formatMonth } from '../lib/dates'
import { errorMessage } from '../lib/errors'
import { fetchMyLeases, remindRent } from '../services/rentals'
import type { InventoryStatus, LeaseWithSchedule } from '../types'

/** Fenêtre « fin de bail proche » */
const ENDING_SOON_DAYS = 60

const INVENTORY_TONE: Record<InventoryStatus, 'success' | 'info' | 'warning'> = { done: 'success', scheduled: 'info', toSchedule: 'warning' }

// Contrats du bailleur, échéanciers et impayés (CDC §12.4, §15.4)
export function LeasesPage() {
  const { t } = useTranslation('partner')
  const { user, editHint } = usePartnerAccess()
  const query = useQuery({ queryKey: ['partner', 'leases', user.id], queryFn: () => fetchMyLeases(user.id) })
  const [now] = useState(() => new Date().toISOString())

  // Synthèse des baux : actifs, signatures en attente, impayés et échéances de fin
  const stats = useMemo(() => {
    const leases = query.data
    if (!leases) return undefined
    const soon = new Date(Date.parse(now) + ENDING_SOON_DAYS * 24 * 3600 * 1000).toISOString()
    const active = leases.filter((l) => l.status === 'active')
    const late = leases.flatMap((l) => l.rents.filter((r) => r.effectiveStatus === 'late'))
    return {
      total: leases.length,
      active: active.length,
      monthly: active.reduce((s, l) => s + l.rent + l.charges, 0),
      toSign: leases.filter((l) => (l.status === 'draft' || l.status === 'active') && (l.signatureStatus === 'toSign' || l.signatureStatus === 'partiallySigned')).length,
      late: late.length,
      lateAmount: late.reduce((s, r) => s + r.amount, 0),
      ending: active.filter((l) => l.endDate >= now && l.endDate <= soon).length,
    }
  }, [query.data, now])

  return (
    <>
      <PageHeader title={t('leases.title')} subtitle={t('leases.subtitle')} />
      <StatGrid>
        <StatCard
          label={t('leases.stats.total')}
          value={stats ? formatNumber(stats.total) : '—'}
          icon={faFileContract}
          hint={stats ? t('leases.stats.totalHint', { active: stats.active, amount: formatAmount(stats.monthly) }) : undefined}
          accent="navy"
        />
        <StatCard
          label={t('leases.stats.toSign')}
          value={stats ? formatNumber(stats.toSign) : '—'}
          icon={faFileSignature}
          hint={t('leases.stats.toSignHint')}
          tone={stats?.toSign ? 'warning' : 'default'}
          accent="turquoise"
        />
        <StatCard
          label={t('leases.stats.late')}
          value={stats ? formatAmount(stats.lateAmount) : '—'}
          icon={faTriangleExclamation}
          hint={stats ? t('leases.stats.lateHint', { count: stats.late }) : undefined}
          tone={stats?.late ? 'danger' : 'default'}
          accent="brand"
        />
        <StatCard
          label={t('leases.stats.ending')}
          value={stats ? formatNumber(stats.ending) : '—'}
          icon={faCalendarXmark}
          hint={t('leases.stats.endingHint', { days: ENDING_SOON_DAYS })}
          tone={stats?.ending ? 'warning' : 'default'}
          accent="amber"
        />
      </StatGrid>
      <AccessHint className="mb-4">{editHint}</AccessHint>
      <QueryState query={query}>
        {(leases) => {
          const late = leases.flatMap((l) => l.rents.filter((r) => r.effectiveStatus === 'late'))
          return leases.length === 0 ? (
            <Card>
              <EmptyState icon={faFileContract} title={t('leases.empty')} />
            </Card>
          ) : (
            <div className="space-y-6">
              {late.length > 0 && (
                <Alert tone="danger" title={t('leases.unpaidTitle', { count: late.length })}>
                  {t('leases.unpaidBody', { amount: formatAmount(late.reduce((s, r) => s + r.amount, 0)) })}
                </Alert>
              )}
              {leases.map((l) => (
                <LeaseCard key={l.id} lease={l} />
              ))}
            </div>
          )
        }}
      </QueryState>
    </>
  )
}

function LeaseCard({ lease: l }: { lease: LeaseWithSchedule }) {
  const { t } = useTranslation('partner')
  const toast = useToast()
  const { user, canEdit } = usePartnerAccess()
  const remind = useMutation({
    mutationFn: (rentId: string) => remindRent(user.id, rentId),
    onSuccess: () => toast.success(t('leases.reminded', { name: l.tenantName })),
    onError: (err) => toast.error(errorMessage(t, err)),
  })

  return (
    <Card>
      <CardHeader
        title={l.number}
        subtitle={`${l.listingTitle} · ${l.tenantName}`}
        action={
          <div className="flex flex-wrap justify-end gap-2">
            <StatusBadge family="signature" status={l.signatureStatus} />
            <StatusBadge family="lease" status={l.status} />
          </div>
        }
      />
      <CardBody className="space-y-6">
        <DescriptionList
          columns={3}
          items={[
            { label: t('leases.period'), value: `${formatDate(l.startDate)} → ${formatDate(l.endDate)}` },
            { label: t('leases.rent'), value: `${formatAmount(l.rent)} + ${formatAmount(l.charges)}` },
            { label: t('leases.deposit'), value: formatAmount(l.deposit) },
            {
              label: t('leases.inventory.entry'),
              value: <Badge tone={INVENTORY_TONE[l.inventory.entry]}>{t(`leases.inventory.status.${l.inventory.entry}`)}</Badge>,
            },
            {
              label: t('leases.inventory.exit'),
              value: <Badge tone={INVENTORY_TONE[l.inventory.exit]}>{t(`leases.inventory.status.${l.inventory.exit}`)}</Badge>,
            },
            {
              label: t('leases.document'),
              value: l.documentUrl ? (
                <a href={l.documentUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 text-turquoise-600 hover:underline">
                  <FontAwesomeIcon icon={faFilePdf} />
                  {t('leases.openDocument')}
                </a>
              ) : (
                '—'
              ),
            },
          ]}
        />

        <div>
          <h3 className="mb-2 text-sm font-semibold text-navy-700">{t('leases.schedule')}</h3>
          {l.rents.length === 0 ? (
            <p className="text-sm text-navy-400">{t('leases.noSchedule')}</p>
          ) : (
            <div className="overflow-x-auto rounded-2xl ring-1 ring-navy-100">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-navy-100 bg-surface text-left text-xs tracking-wide text-navy-400 uppercase">
                    <th scope="col" className="px-4 py-2.5 font-semibold">{t('leases.columns.period')}</th>
                    <th scope="col" className="hidden px-4 py-2.5 font-semibold sm:table-cell">{t('leases.columns.dueDate')}</th>
                    <th scope="col" className="px-4 py-2.5 text-right font-semibold">{t('leases.columns.amount')}</th>
                    <th scope="col" className="px-4 py-2.5 font-semibold">{t('leases.columns.status')}</th>
                    <th scope="col" className="px-4 py-2.5 text-right font-semibold">
                      <span className="sr-only">{t('common:table.actions')}</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {l.rents.map((r) => {
                    const late = r.effectiveStatus === 'late'
                    return (
                      <tr key={r.id} className={cn('border-b border-navy-50 last:border-0', late && 'bg-red-50/70')}>
                        <td className="px-4 py-3 font-medium text-navy-700 capitalize">
                          {late && <FontAwesomeIcon icon={faTriangleExclamation} className="mr-2 text-red-600" />}
                          {formatMonth(`${r.period}-01`, 'MMMM yyyy')}
                        </td>
                        <td className="hidden px-4 py-3 text-navy-500 sm:table-cell">{formatDate(r.dueDate)}</td>
                        <td className="px-4 py-3 text-right font-semibold text-navy-700">{formatAmount(r.amount)}</td>
                        <td className="px-4 py-3">
                          <StatusBadge family="rent" status={r.effectiveStatus} />
                          {r.paidAt && <span className="mt-0.5 block text-xs text-navy-400">{t('leases.paidOn', { date: formatDate(r.paidAt) })}</span>}
                        </td>
                        <td className="px-4 py-3 text-right">
                          {(late || r.effectiveStatus === 'due') && (
                            <Button
                              size="sm"
                              variant={late ? 'danger' : 'outline'}
                              icon={faBell}
                              onClick={() => remind.mutate(r.id)}
                              loading={remind.isPending && remind.variables === r.id}
                              disabled={!canEdit}
                            >
                              {t('leases.remind')}
                            </Button>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </CardBody>
    </Card>
  )
}
