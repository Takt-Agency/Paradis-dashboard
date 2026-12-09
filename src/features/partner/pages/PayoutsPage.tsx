import { faBuildingColumns, faClock, faFileCsv, faMinus, faMoneyBillTransfer, faMoneyBillTrendUp } from '@fortawesome/free-solid-svg-icons'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { FilterSelect } from '@/components/forms/inputs'
import { Alert } from '@/components/ui/Alert'
import { StatusBadge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { DataTable, type Column } from '@/components/ui/DataTable'
import { EmptyState } from '@/components/ui/EmptyState'
import { PageHeader } from '@/components/ui/PageHeader'
import { StatCard, StatGrid } from '@/components/ui/StatCard'
import type { Payout, PayoutStatus } from '@/domain/types'
import { useListParams } from '@/hooks/useListParams'
import { formatAmount, formatDate } from '@/lib/format'
import { usePartnerAccess } from '../hooks/usePartnerAccess'
import { downloadCsv } from '../lib/csv'
import { dayKey } from '../lib/dates'
import { PARTNER_PATHS } from '../nav'
import { fetchMyPayoutsFiltered, fetchMyPayoutsPage, fetchMyPayoutsSummary } from '../services/finance'

const STATUSES: PayoutStatus[] = ['scheduled', 'processing', 'done', 'failed']

// Revenus et reversements FlexPay du partenaire (CDC §17) : liste paginée par l'API, filtre statut dans l'URL
export function PayoutsPage() {
  const { t } = useTranslation('partner')
  const { user } = usePartnerAccess()
  const list = useListParams({ filters: { status: '' } })
  const query = useQuery({ queryKey: ['partner', 'payouts', user.id, list.params], queryFn: () => fetchMyPayoutsPage(user.id, list.params), placeholderData: keepPreviousData })
  const rows = query.data?.items

  // Totaux indépendants du filtre (résumé de l'API)
  const summary = useQuery({ queryKey: ['partner', 'payouts', user.id, 'summary'], queryFn: () => fetchMyPayoutsSummary(user.id) })
  const s = summary.data
  const amount = (n: number | undefined) => (s && n !== undefined ? formatAmount(n) : '—')
  const upcomingCount = s ? (s.byStatus.scheduled ?? 0) + (s.byStatus.processing ?? 0) + (s.byStatus.pendingApproval ?? 0) : 0

  const date = (p: Payout) => p.executedAt ?? p.scheduledAt

  // Relevé de toutes les lignes correspondant au filtre (pas seulement la page affichée)
  async function exportCsv() {
    downloadCsv(
      `releve-reversements-${dayKey(new Date())}.csv`,
      [t('payouts.columns.reference'), t('payouts.columns.kind'), t('payouts.columns.object'), t('payouts.columns.date'), t('payouts.columns.gross'), t('payouts.columns.penalties'), t('payouts.columns.net'), t('payouts.columns.status')],
      (await fetchMyPayoutsFiltered(user.id, list.params)).map((p) => [p.reference, t(`common:domain.payoutKinds.${p.kind}`), p.objectLabel, formatDate(date(p)), p.gross, p.penalties, p.net, t(`common:status.payout.${p.status}`)]),
    )
  }

  const columns: Column<Payout>[] = [
    {
      key: 'reference',
      header: t('payouts.columns.reference'),
      cell: (p) => (
        <span>
          <span className="block font-semibold text-navy-700">{p.reference}</span>
          <span className="block text-xs text-navy-400">{t(`common:domain.payoutKinds.${p.kind}`)}</span>
        </span>
      ),
    },
    { key: 'object', header: t('payouts.columns.object'), cell: (p) => p.objectLabel, hideBelow: 'md' },
    { key: 'date', header: t('payouts.columns.date'), cell: (p) => formatDate(date(p)), hideBelow: 'sm' },
    { key: 'gross', header: t('payouts.columns.gross'), align: 'right', cell: (p) => formatAmount(p.gross), hideBelow: 'lg' },
    {
      key: 'penalties',
      header: t('payouts.columns.penalties'),
      align: 'right',
      hideBelow: 'lg',
      cell: (p) => (p.penalties ? <span className="text-red-700">− {formatAmount(p.penalties)}</span> : '—'),
    },
    { key: 'net', header: t('payouts.columns.net'), align: 'right', cell: (p) => <span className="font-semibold text-navy-700">{formatAmount(p.net)}</span> },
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
      <StatGrid>
        <StatCard label={t('payouts.totals.gross')} value={amount(s && s.paidNet + s.deductedPenalties)} icon={faMoneyBillTrendUp} />
        <StatCard label={t('payouts.totals.penalties')} value={amount(s?.deductedPenalties)} icon={faMinus} tone={s?.deductedPenalties ? 'warning' : 'default'} />
        <StatCard label={t('payouts.totals.net')} value={amount(s?.paidNet)} icon={faBuildingColumns} />
        <StatCard label={t('payouts.totals.upcoming')} value={amount(s?.upcomingNet)} icon={faClock} hint={s ? t('payouts.totals.upcomingHint', { count: upcomingCount }) : undefined} />
      </StatGrid>
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-navy-50 p-4">
          <FilterSelect
            label={t('payouts.filterStatus')}
            value={list.filters.status}
            onChange={(e) => list.setFilter('status', e.target.value)}
            options={[{ value: '', label: t('payouts.allStatuses') }, ...STATUSES.map((s) => ({ value: s, label: t(`common:status.payout.${s}`) }))]}
          />
        </div>
        <DataTable
          rows={rows}
          loading={query.isPending}
          fetching={query.isFetching && !query.isPending}
          total={query.data?.total ?? 0}
          page={list.page}
          pageSize={list.pageSize}
          onPageChange={list.setPage}
          onPageSizeChange={list.setPageSize}
          columns={columns}
          rowKey={(p) => p.id}
          empty={<EmptyState icon={faMoneyBillTransfer} title={t('payouts.empty')} />}
        />
      </Card>
    </>
  )
}
