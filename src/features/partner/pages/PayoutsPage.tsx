import { faBuildingColumns, faClock, faFileCsv, faMinus, faMoneyBillTransfer, faMoneyBillTrendUp } from '@fortawesome/free-solid-svg-icons'
import { useQuery } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { FilterSelect } from '@/components/forms/inputs'
import { Alert } from '@/components/ui/Alert'
import { StatusBadge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { DataTable, type Column } from '@/components/ui/DataTable'
import { EmptyState } from '@/components/ui/EmptyState'
import { PageHeader } from '@/components/ui/PageHeader'
import { StatCard } from '@/components/ui/StatCard'
import type { Payout, PayoutStatus } from '@/domain/types'
import { formatAmount, formatDate } from '@/lib/format'
import { usePartnerAccess } from '../hooks/usePartnerAccess'
import { downloadCsv } from '../lib/csv'
import { dayKey } from '../lib/dates'
import { PARTNER_PATHS } from '../nav'
import { fetchMyPayouts } from '../services/finance'

const STATUSES: PayoutStatus[] = ['scheduled', 'processing', 'done', 'failed']

// Revenus et reversements FlexPay du partenaire (CDC §17)
export function PayoutsPage() {
  const { t } = useTranslation('partner')
  const { user } = usePartnerAccess()
  const [status, setStatus] = useState<PayoutStatus | ''>('')
  const query = useQuery({ queryKey: ['partner', 'payouts', user.id], queryFn: () => fetchMyPayouts(user.id) })
  const rows = useMemo(() => query.data?.filter((p) => !status || p.status === status), [query.data, status])

  const all = query.data ?? []
  const done = all.filter((p) => p.status === 'done')
  const upcoming = all.filter((p) => p.status === 'scheduled' || p.status === 'processing')
  const sum = (list: Payout[], key: 'gross' | 'penalties' | 'net') => list.reduce((s, p) => s + p[key], 0)

  const date = (p: Payout) => p.executedAt ?? p.scheduledAt

  function exportCsv() {
    downloadCsv(
      `releve-reversements-${dayKey(new Date())}.csv`,
      [t('payouts.columns.reference'), t('payouts.columns.kind'), t('payouts.columns.object'), t('payouts.columns.date'), t('payouts.columns.gross'), t('payouts.columns.penalties'), t('payouts.columns.net'), t('payouts.columns.status')],
      (rows ?? []).map((p) => [p.reference, t(`common:domain.payoutKinds.${p.kind}`), p.objectLabel, formatDate(date(p)), p.gross, p.penalties, p.net, t(`common:status.payout.${p.status}`)]),
    )
  }

  const columns: Column<Payout>[] = [
    {
      key: 'reference',
      header: t('payouts.columns.reference'),
      sortValue: (p) => p.reference,
      cell: (p) => (
        <span>
          <span className="block font-semibold text-navy-700">{p.reference}</span>
          <span className="block text-xs text-navy-400">{t(`common:domain.payoutKinds.${p.kind}`)}</span>
        </span>
      ),
    },
    { key: 'object', header: t('payouts.columns.object'), cell: (p) => p.objectLabel, hideBelow: 'md' },
    { key: 'date', header: t('payouts.columns.date'), sortValue: (p) => date(p), cell: (p) => formatDate(date(p)), hideBelow: 'sm' },
    { key: 'gross', header: t('payouts.columns.gross'), sortValue: (p) => p.gross, align: 'right', cell: (p) => formatAmount(p.gross), hideBelow: 'lg' },
    {
      key: 'penalties',
      header: t('payouts.columns.penalties'),
      align: 'right',
      hideBelow: 'lg',
      cell: (p) => (p.penalties ? <span className="text-red-700">− {formatAmount(p.penalties)}</span> : '—'),
    },
    { key: 'net', header: t('payouts.columns.net'), sortValue: (p) => p.net, align: 'right', cell: (p) => <span className="font-semibold text-navy-700">{formatAmount(p.net)}</span> },
    { key: 'status', header: t('payouts.columns.status'), cell: (p) => <StatusBadge family="payout" status={p.status} /> },
  ]

  return (
    <>
      <PageHeader
        title={t('payouts.title')}
        subtitle={user.partner?.payoutMethod ? t('payouts.method', { label: user.partner.payoutMethod.label }) : undefined}
        actions={
          <Button variant="outline" icon={faFileCsv} onClick={exportCsv} disabled={!rows?.length}>
            {t('payouts.export')}
          </Button>
        }
      />
      {!user.partner?.payoutMethod && (
        <Alert
          tone="warning"
          className="mb-6"
          action={
            <Button size="sm" variant="outline" to={PARTNER_PATHS.profile}>
              {t('payouts.addMethod')}
            </Button>
          }
        >
          {t('payouts.noMethod')}
        </Alert>
      )}
      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label={t('payouts.totals.gross')} value={formatAmount(sum(done, 'gross'))} icon={faMoneyBillTrendUp} />
        <StatCard label={t('payouts.totals.penalties')} value={formatAmount(sum(done, 'penalties'))} icon={faMinus} tone={sum(done, 'penalties') ? 'warning' : 'default'} />
        <StatCard label={t('payouts.totals.net')} value={formatAmount(sum(done, 'net'))} icon={faBuildingColumns} />
        <StatCard label={t('payouts.totals.upcoming')} value={formatAmount(sum(upcoming, 'net'))} icon={faClock} hint={t('payouts.totals.upcomingHint', { count: upcoming.length })} />
      </div>
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-navy-50 p-4">
          <FilterSelect
            label={t('payouts.filterStatus')}
            value={status}
            onChange={(e) => setStatus(e.target.value as PayoutStatus | '')}
            options={[{ value: '', label: t('payouts.allStatuses') }, ...STATUSES.map((s) => ({ value: s, label: t(`common:status.payout.${s}`) }))]}
          />
        </div>
        <DataTable rows={rows} loading={query.isPending} columns={columns} rowKey={(p) => p.id} empty={<EmptyState icon={faMoneyBillTransfer} title={t('payouts.empty')} />} />
      </Card>
    </>
  )
}
