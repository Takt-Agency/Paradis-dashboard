import { faCircleCheck, faFolderOpen, faLifeRing, faReply } from '@fortawesome/free-solid-svg-icons'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { FilterSelect } from '@/components/forms/inputs'
import { StatusBadge } from '@/components/ui/Badge'
import { Card } from '@/components/ui/Card'
import { DataTable, type Column } from '@/components/ui/DataTable'
import { EmptyState } from '@/components/ui/EmptyState'
import { PageHeader } from '@/components/ui/PageHeader'
import { StatCard, StatGrid } from '@/components/ui/StatCard'
import type { Claim, ClaimStatus } from '@/domain/types'
import { useListParams } from '@/hooks/useListParams'
import { formatNumber, formatRelative } from '@/lib/format'
import { usePartnerAccess } from '../hooks/usePartnerAccess'
import { PARTNER_PATHS } from '../nav'
import { fetchForwardedClaimsPage, fetchForwardedClaimsSummary } from '../services/finance'

const CLOSED: ClaimStatus[] = ['resolved', 'closed', 'rejected']
const STATUSES: ClaimStatus[] = ['open', 'inProgress', 'waitingClient', 'forwarded', 'resolved', 'closed', 'rejected']

// Réclamations transmises par le support au partenaire (CDC §13.5) : liste paginée par l'API, filtre statut dans l'URL (l'API ne propose pas de recherche ici)
export function ClaimsPage() {
  const { t } = useTranslation('partner')
  const { user } = usePartnerAccess()
  const list = useListParams({ filters: { status: '' } })
  const query = useQuery({ queryKey: ['partner', 'claims', user.id, list.params], queryFn: () => fetchForwardedClaimsPage(user.id, list.params), placeholderData: keepPreviousData })

  // Répartition (résumé de l'API) : en cours, en attente de la réponse du partenaire (statut « transmise »), résolues
  const summary = useQuery({ queryKey: ['partner', 'claims', user.id, 'summary'], queryFn: () => fetchForwardedClaimsSummary(user.id) })
  const s = summary.data
  const stats = s && {
    total: s.total,
    open: STATUSES.filter((st) => !CLOSED.includes(st)).reduce((n, st) => n + (s.byStatus[st] ?? 0), 0),
    awaiting: s.toAnswer,
    resolved: (s.byStatus.resolved ?? 0) + (s.byStatus.closed ?? 0),
  }

  const columns: Column<Claim>[] = [
    {
      key: 'number',
      header: t('claims.columns.number'),
      cell: (c) => (
        <span>
          <span className="block font-semibold text-navy-700">{c.number}</span>
          <span className="block max-w-xs truncate text-xs text-navy-400">{c.subject}</span>
        </span>
      ),
    },
    { key: 'category', header: t('claims.columns.category'), cell: (c) => t(`common:domain.claimCategories.${c.category}`), hideBelow: 'md' },
    { key: 'related', header: t('claims.columns.related'), cell: (c) => c.related?.label ?? '—', hideBelow: 'lg' },
    { key: 'client', header: t('claims.columns.client'), cell: (c) => c.clientName, hideBelow: 'sm' },
    { key: 'priority', header: t('claims.columns.priority'), cell: (c) => <StatusBadge family="priority" status={c.priority} />, hideBelow: 'lg' },
    { key: 'updated', header: t('claims.columns.updated'), cell: (c) => formatRelative(c.updatedAt), hideBelow: 'md' },
    { key: 'status', header: t('claims.columns.status'), cell: (c) => <StatusBadge family="claim" status={c.status} /> },
  ]

  return (
    <>
      <PageHeader title={t('claims.title')} subtitle={t('claims.subtitle')} />
      <StatGrid>
        <StatCard label={t('claims.stats.total')} value={stats ? formatNumber(stats.total) : '—'} icon={faLifeRing} hint={t('claims.stats.totalHint')} accent="navy" />
        <StatCard
          label={t('claims.stats.open')}
          value={stats ? formatNumber(stats.open) : '—'}
          icon={faFolderOpen}
          accent="amber"
        />
        <StatCard
          label={t('claims.stats.awaiting')}
          value={stats ? formatNumber(stats.awaiting) : '—'}
          icon={faReply}
          hint={t('claims.stats.awaitingHint')}
          tone={stats?.awaiting ? 'warning' : 'default'}
          accent="brand"
        />
        <StatCard
          label={t('claims.stats.resolved')}
          value={stats ? formatNumber(stats.resolved) : '—'}
          icon={faCircleCheck}
          accent="turquoise"
        />
      </StatGrid>
      <Card>
        <div className="flex flex-wrap items-center gap-3 border-b border-navy-50 p-4">
          <FilterSelect
            label={t('claims.filterStatus')}
            value={list.filters.status}
            onChange={(e) => list.setFilter('status', e.target.value)}
            options={[{ value: '', label: t('claims.allStatuses') }, ...STATUSES.map((st) => ({ value: st, label: t(`common:status.claim.${st}`) }))]}
          />
        </div>
        <DataTable
          rows={query.data?.items}
          loading={query.isPending}
          fetching={query.isFetching && !query.isPending}
          total={query.data?.total ?? 0}
          page={list.page}
          pageSize={list.pageSize}
          onPageChange={list.setPage}
          onPageSizeChange={list.setPageSize}
          columns={columns}
          rowKey={(c) => c.id}
          rowHref={(c) => PARTNER_PATHS.claim(c.id)}
          empty={<EmptyState icon={faLifeRing} title={list.filters.status ? t('common:states.noResults') : t('claims.empty')} />}
        />
      </Card>
    </>
  )
}
