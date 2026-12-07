import { faLifeRing } from '@fortawesome/free-solid-svg-icons'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { StatusBadge } from '@/components/ui/Badge'
import { Card } from '@/components/ui/Card'
import { DataTable, type Column } from '@/components/ui/DataTable'
import { EmptyState } from '@/components/ui/EmptyState'
import { PageHeader } from '@/components/ui/PageHeader'
import type { Claim } from '@/domain/types'
import { formatRelative } from '@/lib/format'
import { usePartnerAccess } from '../hooks/usePartnerAccess'
import { PARTNER_PATHS } from '../nav'
import { fetchForwardedClaims } from '../services/finance'

// Réclamations transmises par le support au partenaire (CDC §13.5)
export function ClaimsPage() {
  const { t } = useTranslation('partner')
  const { user } = usePartnerAccess()
  const query = useQuery({ queryKey: ['partner', 'claims', user.id], queryFn: () => fetchForwardedClaims(user.id) })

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
