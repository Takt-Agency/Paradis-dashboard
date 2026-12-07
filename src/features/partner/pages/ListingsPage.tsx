import { faHouseChimney, faPlus } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { StatusBadge } from '@/components/ui/Badge'
import { Card } from '@/components/ui/Card'
import { DataTable, type Column } from '@/components/ui/DataTable'
import { EmptyState } from '@/components/ui/EmptyState'
import { PageHeader } from '@/components/ui/PageHeader'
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
