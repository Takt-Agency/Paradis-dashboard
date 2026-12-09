import {
  faArrowsRotate,
  faCheckDouble,
  faCodeCompare,
  faHandHoldingDollar,
  faHourglassHalf,
  faMoneyBillTransfer,
  faMoneyBillWave,
  faPercent,
  faRotateLeft,
  faTriangleExclamation,
  faUserCheck,
} from '@fortawesome/free-solid-svg-icons'
import { useQuery } from '@tanstack/react-query'
import type { TFunction } from 'i18next'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router-dom'
import { FilterSelect } from '@/components/forms/inputs'
import { SearchInput } from '@/components/forms/SearchInput'
import { Alert } from '@/components/ui/Alert'
import { Badge, StatusBadge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { DataTable, type Column } from '@/components/ui/DataTable'
import { PageHeader } from '@/components/ui/PageHeader'
import { StatCard, StatGrid } from '@/components/ui/StatCard'
import { Tabs } from '@/components/ui/Tabs'
import { formatAmount, formatDate, formatNumber } from '@/lib/format'
import { matches } from '@/lib/text'
import { ExportButton, ListToolbar } from '../components/ListToolbar'
import { ApprovePayoutDialog, RefundPaymentDialog, RetryPayoutDialog } from '../components/operations/PaymentDialogs'
import { TextCell } from '../components/Thumb'
import { ADMIN_QK, useActor, useAdminMutation, useCan, useDialog, useUrlFilters } from '../hooks'
import { awaitingApproval, fetchPayments, fetchPayouts, reconcilePayments, REQUIRED_APPROVALS, type PaymentRow, type PayoutRow } from '../services/payments'
import { datedName, downloadCsv } from '../utils/csv'
import { keyOptions, statusOptions } from '../utils/options'

type Tab = 'payments' | 'payouts' | 'refunds'
const TABS: Tab[] = ['payments', 'payouts', 'refunds']
const PAYMENT_KINDS = ['stay', 'modification', 'ticket', 'rent', 'moveIn'] as const
const PAYOUT_KINDS = ['stayPayout', 'ticketPayout', 'rentPayout', 'depositReturn'] as const
const METHODS = ['mobileMoney', 'card'] as const
const FILTER_KEYS = ['q', 'status', 'kind', 'method', 'approval'] as const

// Paiements et reversements : encaissements, reversements, remboursements, double validation (CDC §17)
export function PaymentsPage() {
  const { t } = useTranslation('admin')
  const can = useCan()
  const [params, setParams] = useSearchParams()
  const tab = (TABS as string[]).includes(params.get('tab') ?? '') ? (params.get('tab') as Tab) : 'payments'
  const { filters, setFilter, reset, activeCount } = useUrlFilters({ q: '', status: '', kind: '', method: '', approval: '' })

  const paymentsQuery = useQuery({ queryKey: [ADMIN_QK, 'payments'], queryFn: fetchPayments })
  const payoutsQuery = useQuery({ queryKey: [ADMIN_QK, 'payouts'], queryFn: fetchPayouts })

  const payoutRows = payoutsQuery.data?.filter((p) => p.kind !== 'refund')
  const refundRows = payoutsQuery.data?.filter((p) => p.kind === 'refund')
  const pending = payoutsQuery.data?.filter(awaitingApproval) ?? []
  // Onglet où se trouvent les décaissements à valider (reversements d'abord)
  const pendingTab: Tab = pending.some((p) => p.kind !== 'refund') ? 'payouts' : 'refunds'

  // Changement d'onglet : les filtres propres à l'onglet précédent sont retirés
  const changeTab = (next: Tab) =>
    setParams(
      (prev) => {
        const p = new URLSearchParams(prev)
        FILTER_KEYS.forEach((k) => p.delete(k))
        if (next === 'payments') p.delete('tab')
        else p.set('tab', next)
        return p
      },
      { replace: true },
    )

  const reconcile = useAdminMutation(reconcilePayments, {
    success: (r) => t('payments.reconcile.done', { matched: r.matched, anomalies: r.anomalies }),
  })

  return (
    <>
      <PageHeader
        title={t('payments.title')}
        subtitle={t('payments.subtitle')}
        actions={
          tab === 'payments' &&
          can('payments', 'manage') && (
            <Button variant="outline" icon={faCodeCompare} loading={reconcile.isPending} onClick={() => reconcile.mutate()}>
              {t('payments.reconcile.action')}
            </Button>
          )
        }
      />
      {pending.length > 0 && filters.approval !== 'pending' && can('payments', 'validate') && (
        <Alert
          tone="warning"
          className="mb-6"
          title={t('payments.pendingApprovals', { count: pending.length })}
          action={
            <Button size="sm" variant="outline" to={`?tab=${pendingTab}&approval=pending`}>
              {t('common:actions.view')}
            </Button>
          }
        />
      )}
      <Tabs
        className="mb-6"
        value={tab}
        onChange={changeTab}
        items={[
          { key: 'payments', label: t('payments.tabs.payments'), count: paymentsQuery.data?.length },
          { key: 'payouts', label: t('payments.tabs.payouts'), count: payoutRows?.length },
          { key: 'refunds', label: t('payments.tabs.refunds'), count: refundRows?.length },
        ]}
      />
      {tab === 'payments' ? (
        <PaymentsTab rows={paymentsQuery.data} loading={paymentsQuery.isPending} filters={filters} setFilter={setFilter} reset={reset} activeCount={activeCount} />
      ) : (
        <PayoutsTab
          refunds={tab === 'refunds'}
          rows={tab === 'refunds' ? refundRows : payoutRows}
          loading={payoutsQuery.isPending}
          filters={filters}
          setFilter={setFilter}
          reset={reset}
          activeCount={activeCount}
        />
      )}
    </>
  )
}

type Filters = Record<(typeof FILTER_KEYS)[number], string>
type FilterProps = {
  loading: boolean
  filters: Filters
  setFilter: (key: keyof Filters, value: string) => void
  reset: () => void
  activeCount: number
}

function PaymentsTab({ rows, loading, filters, setFilter, reset, activeCount }: FilterProps & { rows?: PaymentRow[] }) {
  const { t } = useTranslation('admin')
  const can = useCan()
  const refund = useDialog<PaymentRow>()

  const visible = useMemo(
    () =>
      rows?.filter(
        (p) =>
          matches(filters.q, p.reference, p.payerName, p.objectLabel) &&
          (!filters.status || p.status === filters.status) &&
          (!filters.kind || p.kind === filters.kind) &&
          (!filters.method || p.method === filters.method),
      ),
    [rows, filters],
  )
  const settled = visible?.filter((p) => p.status !== 'pending' && p.status !== 'failed') ?? []
  const collected = settled.reduce((s, p) => s + p.amount, 0)
  const fees = settled.reduce((s, p) => s + p.serviceFee, 0)
  const refunded = visible?.reduce((s, p) => s + p.refunded, 0) ?? 0
  const anomalies = visible?.filter((p) => p.reconciliation === 'anomaly').length ?? 0

  const columns: Column<PaymentRow>[] = [
    { key: 'reference', header: t('common.reference'), cell: (p) => <TextCell title={p.reference} subtitle={formatDate(p.createdAt)} />, sortValue: (p) => p.createdAt },
    { key: 'payer', header: t('payments.columns.payer'), cell: (p) => <TextCell title={p.payerName} subtitle={t(`common:domain.paymentMethods.${p.method}`)} />, sortValue: (p) => p.payerName },
    {
      key: 'object',
      header: t('payments.columns.object'),
      cell: (p) => <TextCell title={p.objectLabel} subtitle={t(`common:domain.paymentKinds.${p.kind}`)} />,
      hideBelow: 'md',
    },
    {
      key: 'amount',
      header: t('common.amount'),
      cell: (p) => <TextCell title={formatAmount(p.amount)} subtitle={t('payments.feeShort', { amount: formatAmount(p.serviceFee) })} />,
      sortValue: (p) => p.amount,
      align: 'right',
    },
    { key: 'status', header: t('common.status'), cell: (p) => <StatusBadge family="payment" status={p.status} />, sortValue: (p) => p.status },
    {
      key: 'reconciliation',
      header: t('payments.columns.reconciliation'),
      cell: (p) =>
        p.reconciliation ? (
          <Badge tone={p.reconciliation === 'matched' ? 'success' : 'danger'}>{t(`payments.reconcile.states.${p.reconciliation}`)}</Badge>
        ) : (
          <span className="text-xs text-navy-300">{t('payments.reconcile.states.none')}</span>
        ),
      hideBelow: 'lg',
    },
    {
      key: 'actions',
      header: t('common.actions'),
      align: 'right',
      cell: (p) =>
        can('payments', 'manage') && (p.status === 'paid' || p.status === 'partiallyRefunded') && p.amount - p.refunded > 0 ? (
          <Button size="sm" variant="ghost" icon={faRotateLeft} onClick={() => refund.open(p)}>
            {t('payments.refund.action')}
          </Button>
        ) : null,
    },
  ]

  const exportCsv = () =>
    downloadCsv(datedName('encaissements'), csvHeader(t), (visible ?? []).map((p) => [
      p.reference, p.createdAt, t(`common:domain.paymentKinds.${p.kind}`), p.payerName, p.objectLabel, p.amount, p.serviceFee, 0, p.amount - p.refunded,
      t(`common:status.payment.${p.status}`), p.reconciliation ? t(`payments.reconcile.states.${p.reconciliation}`) : '',
    ]))

  return (
    <>
      <StatGrid>
        <StatCard label={t('payments.totals.collected')} value={formatAmount(collected)} hint={t('payments.totals.count', { count: settled.length })} icon={faMoneyBillWave} accent="turquoise" />
        <StatCard label={t('payments.totals.fees')} value={formatAmount(fees)} icon={faPercent} accent="navy" />
        <StatCard label={t('payments.totals.refunded')} value={formatAmount(refunded)} icon={faRotateLeft} accent="amber" />
        <StatCard label={t('payments.totals.anomalies')} value={formatNumber(anomalies)} tone={anomalies > 0 ? 'danger' : 'default'} hint={t('payments.totals.anomaliesHint')} icon={faCodeCompare} />
      </StatGrid>
      <Card>
        <ListToolbar activeCount={activeCount} onReset={reset} actions={<ExportButton onExport={exportCsv} label={t('payments.exportAccounting')} />}>
          <SearchInput value={filters.q} onChange={(v) => setFilter('q', v)} placeholder={t('payments.searchPayments')} />
          <FilterSelect label={t('common.status')} value={filters.status} onChange={(e) => setFilter('status', e.target.value)} options={statusOptions(t, 'payment')} />
          <FilterSelect
            label={t('payments.columns.kind')}
            value={filters.kind}
            onChange={(e) => setFilter('kind', e.target.value)}
            options={keyOptions(t, PAYMENT_KINDS, 'common:domain.paymentKinds', t('payments.allKinds'))}
          />
          <FilterSelect
            label={t('payments.columns.method')}
            value={filters.method}
            onChange={(e) => setFilter('method', e.target.value)}
            options={keyOptions(t, METHODS, 'common:domain.paymentMethods', t('payments.allMethods'))}
          />
        </ListToolbar>
        <DataTable rows={visible} columns={columns} rowKey={(p) => p.id} loading={loading} />
      </Card>
      {refund.value && <RefundPaymentDialog payment={refund.value} onClose={refund.close} />}
    </>
  )
}

function PayoutsTab({ rows, refunds, loading, filters, setFilter, reset, activeCount }: FilterProps & { rows?: PayoutRow[]; refunds: boolean }) {
  const { t } = useTranslation('admin')
  const can = useCan()
  const actor = useActor()
  const approve = useDialog<PayoutRow>()
  const retry = useDialog<PayoutRow>()

  const visible = useMemo(
    () =>
      rows?.filter(
        (p) =>
          matches(filters.q, p.reference, p.beneficiaryName, p.objectLabel) &&
          (!filters.status || p.status === filters.status) &&
          (refunds || !filters.kind || p.kind === filters.kind) &&
          (filters.approval !== 'pending' || awaitingApproval(p)),
      ),
    [rows, filters, refunds],
  )
  const sum = (list: PayoutRow[] | undefined) => list?.reduce((s, p) => s + p.net, 0) ?? 0
  const done = visible?.filter((p) => p.status === 'done')
  const upcoming = visible?.filter((p) => p.status === 'scheduled' || p.status === 'processing')
  const waiting = visible?.filter(awaitingApproval)
  const failed = visible?.filter((p) => p.status === 'failed')

  const columns: Column<PayoutRow>[] = [
    { key: 'reference', header: t('common.reference'), cell: (p) => <TextCell title={p.reference} subtitle={formatDate(p.executedAt ?? p.scheduledAt)} />, sortValue: (p) => p.scheduledAt },
    {
      key: 'beneficiary',
      header: t('payments.columns.beneficiary'),
      cell: (p) => <TextCell title={p.beneficiaryName} subtitle={t(`common:domain.payoutKinds.${p.kind}`)} />,
      sortValue: (p) => p.beneficiaryName,
    },
    { key: 'object', header: t('payments.columns.object'), cell: (p) => p.objectLabel, hideBelow: 'md' },
    {
      key: 'net',
      header: t('payments.columns.net'),
      cell: (p) => (
        <TextCell
          title={formatAmount(p.net)}
          subtitle={p.penalties > 0 ? t('payments.penaltiesShort', { gross: formatAmount(p.gross), penalties: formatAmount(p.penalties) }) : undefined}
        />
      ),
      sortValue: (p) => p.net,
      align: 'right',
    },
    { key: 'status', header: t('common.status'), cell: (p) => <StatusBadge family="payout" status={p.status} />, sortValue: (p) => p.status },
    {
      key: 'approval',
      header: t('payments.columns.approval'),
      hideBelow: 'lg',
      cell: (p) =>
        p.requiresApproval ? (
          <Badge tone={p.approvals.length >= REQUIRED_APPROVALS ? 'success' : 'warning'}>
            {t('payments.approvalCount', { done: p.approvals.length, total: REQUIRED_APPROVALS })}
          </Badge>
        ) : (
          <span className="text-xs text-navy-300">{t('payments.noApproval')}</span>
        ),
    },
    {
      key: 'actions',
      header: t('common.actions'),
      align: 'right',
      cell: (p) => (
        <div className="flex justify-end gap-1">
          {awaitingApproval(p) && can('payments', 'validate') && (
            <Button size="sm" variant={p.approvals.some((a) => a.actorId === actor.id) ? 'ghost' : 'primary'} icon={faCheckDouble} onClick={() => approve.open(p)}>
              {t('payments.approve.action')}
            </Button>
          )}
          {p.status === 'failed' && can('payments', 'manage') && (
            <Button size="sm" variant="outline" icon={faArrowsRotate} onClick={() => retry.open(p)}>
              {t('payments.retry.action')}
            </Button>
          )}
        </div>
      ),
    },
  ]

  const exportCsv = () =>
    downloadCsv(datedName(refunds ? 'remboursements' : 'reversements'), csvHeader(t), (visible ?? []).map((p) => [
      p.reference, p.executedAt ?? p.scheduledAt, t(`common:domain.payoutKinds.${p.kind}`), p.beneficiaryName, p.objectLabel, p.gross, 0, p.penalties, p.net,
      t(`common:status.payout.${p.status}`), '',
    ]))

  return (
    <>
      <StatGrid>
        <StatCard
          label={t(refunds ? 'payments.totals.refundsDone' : 'payments.totals.payoutsDone')}
          value={formatAmount(sum(done))}
          hint={t('payments.totals.count', { count: done?.length ?? 0 })}
          icon={refunds ? faHandHoldingDollar : faMoneyBillTransfer}
          accent="turquoise"
        />
        <StatCard label={t('payments.totals.upcoming')} value={formatAmount(sum(upcoming))} hint={t('payments.totals.count', { count: upcoming?.length ?? 0 })} icon={faHourglassHalf} accent="navy" />
        <StatCard
          label={t('payments.totals.awaitingApproval')}
          value={formatNumber(waiting?.length ?? 0)}
          hint={formatAmount(sum(waiting))}
          tone={waiting?.length ? 'warning' : 'default'}
          icon={faUserCheck}
          accent="amber"
        />
        <StatCard
          label={t('payments.totals.failed')}
          value={formatNumber(failed?.length ?? 0)}
          hint={formatAmount(sum(failed))}
          tone={failed?.length ? 'danger' : 'default'}
          icon={faTriangleExclamation}
        />
      </StatGrid>
      <Card>
        <ListToolbar activeCount={activeCount} onReset={reset} actions={<ExportButton onExport={exportCsv} label={t('payments.exportAccounting')} />}>
          <SearchInput value={filters.q} onChange={(v) => setFilter('q', v)} placeholder={t('payments.searchPayouts')} />
          <FilterSelect label={t('common.status')} value={filters.status} onChange={(e) => setFilter('status', e.target.value)} options={statusOptions(t, 'payout')} />
          {!refunds && (
            <FilterSelect
              label={t('payments.columns.kind')}
              value={filters.kind}
              onChange={(e) => setFilter('kind', e.target.value)}
              options={keyOptions(t, PAYOUT_KINDS, 'common:domain.payoutKinds', t('payments.allKinds'))}
            />
          )}
          <FilterSelect
            label={t('payments.columns.approval')}
            value={filters.approval}
            onChange={(e) => setFilter('approval', e.target.value)}
            options={[
              { value: '', label: t('payments.approvalFilter.all') },
              { value: 'pending', label: t('payments.approvalFilter.pending') },
            ]}
          />
        </ListToolbar>
        <DataTable rows={visible} columns={columns} rowKey={(p) => p.id} loading={loading} />
      </Card>
      {approve.value && <ApprovePayoutDialog payout={approve.value} onClose={approve.close} />}
      {retry.value && <RetryPayoutDialog payout={retry.value} onClose={retry.close} />}
    </>
  )
}

/** En-tête commun de l'export comptable */
const csvHeader = (t: TFunction) => [
  t('common.reference'), t('common.date'), t('payments.columns.kind'), t('payments.csv.party'), t('payments.columns.object'), t('payments.csv.gross'),
  t('common:domain.serviceFee'), t('payments.csv.penalties'), t('payments.columns.net'), t('common.status'), t('payments.columns.reconciliation'),
]
