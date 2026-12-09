import { faCircleCheck, faFolderOpen, faLifeRing, faReply } from '@fortawesome/free-solid-svg-icons'
import { useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { StatusBadge } from '@/components/ui/Badge'
import { Card } from '@/components/ui/Card'
import { DataTable, type Column } from '@/components/ui/DataTable'
import { EmptyState } from '@/components/ui/EmptyState'
import { PageHeader } from '@/components/ui/PageHeader'
import { StatCard, StatGrid } from '@/components/ui/StatCard'
import type { Claim, ClaimStatus } from '@/domain/types'
import { formatNumber, formatRelative } from '@/lib/format'
import { usePartnerAccess } from '../hooks/usePartnerAccess'
import { PARTNER_PATHS } from '../nav'
import { fetchForwardedClaims } from '../services/finance'

const CLOSED: ClaimStatus[] = ['resolved', 'closed', 'rejected']

// Réclamations transmises par le support au partenaire (CDC §13.5)
export function ClaimsPage() {
  const { t } = useTranslation('partner')
  const { user } = usePartnerAccess()
  const query = useQuery({ queryKey: ['partner', 'claims', user.id], queryFn: () => fetchForwardedClaims(user.id) })

  // Répartition : en cours, en attente du partenaire (dernier message d'un autre intervenant), résolues
  const stats = useMemo(() => {
    const list = query.data
    if (!list) return undefined
    const open = list.filter((c) => !CLOSED.includes(c.status))
    const rated = list.filter((c) => c.satisfaction !== undefined)
    return {
      total: list.length,
      open: open.length,
      urgent: open.filter((c) => c.priority === 'urgent' || c.priority === 'high').length,
      awaiting: open.filter((c) => c.messages.at(-1)?.authorRole !== 'partner').length,
      resolved: list.filter((c) => c.status === 'resolved' || c.status === 'closed').length,
      satisfaction: rated.length ? rated.reduce((s, c) => s + (c.satisfaction ?? 0), 0) / rated.length : undefined,
    }
  }, [query.data])

  const columns: Column<Claim>[] = [
    {
      key: 'number',
      header: t('claims.columns.number'),
      sortValue: (c) => c.number,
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
    { key: 'updated', header: t('claims.columns.updated'), sortValue: (c) => c.updatedAt, cell: (c) => formatRelative(c.updatedAt), hideBelow: 'md' },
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
          hint={stats?.urgent ? t('claims.stats.openHint', { count: stats.urgent }) : undefined}
          tone={stats?.urgent ? 'danger' : 'default'}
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
          hint={stats?.satisfaction !== undefined ? t('claims.stats.satisfaction', { score: formatNumber(Math.round(stats.satisfaction * 10) / 10) }) : undefined}
          accent="turquoise"
        />
      </StatGrid>
      <Card>
        <DataTable
          rows={query.data}
          loading={query.isPending}
          columns={columns}
          rowKey={(c) => c.id}
          rowHref={(c) => PARTNER_PATHS.claim(c.id)}
          empty={<EmptyState icon={faLifeRing} title={t('claims.empty')} />}
        />
      </Card>
    </>
  )
}
