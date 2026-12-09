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
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import type { TFunction } from 'i18next'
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
import { useListParams, type ListState } from '@/hooks/useListParams'
import { formatAmount, formatDate, formatNumber } from '@/lib/format'
import { ExportButton, ListToolbar } from '../components/ListToolbar'
import { AccountingExportButton } from '../components/operations/AccountingExportDialog'
import { ApprovePayoutDialog, RefundPaymentDialog, RetryPayoutDialog } from '../components/operations/PaymentDialogs'
import { TextCell } from '../components/Thumb'
import { ADMIN_QK, useActor, useAdminMutation, useCan, useDialog } from '../hooks'
import {
  awaitingApproval,
  fetchMoneyOutFiltered,
  fetchPaymentsFiltered,
  fetchPaymentsPage,
  fetchPaymentsSummary,
  fetchPayoutsPage,
  fetchPayoutsSummary,
  fetchRefundsPage,
  fetchRefundsSummary,
  reconcilePayments,
  REQUIRED_APPROVALS,
  type PaymentRow,
  type PayoutRow,
} from '../services/payments'
import { datedName, downloadCsv } from '../utils/csv'
import { keyOptions, statusOptions } from '../utils/options'

type Tab = 'payments' | 'payouts' | 'refunds'
const TABS: Tab[] = ['payments', 'payouts', 'refunds']
const PAYMENT_KINDS = ['stay', 'modification', 'ticket', 'rent', 'moveIn'] as const
const METHODS = ['mobileMoney', 'card'] as const
/** Clés d'URL propres à un onglet : retirées quand on change d'onglet */
const TAB_KEYS = ['q', 'status', 'kind', 'method', 'approval', 'sort', 'page'] as const
type FilterKey = 'tab' | 'status' | 'kind' | 'method' | 'approval'
type List = ListState<FilterKey>

// Paiements et reversements : encaissements, reversements, remboursements, double validation (CDC §17).
// Listes paginées par l'API, onglet et filtres dans l'URL.
export function PaymentsPage() {
  const { t } = useTranslation('admin')
  const can = useCan()
  const [, setParams] = useSearchParams()
  const list = useListParams<FilterKey>({ filters: { tab: 'payments', status: '', kind: '', method: '', approval: '' } })
  const tab = (TABS as string[]).includes(list.filters.tab) ? (list.filters.tab as Tab) : 'payments'

  // Totaux par onglet (compteurs, cartes KPI, alerte de validation), indépendants des filtres
  const paymentsSummary = useQuery({ queryKey: [ADMIN_QK, 'payments', 'summary'], queryFn: fetchPaymentsSummary })
  const payoutsSummary = useQuery({ queryKey: [ADMIN_QK, 'payouts', 'summary'], queryFn: fetchPayoutsSummary })
  const refundsSummary = useQuery({ queryKey: [ADMIN_QK, 'refunds', 'summary'], queryFn: fetchRefundsSummary })

  const pendingPayouts = payoutsSummary.data?.byStatus.pendingApproval ?? 0
  const pendingRefunds = refundsSummary.data?.byStatus.pendingApproval ?? 0
  const pending = pendingPayouts + pendingRefunds
  // Onglet où se trouvent les décaissements à valider (reversements d'abord)
  const pendingTab: Tab = pendingPayouts > 0 ? 'payouts' : 'refunds'

  // Changement d'onglet : les filtres, le tri et la page propres à l'onglet précédent sont retirés
  const changeTab = (next: Tab) =>
    setParams(
      (prev) => {
        const p = new URLSearchParams(prev)
        TAB_KEYS.forEach((k) => p.delete(k))
        if (next === 'payments') p.delete('tab')
        else p.set('tab', next)
        return p
      },
      { replace: true },
    )

  // « Réinitialiser » garde l'onglet courant (l'onglet est lui-même un filtre de l'URL)
  const toolbar = { activeCount: list.activeCount - (tab !== 'payments' ? 1 : 0), onReset: () => changeTab(tab) }

  const reconcile = useAdminMutation(reconcilePayments, {
    success: (r) => t('payments.reconcile.done', { matched: r.matched, anomalies: r.anomalies }),
  })

  return (
    <>
      <PageHeader
        title={t('payments.title')}
        subtitle={t('payments.subtitle')}
        actions={
          <>
            <AccountingExportButton />
            {tab === 'payments' && can('payments', 'manage') && (
              <Button variant="outline" icon={faCodeCompare} loading={reconcile.isPending} onClick={() => reconcile.mutate()}>
                {t('payments.reconcile.action')}
              </Button>
            )}
          </>
        }
      />
      {pending > 0 && list.filters.approval !== 'pending' && can('payments', 'validate') && (
        <Alert
          tone="warning"
          className="mb-6"
          title={t('payments.pendingApprovals', { count: pending })}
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
          { key: 'payments', label: t('payments.tabs.payments'), count: paymentsSummary.data?.total },
          { key: 'payouts', label: t('payments.tabs.payouts'), count: payoutsSummary.data?.total },
          { key: 'refunds', label: t('payments.tabs.refunds'), count: refundsSummary.data?.total },
        ]}
      />
      {tab === 'payments' ? (
        <PaymentsTab list={list} toolbar={toolbar} summary={paymentsSummary.data} />
      ) : (
        <PayoutsTab key={tab} list={list} toolbar={toolbar} refunds={tab === 'refunds'} summary={tab === 'refunds' ? refundsSummary.data : payoutsSummary.data} />
      )}
    </>
  )
}

/** Propriétés communes du tableau en mode serveur */
function serverProps(list: List, query: { isPending: boolean; isFetching: boolean; data?: { total: number } }) {
  return {
    loading: query.isPending,
    fetching: query.isFetching && !query.isPending,
    total: query.data?.total ?? 0,
    page: list.page,
    pageSize: list.pageSize,
    onPageChange: list.setPage,
    onPageSizeChange: list.setPageSize,
    sort: list.sort,
    onSortChange: list.setSort,
  }
}

type Toolbar = { activeCount: number; onReset: () => void }

function PaymentsTab({ list, toolbar, summary }: { list: List; toolbar: Toolbar; summary?: Awaited<ReturnType<typeof fetchPaymentsSummary>> }) {
  const { t } = useTranslation('admin')
  const can = useCan()
  const refund = useDialog<PaymentRow>()
  const { filters, q, setFilter, setQ } = list
  const query = useQuery({ queryKey: [ADMIN_QK, 'payments', list.params], queryFn: () => fetchPaymentsPage(list.params), placeholderData: keepPreviousData })

  const settledCount = summary ? summary.total - (summary.byStatus.pending ?? 0) - (summary.byStatus.failed ?? 0) : 0
  const show = (amount: number) => (summary ? formatAmount(amount) : '—')

  const columns: Column<PaymentRow>[] = [
    { key: 'reference', header: t('common.reference'), cell: (p) => <TextCell title={p.reference} subtitle={formatDate(p.createdAt)} />, sortKey: 'createdAt' },
    { key: 'payer', header: t('payments.columns.payer'), cell: (p) => <TextCell title={p.payerName} subtitle={t(`common:domain.paymentMethods.${p.method}`)} /> },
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
      sortKey: 'amount',
      align: 'right',
    },
    { key: 'status', header: t('common.status'), cell: (p) => <StatusBadge family="payment" status={p.status} /> },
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

  // Export de toutes les lignes correspondant aux filtres (pas seulement la page affichée)
  const exportCsv = async () =>
    downloadCsv(datedName('encaissements'), csvHeader(t), (await fetchPaymentsFiltered(list.params)).map((p) => [
      p.reference, p.createdAt, t(`common:domain.paymentKinds.${p.kind}`), p.payerName, p.objectLabel, p.amount, p.serviceFee, 0, p.amount - p.refunded,
      t(`common:status.payment.${p.status}`), p.reconciliation ? t(`payments.reconcile.states.${p.reconciliation}`) : '',
    ]))

  return (
    <>
      <StatGrid>
        <StatCard
          label={t('payments.totals.collected')}
          value={show(summary?.collected ?? 0)}
          hint={summary ? t('payments.totals.count', { count: settledCount }) : undefined}
          icon={faMoneyBillWave}
          accent="turquoise"
        />
        <StatCard label={t('payments.totals.fees')} value={show(summary?.serviceFees ?? 0)} icon={faPercent} accent="navy" />
        <StatCard label={t('payments.totals.refunded')} value={show(summary?.refunded ?? 0)} icon={faRotateLeft} accent="amber" />
        <StatCard
          label={t('payments.totals.openRefunds')}
          value={summary ? formatNumber(summary.openRefunds.count) : '—'}
          hint={summary ? formatAmount(summary.openRefunds.amount) : undefined}
          tone={summary?.openRefunds.count ? 'warning' : 'default'}
          icon={faHandHoldingDollar}
        />
      </StatGrid>
      <Card>
        <ListToolbar {...toolbar} actions={<ExportButton onExport={exportCsv} label={t('payments.exportAccounting')} />}>
          <SearchInput value={q} onChange={setQ} placeholder={t('payments.searchPayments')} />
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
        <DataTable rows={query.data?.items} columns={columns} rowKey={(p) => p.id} {...serverProps(list, query)} />
      </Card>
      {refund.value && <RefundPaymentDialog payment={refund.value} onClose={refund.close} />}
    </>
  )
}

function PayoutsTab({ list, toolbar, refunds, summary }: { list: List; toolbar: Toolbar; refunds: boolean; summary?: Awaited<ReturnType<typeof fetchPayoutsSummary>> }) {
  const { t } = useTranslation('admin')
  const can = useCan()
  const actor = useActor()
  const approve = useDialog<PayoutRow>()
  const retry = useDialog<PayoutRow>()
  const { filters, q, setFilter, setQ } = list
  const kind = refunds ? 'refunds' : 'payouts'
  const query = useQuery({
    queryKey: [ADMIN_QK, kind, list.params],
    queryFn: () => (refunds ? fetchRefundsPage(list.params) : fetchPayoutsPage(list.params)),
    placeholderData: keepPreviousData,
  })

  const count = (...statuses: (keyof NonNullable<typeof summary>['byStatus'])[]) => statuses.reduce((s, k) => s + (summary?.byStatus[k] ?? 0), 0)
  const amount = (...statuses: (keyof NonNullable<typeof summary>['amountByStatus'])[]) => statuses.reduce((s, k) => s + (summary?.amountByStatus[k] ?? 0), 0)
  const show = (value: number) => (summary ? formatAmount(value) : '—')

  const columns: Column<PayoutRow>[] = [
    { key: 'reference', header: t('common.reference'), cell: (p) => <TextCell title={p.reference} subtitle={formatDate(p.executedAt ?? p.scheduledAt)} /> },
    {
      key: 'beneficiary',
      header: t('payments.columns.beneficiary'),
      cell: (p) => <TextCell title={p.beneficiaryName} subtitle={t(`common:domain.payoutKinds.${p.kind}`)} />,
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
      align: 'right',
    },
    { key: 'status', header: t('common.status'), cell: (p) => <StatusBadge family="payout" status={p.status} /> },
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

  // Export de toutes les lignes correspondant aux filtres (pas seulement la page affichée)
  const exportCsv = async () =>
    downloadCsv(datedName(refunds ? 'remboursements' : 'reversements'), csvHeader(t), (await fetchMoneyOutFiltered(kind, list.params)).map((p) => [
      p.reference, p.executedAt ?? p.scheduledAt, t(`common:domain.payoutKinds.${p.kind}`), p.beneficiaryName, p.objectLabel, p.gross, 0, p.penalties, p.net,
      t(`common:status.payout.${p.status}`), '',
    ]))

  return (
    <>
      <StatGrid>
        <StatCard
          label={t(refunds ? 'payments.totals.refundsDone' : 'payments.totals.payoutsDone')}
          value={show(amount('done'))}
          hint={summary ? t('payments.totals.count', { count: count('done') }) : undefined}
          icon={refunds ? faHandHoldingDollar : faMoneyBillTransfer}
          accent="turquoise"
        />
        <StatCard
          label={t('payments.totals.upcoming')}
          value={show(amount('scheduled', 'processing'))}
          hint={summary ? t('payments.totals.count', { count: count('scheduled', 'processing') }) : undefined}
          icon={faHourglassHalf}
          accent="navy"
        />
        <StatCard
          label={t('payments.totals.awaitingApproval')}
          value={summary ? formatNumber(count('pendingApproval')) : '—'}
          hint={summary ? formatAmount(amount('pendingApproval')) : undefined}
          tone={count('pendingApproval') ? 'warning' : 'default'}
          icon={faUserCheck}
          accent="amber"
        />
        <StatCard
          label={t('payments.totals.failed')}
          value={summary ? formatNumber(count('failed')) : '—'}
          hint={summary ? formatAmount(amount('failed')) : undefined}
          tone={count('failed') ? 'danger' : 'default'}
          icon={faTriangleExclamation}
        />
      </StatGrid>
      <Card>
        <ListToolbar {...toolbar} actions={<ExportButton onExport={exportCsv} label={t('payments.exportAccounting')} />}>
          <SearchInput value={q} onChange={setQ} placeholder={t('payments.searchPayouts')} />
          <FilterSelect label={t('common.status')} value={filters.status} onChange={(e) => setFilter('status', e.target.value)} options={statusOptions(t, 'payout')} />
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
        <DataTable rows={query.data?.items} columns={columns} rowKey={(p) => p.id} {...serverProps(list, query)} />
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
