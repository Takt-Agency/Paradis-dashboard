import { faCircleCheck, faHourglassHalf, faLifeRing, faPlus, faReply } from '@fortawesome/free-solid-svg-icons'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { useCurrentUser } from '@/auth/AuthProvider'
import { SearchInput } from '@/components/forms/SearchInput'
import { FilterSelect } from '@/components/forms/inputs'
import { StatusBadge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { DataTable } from '@/components/ui/DataTable'
import { EmptyState } from '@/components/ui/EmptyState'
import { PageHeader } from '@/components/ui/PageHeader'
import { StatCard, StatGrid } from '@/components/ui/StatCard'
import type { ClaimStatus } from '@/domain/types'
import { useListParams } from '@/hooks/useListParams'
import { formatDate, formatNumber, formatRelative } from '@/lib/format'
import { CLIENT_PATHS } from '../nav'
import { fetchMyClaimsPage, fetchMyClaimsSummary } from '../services/claims'
import { clientKeys } from '../services/keys'

// Mes réclamations (CDC §13.5) — liste paginée par l'API, filtre et recherche dans l'URL (?status=open&q=…&page=2)
export function ClaimsPage() {
  const { t } = useTranslation('client')
  const user = useCurrentUser()
  const list = useListParams({ filters: { status: '' }, pageSize: 10 })
  const status = list.filters.status as '' | ClaimStatus
  const query = useQuery({
    queryKey: [...clientKeys.claims(user.id), 'page', list.params],
    queryFn: () => fetchMyClaimsPage(user.id, list.params),
    placeholderData: keepPreviousData,
  })
  // Total + répartition par statut (en cours / attente de votre réponse / clôturées), sans tenir compte du filtre
  const summary = useQuery({ queryKey: [...clientKeys.claims(user.id), 'summary'], queryFn: () => fetchMyClaimsSummary(user.id) })
  const stats = summary.data
    ? (() => {
        const s = summary.data
        const waitingClient = s.byStatus.waitingClient ?? 0
        return {
          total: s.total,
          unread: s.unread,
          open: Math.max(0, s.open - waitingClient),
          waitingClient,
          closed: (s.byStatus.resolved ?? 0) + (s.byStatus.closed ?? 0) + (s.byStatus.rejected ?? 0),
          rejected: s.byStatus.rejected ?? 0,
        }
      })()
    : null
  const statuses = Object.keys(summary.data?.byStatus ?? {}) as ClaimStatus[]
  const rows = query.data?.items

  const newButton = (
    <Button to={CLIENT_PATHS.newClaim} icon={faPlus}>
      {t('claims.new')}
    </Button>
  )

  return (
    <>
      <PageHeader title={t('claims.title')} subtitle={t('claims.subtitle')} actions={newButton} />
      <StatGrid>
        <StatCard
          label={t('claims.stats.total')}
          value={stats ? formatNumber(stats.total) : '—'}
          icon={faLifeRing}
          hint={stats && (stats.unread ? t('claims.stats.unread', { count: stats.unread }) : t('claims.stats.noUnread'))}
          accent="navy"
        />
        <StatCard label={t('claims.stats.open')} value={stats ? formatNumber(stats.open) : '—'} icon={faHourglassHalf} hint={t('claims.stats.openHint')} accent="turquoise" />
        <StatCard
          label={t('claims.stats.waitingClient')}
          value={stats ? formatNumber(stats.waitingClient) : '—'}
          icon={faReply}
          hint={t('claims.stats.waitingClientHint')}
          tone={stats?.waitingClient ? 'warning' : 'default'}
          accent="amber"
        />
        <StatCard
          label={t('claims.stats.closed')}
          value={stats ? formatNumber(stats.closed) : '—'}
          icon={faCircleCheck}
          hint={stats?.rejected ? t('claims.stats.closedHint', { count: stats.rejected }) : undefined}
          accent="brand"
        />
      </StatGrid>
      <Card>
        <div className="flex flex-col gap-3 border-b border-navy-50 p-4 sm:flex-row sm:items-center sm:justify-between">
          <SearchInput value={list.q} onChange={list.setQ} placeholder={t('claims.search')} className="sm:max-w-sm sm:flex-1" />
          {statuses.length > 1 && (
            <FilterSelect
              label={t('claims.statusFilter')}
              value={status}
              onChange={(e) => list.setFilter('status', e.target.value)}
              options={[{ value: '', label: t('bookings.allStatuses') }, ...statuses.map((s) => ({ value: s, label: t(`common:status.claim.${s}`) }))]}
            />
          )}
        </div>
        {query.isError ? (
          <EmptyState title={t('common:states.error')} action={<Button variant="outline" onClick={() => query.refetch()}>{t('common:actions.retry')}</Button>} />
        ) : (
          <DataTable
            rows={rows}
            loading={query.isPending}
            fetching={query.isFetching && !query.isPending}
            total={query.data?.total ?? 0}
            page={list.page}
            pageSize={list.pageSize}
            onPageChange={list.setPage}
            onPageSizeChange={list.setPageSize}
            rowKey={(c) => c.id}
            rowHref={(c) => CLIENT_PATHS.claim(c.id)}
            empty={
              list.activeCount ? (
                <EmptyState icon={faLifeRing} title={t('common:states.noResults')} />
              ) : (
                <EmptyState icon={faLifeRing} title={t('claims.emptyTitle')} description={t('claims.emptyBody')} action={newButton} />
              )
            }
            columns={[
              {
                key: 'number',
                header: t('claims.number'),
                cell: (c) => (
                  <span className="flex items-center gap-2 font-semibold whitespace-nowrap text-navy-700">
                    {c.unreadReply && <span className="size-2 rounded-full bg-brand-500" role="img" aria-label={t('claims.unread')} />}
                    {c.number}
                  </span>
                ),
              },
              {
                key: 'subject',
                header: t('claims.subject'),
                cell: (c) => (
                  <span className="block max-w-md">
                    <span className="block font-medium text-navy-700">{c.subject}</span>
                    {c.related && <span className="block truncate text-xs text-navy-400">{c.related.label}</span>}
                    <span className="mt-1 block md:hidden">
                      <StatusBadge family="claim" status={c.status} />
                    </span>
                  </span>
                ),
              },
              { key: 'category', header: t('claims.category'), hideBelow: 'lg', cell: (c) => t(`common:domain.claimCategories.${c.category}`) },
              { key: 'status', header: t('claims.status'), hideBelow: 'md', cell: (c) => <StatusBadge family="claim" status={c.status} /> },
              {
                key: 'updated',
                header: t('claims.updated'),
                hideBelow: 'sm',
                cell: (c) => (
                  <span className="whitespace-nowrap text-navy-500" title={formatDate(c.updatedAt)}>
                    {formatRelative(c.updatedAt)}
                  </span>
                ),
              },
            ]}
          />
        )}
      </Card>
    </>
  )
}
