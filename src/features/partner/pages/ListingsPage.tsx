import { faCircleCheck, faHourglassHalf, faHouseChimney, faKey, faPlus } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { StatusBadge } from '@/components/ui/Badge'
import { Card } from '@/components/ui/Card'
import { DataTable, type Column } from '@/components/ui/DataTable'
import { EmptyState } from '@/components/ui/EmptyState'
import { PageHeader } from '@/components/ui/PageHeader'
import { StatCard, StatGrid } from '@/components/ui/StatCard'
import { formatAmount, formatDate, formatNumber } from '@/lib/format'
import { LinkButton } from '../components/LinkButton'
import { usePartnerAccess } from '../hooks/usePartnerAccess'
import { PARTNER_PATHS } from '../nav'
import { fetchMyListings } from '../services/rentals'
import type { ListingFull } from '../types'

// Biens proposés en location longue durée (CDC §12, §15.4)
export function ListingsPage() {
  const { t } = useTranslation('partner')
  const { user, canEdit, editHint } = usePartnerAccess()
  const query = useQuery({ queryKey: ['partner', 'listings', user.id], queryFn: () => fetchMyListings(user.id) })

  // Indicateurs du parc : biens en ligne, occupés, en validation et loyers attendus
  const stats = useMemo(() => {
    const list = query.data
    if (!list) return undefined
    const rented = list.filter((l) => l.status === 'rented' || l.status === 'reserved')
    return {
      total: list.length,
      published: list.filter((l) => l.status === 'published').length,
      rented: rented.length,
      pending: list.filter((l) => l.status === 'pending').length,
      drafts: list.filter((l) => l.status === 'draft').length,
      monthlyRent: list.filter((l) => l.status === 'rented').reduce((s, l) => s + l.rent + l.charges, 0),
    }
  }, [query.data])

  const columns: Column<ListingFull>[] = [
    {
      key: 'title',
      header: t('listings.columns.title'),
      sortValue: (l) => l.title,
      cell: (l) => (
        <div className="flex items-center gap-3">
          <span className="block h-12 w-18 shrink-0 overflow-hidden rounded-xl bg-navy-50">
            {l.coverUrl ? <img src={l.coverUrl} alt="" className="size-full object-cover" /> : <FontAwesomeIcon icon={faHouseChimney} className="m-4 text-navy-300" />}
          </span>
          <span className="min-w-0">
            <span className="block truncate font-semibold text-navy-700">{l.title}</span>
            <span className="block text-xs text-navy-400">
              {l.district}, {l.city}
            </span>
          </span>
        </div>
      ),
    },
    {
      key: 'type',
      header: t('listings.columns.type'),
      hideBelow: 'md',
      cell: (l) => (
        <span>
          {t(`common:domain.propertyTypes.${l.type}`)}
          <span className="block text-xs text-navy-400">{l.furnished ? t('listings.furnished') : t('listings.unfurnished')}</span>
        </span>
      ),
    },
    {
      key: 'size',
      header: t('listings.columns.size'),
      hideBelow: 'lg',
      cell: (l) => `${formatNumber(l.surface)} m² · ${t('listings.rooms', { count: l.rooms })}`,
    },
    { key: 'rent', header: t('listings.columns.rent'), sortValue: (l) => l.rent, align: 'right', cell: (l) => formatAmount(l.rent), hideBelow: 'sm' },
    { key: 'available', header: t('listings.columns.available'), sortValue: (l) => l.availableFrom, cell: (l) => formatDate(l.availableFrom), hideBelow: 'lg' },
    { key: 'status', header: t('listings.columns.status'), cell: (l) => <StatusBadge family="listing" status={l.status} /> },
  ]

  return (
    <>
      <PageHeader
        title={t('listings.title')}
        subtitle={t('listings.subtitle')}
        actions={
          <LinkButton to={PARTNER_PATHS.newListing} icon={faPlus} disabled={!canEdit} title={editHint}>
            {t('listings.new')}
          </LinkButton>
        }
      />
      <StatGrid>
        <StatCard
          label={t('listings.stats.total')}
          value={stats ? formatNumber(stats.total) : '—'}
          icon={faHouseChimney}
          hint={stats?.drafts ? t('listings.stats.totalHint', { count: stats.drafts }) : undefined}
          accent="navy"
        />
        <StatCard
          label={t('listings.stats.published')}
          value={stats ? formatNumber(stats.published) : '—'}
          icon={faCircleCheck}
          hint={t('listings.stats.publishedHint')}
          accent="turquoise"
        />
        <StatCard
          label={t('listings.stats.rented')}
          value={stats ? formatNumber(stats.rented) : '—'}
          icon={faKey}
          hint={stats ? t('listings.stats.rentedHint', { amount: formatAmount(stats.monthlyRent) }) : undefined}
          accent="amber"
        />
        <StatCard
          label={t('listings.stats.pending')}
          value={stats ? formatNumber(stats.pending) : '—'}
          icon={faHourglassHalf}
          hint={t('listings.stats.pendingHint')}
          accent="brand"
        />
      </StatGrid>
      <Card>
        <DataTable
          rows={query.data}
          loading={query.isPending}
          columns={columns}
          rowKey={(l) => l.id}
          rowHref={(l) => PARTNER_PATHS.listing(l.id)}
          empty={<EmptyState icon={faHouseChimney} title={t('listings.empty')} />}
        />
      </Card>
    </>
  )
}
