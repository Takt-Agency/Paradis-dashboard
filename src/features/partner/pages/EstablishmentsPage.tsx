import { faBuilding, faImage, faPlus, faVideo } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useQuery } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { SearchInput } from '@/components/forms/SearchInput'
import { StatusBadge } from '@/components/ui/Badge'
import { Card } from '@/components/ui/Card'
import { DataTable, type Column } from '@/components/ui/DataTable'
import { EmptyState } from '@/components/ui/EmptyState'
import { PageHeader } from '@/components/ui/PageHeader'
import { formatAmount } from '@/lib/format'
import { matches } from '@/lib/text'
import { LinkButton } from '../components/LinkButton'
import { usePartnerAccess } from '../hooks/usePartnerAccess'
import { PARTNER_PATHS } from '../nav'
import { fetchMyEstablishments } from '../services/establishments'
import type { EstablishmentFull } from '../types'

// Liste des établissements de l'hébergeur (CDC §15.2)
export function EstablishmentsPage() {
  const { t } = useTranslation('partner')
  const { user, canEdit, editHint } = usePartnerAccess()
  const [search, setSearch] = useState('')
  const query = useQuery({ queryKey: ['partner', 'establishments', user.id], queryFn: () => fetchMyEstablishments(user.id) })
  const rows = useMemo(() => query.data?.filter((e) => matches(search, e.name, e.city)), [query.data, search])

  const columns: Column<EstablishmentFull>[] = [
    {
      key: 'name',
      header: t('establishments.columns.name'),
      sortValue: (e) => e.name,
      cell: (e) => (
        <div className="flex items-center gap-3">
          <span className="block h-12 w-18 shrink-0 overflow-hidden rounded-xl bg-navy-50">
            {e.coverUrl ? <img src={e.coverUrl} alt="" className="size-full object-cover" /> : <FontAwesomeIcon icon={faBuilding} className="m-4 text-navy-300" />}
          </span>
          <span className="min-w-0">
            <span className="block truncate font-semibold text-navy-700">{e.name}</span>
            <span className="block text-xs text-navy-400 md:hidden">{e.city}</span>
          </span>
        </div>
      ),
    },
    { key: 'category', header: t('establishments.columns.category'), cell: (e) => t(`common:domain.categories.${e.category}`), hideBelow: 'lg' },
    { key: 'city', header: t('establishments.columns.city'), sortValue: (e) => e.city, cell: (e) => e.city, hideBelow: 'md' },
    { key: 'price', header: t('establishments.columns.price'), sortValue: (e) => e.pricePerNight, cell: (e) => formatAmount(e.pricePerNight), align: 'right', hideBelow: 'sm' },
    {
      key: 'media',
      header: t('establishments.columns.media'),
      hideBelow: 'lg',
      cell: (e) => (
        <span className="inline-flex items-center gap-3 text-navy-500">
          <span title={t('media.photoCount', { count: e.photoCount })}>
            <FontAwesomeIcon icon={faImage} className="mr-1 text-xs" />
            {e.photoCount}
          </span>
          <span title={t('media.videoCount', { count: e.videoCount })}>
            <FontAwesomeIcon icon={faVideo} className="mr-1 text-xs" />
            {e.videoCount}
          </span>
        </span>
      ),
    },
    { key: 'status', header: t('establishments.columns.status'), cell: (e) => <StatusBadge family="establishment" status={e.status} /> },
  ]

  return (
    <>
      <PageHeader
        title={t('establishments.title')}
        subtitle={t('establishments.subtitle')}
        actions={
          <LinkButton to={PARTNER_PATHS.newEstablishment} icon={faPlus} disabled={!canEdit} title={editHint}>
            {t('establishments.new')}
          </LinkButton>
        }
      />
      <Card>
        <div className="border-b border-navy-50 p-4">
          <SearchInput value={search} onChange={setSearch} placeholder={t('establishments.search')} className="max-w-sm" />
        </div>
        <DataTable
          rows={rows}
          loading={query.isPending}
          columns={columns}
          rowKey={(e) => e.id}
          rowHref={(e) => PARTNER_PATHS.establishment(e.id)}
          empty={<EmptyState icon={faBuilding} title={search ? t('common:states.noResults') : t('establishments.empty')} />}
        />
      </Card>
    </>
  )
}
