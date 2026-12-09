import { faCircleCheck, faEnvelopeOpenText, faLifeRing, faStopwatch } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { FilterSelect } from '@/components/forms/inputs'
import { SearchInput } from '@/components/forms/SearchInput'
import { Alert } from '@/components/ui/Alert'
import { Badge, StatusBadge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { DataTable, type Column } from '@/components/ui/DataTable'
import { PageHeader } from '@/components/ui/PageHeader'
import { StatCard, StatGrid } from '@/components/ui/StatCard'
import type { Claim } from '@/domain/types'
import { useListParams } from '@/hooks/useListParams'
import { formatNumber, formatRelative } from '@/lib/format'
import { ExportButton, ListToolbar } from '../components/ListToolbar'
import { TextCell } from '../components/Thumb'
import { ADMIN_QK } from '../hooks'
import { ADMIN_PATHS } from '../nav'
import { fetchAgents, fetchClaimsFiltered, fetchClaimsPage, fetchClaimsSummary, firstResponse } from '../services/claims'
import { currentSettings } from '../services/settings'
import { datedName, downloadCsv } from '../utils/csv'
import { keyOptions, statusOptions } from '../utils/options'

const CATEGORIES = ['stay', 'payment', 'refund', 'event', 'rental', 'partnerBehaviour', 'other'] as const
const PRIORITIES = ['low', 'normal', 'high', 'urgent'] as const
// File des réclamations paginée par l'API : filtres dans l'URL, alerte de première réponse > 48 h (CDC §16.5)
export function ClaimsPage() {
  const { t } = useTranslation('admin')
  const list = useListParams({ filters: { status: '', category: '', priority: '', assigneeId: '', overdue: '' } })
  const { filters, q, setFilter, setQ, reset, activeCount } = list
  const query = useQuery({ queryKey: [ADMIN_QK, 'claims', list.params], queryFn: () => fetchClaimsPage(list.params), placeholderData: keepPreviousData })
  const rows = query.data?.items
  const agents = useQuery({ queryKey: [ADMIN_QK, 'claims', 'agents'], queryFn: fetchAgents })

  // Répartition de la file (données non filtrées)
  const summary = useQuery({ queryKey: [ADMIN_QK, 'claims', 'summary'], queryFn: fetchClaimsSummary })
  const s = summary.data
  const overdueCount = s?.overdue ?? 0
  const limit = currentSettings().claimFirstResponseHours
  const stats = {
    total: s?.total ?? 0,
    ongoing: s?.open ?? 0,
    open: s?.byStatus.open ?? 0,
    unassigned: s?.unassigned ?? 0,
    resolved: s?.byStatus.resolved ?? 0,
    satisfaction: s?.satisfaction.average ?? undefined,
  }
  const show = (n: number) => (s ? formatNumber(n) : '—')

  const agentOptions = [
    { value: '', label: t('claims.filters.allAgents') },
    { value: 'none', label: t('claims.filters.unassigned') },
    ...(agents.data ?? []).map((a) => ({ value: a.id, label: a.name })),
  ]

  const columns: Column<Claim>[] = [
    { key: 'number', header: t('claims.columns.claim'), cell: (c) => <TextCell title={c.subject} subtitle={`${c.number} · ${t(`common:domain.claimCategories.${c.category}`)}`} />, sortKey: 'updatedAt' },
    { key: 'client', header: t('common.client'), cell: (c) => <TextCell title={c.clientName} subtitle={c.related?.label} />, hideBelow: 'md' },
    { key: 'priority', header: t('claims.columns.priority'), cell: (c) => <StatusBadge family="priority" status={c.priority} />, sortKey: 'priority' },
    { key: 'status', header: t('common.status'), cell: (c) => <StatusBadge family="claim" status={c.status} /> },
    { key: 'agent', header: t('claims.columns.agent'), cell: (c) => c.assigneeName ?? <span className="text-navy-300">{t('claims.filters.unassigned')}</span>, hideBelow: 'lg' },
    {
      key: 'age',
      header: t('claims.columns.age'),
      sortKey: 'createdAt',
      hideBelow: 'sm',
      cell: (c) => {
        const fr = firstResponse(c)
        return (
          <div className="flex flex-col items-start gap-1">
            <span className="text-sm text-navy-600">{formatRelative(c.createdAt)}</span>
            {fr.overdue && (
              <Badge tone="danger">
                <FontAwesomeIcon icon={faStopwatch} className="text-[0.7rem]" /> {t('claims.overdueBadge', { hours: limit })}
              </Badge>
            )}
          </div>
        )
      },
    },
  ]

  // Export de toutes les lignes correspondant aux filtres (pas seulement la page affichée)
  const exportCsv = async () =>
    downloadCsv(
      datedName('reclamations'),
      [t('common.reference'), t('common.createdAt'), t('claims.columns.claim'), t('claims.columns.category'), t('claims.columns.priority'), t('common.status'), t('common.client'), t('claims.columns.agent'), t('claims.columns.firstResponse')],
      (await fetchClaimsFiltered(list.params)).map((c) => {
        const fr = firstResponse(c)
        return [
          c.number, c.createdAt, c.subject, t(`common:domain.claimCategories.${c.category}`), t(`common:status.priority.${c.priority}`), t(`common:status.claim.${c.status}`),
          c.clientName, c.assigneeName ?? '', fr.answered ? Math.round(fr.hours) : '',
        ]
      }),
    )

  return (
    <>
      <PageHeader title={t('claims.title')} subtitle={t('claims.subtitle')} />
      <StatGrid>
        <StatCard
          label={t('claims.stats.total')}
          value={show(stats.total)}
          icon={faLifeRing}
          hint={s ? t('claims.stats.inProgressHint', { count: stats.ongoing }) : undefined}
          to={ADMIN_PATHS.claims}
          accent="navy"
        />
        <StatCard
          label={t('claims.stats.open')}
          value={show(stats.open)}
          icon={faEnvelopeOpenText}
          hint={stats.unassigned ? t('claims.stats.unassignedHint', { count: stats.unassigned }) : undefined}
          tone={stats.unassigned ? 'warning' : 'default'}
          to={`${ADMIN_PATHS.claims}?status=open`}
          accent="amber"
        />
        <StatCard
          label={t('claims.stats.overdue')}
          value={show(overdueCount)}
          icon={faStopwatch}
          hint={t('claims.stats.overdueHint', { hours: limit })}
          tone={overdueCount ? 'danger' : 'default'}
          to={`${ADMIN_PATHS.claims}?overdue=1`}
          accent="brand"
        />
        <StatCard
          label={t('claims.stats.resolved')}
          value={show(stats.resolved)}
          icon={faCircleCheck}
          hint={stats.satisfaction !== undefined ? t('claims.stats.satisfactionHint', { value: formatNumber(stats.satisfaction) }) : undefined}
          to={`${ADMIN_PATHS.claims}?status=resolved`}
          accent="turquoise"
        />
      </StatGrid>
      {overdueCount > 0 && filters.overdue !== '1' && (
        <Alert
          tone="danger"
          className="mb-6"
          title={t('claims.overdueAlert', { count: overdueCount, hours: limit })}
          action={
            <Button size="sm" variant="outline" to="?overdue=1">
              {t('common:actions.view')}
            </Button>
          }
        />
      )}
      <Card>
        <ListToolbar activeCount={activeCount} onReset={reset} actions={<ExportButton onExport={exportCsv} />}>
          <SearchInput value={q} onChange={setQ} placeholder={t('claims.searchPlaceholder')} />
          <FilterSelect label={t('common.status')} value={filters.status} onChange={(e) => setFilter('status', e.target.value)} options={statusOptions(t, 'claim')} />
          <FilterSelect
            label={t('claims.columns.category')}
            value={filters.category}
            onChange={(e) => setFilter('category', e.target.value)}
            options={keyOptions(t, CATEGORIES, 'common:domain.claimCategories', t('claims.filters.allCategories'))}
          />
          <FilterSelect
            label={t('claims.columns.priority')}
            value={filters.priority}
            onChange={(e) => setFilter('priority', e.target.value)}
            options={keyOptions(t, PRIORITIES, 'common:status.priority', t('claims.filters.allPriorities'))}
          />
          <FilterSelect label={t('claims.columns.agent')} value={filters.assigneeId} onChange={(e) => setFilter('assigneeId', e.target.value)} options={agentOptions} />
          <FilterSelect
            label={t('claims.filters.overdue')}
            value={filters.overdue}
            onChange={(e) => setFilter('overdue', e.target.value)}
            options={[
              { value: '', label: t('claims.filters.overdueAll') },
              { value: '1', label: t('claims.filters.overdueOnly', { hours: limit }) },
            ]}
          />
        </ListToolbar>
        <DataTable
          rows={rows}
          columns={columns}
          rowKey={(c) => c.id}
          loading={query.isPending}
          fetching={query.isFetching && !query.isPending}
          total={query.data?.total ?? 0}
          page={list.page}
          pageSize={list.pageSize}
          onPageChange={list.setPage}
          onPageSizeChange={list.setPageSize}
          sort={list.sort}
          onSortChange={list.setSort}
          rowHref={(c) => ADMIN_PATHS.claim(c.id)}
        />
      </Card>
    </>
  )
}
