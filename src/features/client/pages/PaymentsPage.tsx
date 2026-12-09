import { faCreditCard } from '@fortawesome/free-regular-svg-icons'
import { faArrowRotateLeft, faHourglassHalf } from '@fortawesome/free-solid-svg-icons'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useCurrentUser } from '@/auth/AuthProvider'
import { StatusBadge } from '@/components/ui/Badge'
import { Card } from '@/components/ui/Card'
import { DataTable } from '@/components/ui/DataTable'
import { EmptyState } from '@/components/ui/EmptyState'
import { PageHeader } from '@/components/ui/PageHeader'
import { StatCard, StatGrid } from '@/components/ui/StatCard'
import { Tabs } from '@/components/ui/Tabs'
import { formatAmount, formatDate } from '@/lib/format'
import { clientKeys } from '../services/keys'
import { fetchMyPayments } from '../services/payments'

// Paiements et remboursements du client (CDC §13.6)
export function PaymentsPage() {
  const { t } = useTranslation('client')
  const user = useCurrentUser()
  const [tab, setTab] = useState<'payments' | 'refunds'>('payments')
  const query = useQuery({ queryKey: clientKeys.payments(user.id), queryFn: () => fetchMyPayments(user.id) })
  const payments = query.data?.payments
  const refunds = query.data?.refunds
  const paidTotal = (payments ?? []).filter((p) => p.status !== 'failed' && p.status !== 'pending').reduce((s, p) => s + p.amount, 0)
  const pendingRefunds = (refunds ?? []).filter((r) => r.status === 'scheduled' || r.status === 'processing').reduce((s, r) => s + r.net, 0)
  const doneRefunds = (refunds ?? []).filter((r) => r.status === 'done').reduce((s, r) => s + r.net, 0)

  return (
    <>
      <PageHeader title={t('payments.title')} subtitle={t('payments.subtitle')} />
      <StatGrid className="xl:grid-cols-3">
        <StatCard label={t('payments.totalPaid')} value={query.data ? formatAmount(paidTotal) : '—'} icon={faCreditCard} accent="navy" />
        <StatCard label={t('payments.refundsPending')} value={query.data ? formatAmount(pendingRefunds) : '—'} icon={faHourglassHalf} tone={pendingRefunds ? 'warning' : 'default'} accent="amber" />
        <StatCard label={t('payments.refundsDone')} value={query.data ? formatAmount(doneRefunds) : '—'} icon={faArrowRotateLeft} accent="turquoise" />
      </StatGrid>
      <Tabs
        className="mb-4"
        value={tab}
        onChange={setTab}
        items={[
          { key: 'payments', label: t('payments.tabs.payments'), count: payments?.length },
          { key: 'refunds', label: t('payments.tabs.refunds'), count: refunds?.length },
        ]}
      />
      <Card>
        {query.isError ? (
          <EmptyState title={t('common:states.error')} />
        ) : tab === 'payments' ? (
          <DataTable
            rows={payments}
            loading={query.isPending}
            rowKey={(p) => p.id}
            empty={<EmptyState icon={faCreditCard} title={t('payments.emptyPayments')} />}
            columns={[
              { key: 'date', header: t('payments.date'), sortValue: (p) => p.createdAt, cell: (p) => <span className="whitespace-nowrap">{formatDate(p.createdAt)}</span> },
              {
                key: 'object',
                header: t('payments.object'),
                cell: (p) => (
                  <span>
                    <span className="block font-medium text-navy-700">{t(`common:domain.paymentKinds.${p.kind}`)}</span>
                    <span className="block text-xs text-navy-400">{p.objectLabel}</span>
                  </span>
                ),
              },
              { key: 'reference', header: t('payments.reference'), hideBelow: 'lg', cell: (p) => <span className="font-mono text-xs">{p.reference}</span> },
              { key: 'method', header: t('payments.method'), hideBelow: 'md', cell: (p) => t(`common:domain.paymentMethods.${p.method}`) },
              { key: 'amount', header: t('payments.amount'), align: 'right', sortValue: (p) => p.amount, cell: (p) => <span className="font-semibold whitespace-nowrap tabular-nums">{formatAmount(p.amount)}</span> },
              { key: 'status', header: t('payments.status'), hideBelow: 'sm', cell: (p) => <StatusBadge family="payment" status={p.status} /> },
            ]}
          />
        ) : (
          <DataTable
            rows={refunds}
            loading={query.isPending}
            rowKey={(r) => r.id}
            empty={<EmptyState icon={faArrowRotateLeft} title={t('payments.emptyRefunds')} />}
            columns={[
              { key: 'date', header: t('payments.date'), sortValue: (r) => r.scheduledAt, cell: (r) => <span className="whitespace-nowrap">{formatDate(r.executedAt ?? r.scheduledAt)}</span> },
              {
                key: 'object',
                header: t('payments.object'),
                cell: (r) => (
                  <span>
                    <span className="block font-medium text-navy-700">{t('common:domain.payoutKinds.refund')}</span>
                    <span className="block text-xs text-navy-400">{r.objectLabel}</span>
                  </span>
                ),
              },
              { key: 'reference', header: t('payments.reference'), hideBelow: 'lg', cell: (r) => <span className="font-mono text-xs">{r.reference}</span> },
              {
                key: 'penalties',
                header: t('payments.penalties'),
                hideBelow: 'md',
                align: 'right',
                cell: (r) => (r.penalties ? <span className="text-red-600 tabular-nums">− {formatAmount(r.penalties)}</span> : '—'),
              },
              { key: 'amount', header: t('payments.refunded'), align: 'right', sortValue: (r) => r.net, cell: (r) => <span className="font-semibold whitespace-nowrap tabular-nums">{formatAmount(r.net)}</span> },
              { key: 'status', header: t('payments.status'), hideBelow: 'sm', cell: (r) => <StatusBadge family="payout" status={r.status} /> },
            ]}
          />
        )}
      </Card>
    </>
  )
}
