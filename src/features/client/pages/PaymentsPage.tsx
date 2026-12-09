import { faCreditCard } from '@fortawesome/free-regular-svg-icons'
import { faArrowRotateLeft, faHourglassHalf } from '@fortawesome/free-solid-svg-icons'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { useCurrentUser } from '@/auth/AuthProvider'
import { FilterSelect } from '@/components/forms/inputs'
import { StatusBadge } from '@/components/ui/Badge'
import { Card } from '@/components/ui/Card'
import { DataTable } from '@/components/ui/DataTable'
import { EmptyState } from '@/components/ui/EmptyState'
import { PageHeader } from '@/components/ui/PageHeader'
import { StatCard, StatGrid } from '@/components/ui/StatCard'
import { Tabs } from '@/components/ui/Tabs'
import { STATUS_TONES } from '@/domain/statuses'
import { useListParams } from '@/hooks/useListParams'
import type { Payment, Payout } from '@/domain/types'
import type { Paginated } from '@/lib/api'
import { formatAmount, formatDate } from '@/lib/format'
import { clientKeys } from '../services/keys'
import { fetchMyPayments, fetchMyPaymentsPage, fetchMyRefundsPage } from '../services/payments'

type Tab = 'payments' | 'refunds'
const PAYMENT_KINDS = ['stay', 'modification', 'ticket', 'rent', 'moveIn'] as const

// Paiements et remboursements du client (CDC §13.6) — onglet, filtres et page dans l'URL, listes paginées par l'API
export function PaymentsPage() {
  const { t } = useTranslation('client')
  const user = useCurrentUser()
  const list = useListParams({ filters: { onglet: 'payments', status: '', kind: '' }, pageSize: 10 })
  const tab: Tab = list.filters.onglet === 'refunds' ? 'refunds' : 'payments'
  const apiParams = { ...list.params, onglet: undefined }
  const paged = useQuery<Paginated<Payment> | Paginated<Payout>>({
    queryKey: [...clientKeys.payments(user.id), 'page', tab, apiParams],
    queryFn: () => (tab === 'payments' ? fetchMyPaymentsPage(user.id, apiParams) : fetchMyRefundsPage(user.id, apiParams)),
    placeholderData: keepPreviousData,
  })
  // Totaux des cartes et compteurs d'onglets : l'historique complet du client (petit volume, sans filtre)
  const query = useQuery({ queryKey: clientKeys.payments(user.id), queryFn: () => fetchMyPayments(user.id) })
  const payments = query.data?.payments
  const refunds = query.data?.refunds
  const tableProps = {
    loading: paged.isPending,
    fetching: paged.isFetching && !paged.isPending,
    total: paged.data?.total ?? 0,
    page: list.page,
    pageSize: list.pageSize,
    onPageChange: list.setPage,
    onPageSizeChange: list.setPageSize,
  }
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
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Tabs
          value={tab}
          onChange={(k) => list.setFilters({ onglet: k, status: '', kind: '' })}
          items={[
            { key: 'payments', label: t('payments.tabs.payments'), count: payments?.length },
            { key: 'refunds', label: t('payments.tabs.refunds'), count: refunds?.length },
          ]}
        />
        {tab === 'payments' && (
          <div className="flex flex-wrap gap-2">
            <FilterSelect
              label={t('payments.status')}
              value={list.filters.status}
              onChange={(e) => list.setFilter('status', e.target.value)}
              options={[{ value: '', label: t('bookings.allStatuses') }, ...Object.keys(STATUS_TONES.payment).map((s) => ({ value: s, label: t(`common:status.payment.${s}`) }))]}
            />
            <FilterSelect
              label={t('payments.object')}
              value={list.filters.kind}
              onChange={(e) => list.setFilter('kind', e.target.value)}
              options={[{ value: '', label: t('payments.allKinds') }, ...PAYMENT_KINDS.map((k) => ({ value: k, label: t(`common:domain.paymentKinds.${k}`) }))]}
            />
          </div>
        )}
      </div>
      <Card>
        {paged.isError ? (
          <EmptyState title={t('common:states.error')} />
        ) : tab === 'payments' ? (
          <DataTable
            {...tableProps}
            rows={paged.data?.items as Payment[] | undefined}
            rowKey={(p) => p.id}
            empty={<EmptyState icon={faCreditCard} title={list.activeCount ? t('common:states.noResults') : t('payments.emptyPayments')} />}
            columns={[
              { key: 'date', header: t('payments.date'), cell: (p) => <span className="whitespace-nowrap">{formatDate(p.createdAt)}</span> },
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
              { key: 'amount', header: t('payments.amount'), align: 'right', cell: (p) => <span className="font-semibold whitespace-nowrap tabular-nums">{formatAmount(p.amount)}</span> },
              { key: 'status', header: t('payments.status'), hideBelow: 'sm', cell: (p) => <StatusBadge family="payment" status={p.status} /> },
            ]}
          />
        ) : (
          <DataTable
            {...tableProps}
            rows={paged.data?.items as Payout[] | undefined}
            rowKey={(r) => r.id}
            empty={<EmptyState icon={faArrowRotateLeft} title={t('payments.emptyRefunds')} />}
            columns={[
              { key: 'date', header: t('payments.date'), cell: (r) => <span className="whitespace-nowrap">{formatDate(r.executedAt ?? r.scheduledAt)}</span> },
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
              { key: 'amount', header: t('payments.refunded'), align: 'right', cell: (r) => <span className="font-semibold whitespace-nowrap tabular-nums">{formatAmount(r.net)}</span> },
              { key: 'status', header: t('payments.status'), hideBelow: 'sm', cell: (r) => <StatusBadge family="payout" status={r.status} /> },
            ]}
          />
        )}
      </Card>
    </>
  )
}
