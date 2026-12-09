import { faCircleCheck, faHourglassHalf, faLifeRing, faPlus, faReply } from '@fortawesome/free-solid-svg-icons'
import { useQuery } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useCurrentUser } from '@/auth/AuthProvider'
import { FilterSelect } from '@/components/forms/inputs'
import { StatusBadge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { DataTable } from '@/components/ui/DataTable'
import { EmptyState } from '@/components/ui/EmptyState'
import { PageHeader } from '@/components/ui/PageHeader'
import { StatCard, StatGrid } from '@/components/ui/StatCard'
import type { ClaimStatus } from '@/domain/types'
import { formatDate, formatNumber, formatRelative } from '@/lib/format'
import { CLIENT_PATHS } from '../nav'
import { fetchMyClaims } from '../services/claims'
import { clientKeys } from '../services/keys'

// Mes réclamations (CDC §13.5)
export function ClaimsPage() {
  const { t } = useTranslation('client')
  const user = useCurrentUser()
  const [status, setStatus] = useState<'' | ClaimStatus>('')
  const query = useQuery({ queryKey: clientKeys.claims(user.id), queryFn: () => fetchMyClaims(user.id) })
  // Total + répartition par statut (en cours / attente de votre réponse / clôturées), sans tenir compte du filtre
  const stats = useMemo(() => {
    if (!query.data) return null
    const closed: ClaimStatus[] = ['resolved', 'closed', 'rejected']
    return {
      total: query.data.length,
      unread: query.data.filter((c) => c.unreadReply).length,
      open: query.data.filter((c) => !closed.includes(c.status) && c.status !== 'waitingClient').length,
      waitingClient: query.data.filter((c) => c.status === 'waitingClient').length,
      closed: query.data.filter((c) => closed.includes(c.status)).length,
      rejected: query.data.filter((c) => c.status === 'rejected').length,
    }
  }, [query.data])
  const statuses = [...new Set((query.data ?? []).map((c) => c.status))]
  const rows = status ? query.data?.filter((c) => c.status === status) : query.data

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
        {statuses.length > 1 && (
          <div className="flex justify-end border-b border-navy-50 p-4">
            <FilterSelect
              label={t('claims.statusFilter')}
              value={status}
              onChange={(e) => setStatus(e.target.value as ClaimStatus | '')}
              options={[{ value: '', label: t('bookings.allStatuses') }, ...statuses.map((s) => ({ value: s, label: t(`common:status.claim.${s}`) }))]}
            />
          </div>
        )}
        {query.isError ? (
          <EmptyState title={t('common:states.error')} action={<Button variant="outline" onClick={() => query.refetch()}>{t('common:actions.retry')}</Button>} />
        ) : (
          <DataTable
            rows={rows}
            loading={query.isPending}
            rowKey={(c) => c.id}
            rowHref={(c) => CLIENT_PATHS.claim(c.id)}
            empty={<EmptyState icon={faLifeRing} title={t('claims.emptyTitle')} description={t('claims.emptyBody')} action={newButton} />}
            columns={[
              {
                key: 'number',
                header: t('claims.number'),
                sortValue: (c) => c.number,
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
                sortValue: (c) => c.updatedAt,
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
