import { faBan, faBuilding, faCalendarDays, faCircleCheck, faHourglassHalf, faPlus } from '@fortawesome/free-solid-svg-icons'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import type { Establishment, EstablishmentCategory } from '@/domain/types'
import { useListParams } from '@/hooks/useListParams'
import { FilterSelect } from '@/components/forms/inputs'
import { SearchInput } from '@/components/forms/SearchInput'
import { StatusBadge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { DataTable, type Column } from '@/components/ui/DataTable'
import { EmptyState } from '@/components/ui/EmptyState'
import { PageHeader } from '@/components/ui/PageHeader'
import { StatCard, StatGrid } from '@/components/ui/StatCard'
import { Tabs } from '@/components/ui/Tabs'
import { formatAmount, formatDate, formatNumber, formatRelative } from '@/lib/format'
import { EstablishmentCreateDialog } from '../components/catalog/EstablishmentCreateDialog'
import { EstablishmentReviewActions } from '../components/catalog/EstablishmentReviewActions'
import { ExportButton, ListToolbar } from '../components/ListToolbar'
import { ThumbCell } from '../components/Thumb'
import { ADMIN_QK, useCan, useDialog } from '../hooks'
import { ADMIN_PATHS } from '../nav'
import { fetchEstablishmentsFiltered, fetchEstablishmentsPage, fetchEstablishmentsSummary } from '../services/catalog'
import { fetchPlaces } from '../services/referential'
import { datedName, downloadCsv } from '../utils/csv'
import { keyOptions, statusOptions } from '../utils/options'

const CATEGORIES: EstablishmentCategory[] = ['hotel', 'residence', 'guesthouse', 'apartment', 'villa', 'ecolodge']

// Établissements : file de validation (plus anciens d'abord) et liste complète paginée par l'API, filtres dans l'URL
export function EstablishmentsPage() {
  const { t } = useTranslation('admin')
  const can = useCan()
  const createDialog = useDialog()
  const list = useListParams({ filters: { tab: '', status: '', category: '', city: '' } })
  const { filters, q, setFilter, setQ, activeCount } = list

  // Sans onglet explicite : liste complète si un filtre est passé, sinon file de validation
  const tab = filters.tab || (filters.status || filters.category || filters.city ? 'all' : 'queue')
  // L'onglet n'est pas un paramètre de l'API
  const { tab: _tab, ...apiParams } = list.params
  const queueParams = { page: list.page, pageSize: list.pageSize, status: 'pending', sort: 'submittedAt' }

  const queueQuery = useQuery({
    queryKey: [ADMIN_QK, 'establishments', 'queue', queueParams],
    queryFn: () => fetchEstablishmentsPage(queueParams),
    placeholderData: keepPreviousData,
    enabled: tab === 'queue',
  })
  const query = useQuery({
    queryKey: [ADMIN_QK, 'establishments', apiParams],
    queryFn: () => fetchEstablishmentsPage(apiParams),
    placeholderData: keepPreviousData,
    enabled: tab === 'all',
  })
  const rows = query.data?.items
  const queue = queueQuery.data?.items

  // Villes de référence pour le filtre (petite liste ; module « référentiel » : silencieux si refusé)
  const places = useQuery({ queryKey: [ADMIN_QK, 'places'], queryFn: () => fetchPlaces().catch(() => []) })
  const cities = useMemo(() => [...new Set((places.data ?? []).filter((p) => p.kind === 'city').map((p) => p.name))].sort(), [places.data])

  // Répartition du catalogue par statut (données non filtrées)
  const summary = useQuery({ queryKey: [ADMIN_QK, 'establishments', 'summary'], queryFn: fetchEstablishmentsSummary })
  const s = summary.data
  const stats = {
    total: s?.total ?? 0,
    online: s?.byStatus.approved ?? 0,
    pending: s?.byStatus.pending ?? 0,
    suspended: s?.byStatus.suspended ?? 0,
    disabled: s?.byStatus.disabled ?? 0,
  }
  const show = (n: number) => (s ? formatNumber(n) : '—')
  const allHref = (status?: string) => `${ADMIN_PATHS.establishments}?tab=all${status ? `&status=${status}` : ''}`
  const oldestPending = list.page === 1 ? queue?.[0] : undefined

  const nameColumn: Column<Establishment> = {
    key: 'name',
    header: t('establishments.columns.name'),
    cell: (e) => <ThumbCell src={e.coverUrl} title={e.name} subtitle={t(`common:domain.categories.${e.category}`)} />,
    sortKey: 'name',
  }
  const partnerColumn: Column<Establishment> = {
    key: 'partner',
    header: t('common.partner'),
    cell: (e) => (
      <Link to={ADMIN_PATHS.partner(e.partnerId)} className="font-medium text-navy-600 hover:text-brand-600 hover:underline">
        {e.partnerName}
      </Link>
    ),
    hideBelow: 'md',
  }

  const queueColumns: Column<Establishment>[] = [
    nameColumn,
    partnerColumn,
    { key: 'city', header: t('common.city'), cell: (e) => e.city, hideBelow: 'lg' },
    {
      key: 'media',
      header: t('establishments.columns.media'),
      cell: (e) => t('establishments.mediaCount', { photos: e.photoCount, videos: e.videoCount }),
      hideBelow: 'lg',
    },
    { key: 'submitted', header: t('establishments.columns.submitted'), cell: (e) => formatRelative(e.updatedAt), sortKey: 'submittedAt', hideBelow: 'sm' },
    {
      key: 'actions',
      header: t('common.actions'),
      align: 'right',
      cell: (e) => (
        <div className="flex justify-end">
          <EstablishmentReviewActions establishment={e} size="sm" />
        </div>
      ),
    },
  ]

  const allColumns: Column<Establishment>[] = [
    nameColumn,
    partnerColumn,
    { key: 'city', header: t('common.city'), cell: (e) => e.city, sortKey: 'city', hideBelow: 'lg' },
    { key: 'price', header: t('establishments.columns.price'), cell: (e) => formatAmount(e.pricePerNight), align: 'right', hideBelow: 'md' },
    { key: 'updated', header: t('common.updatedAt'), cell: (e) => formatDate(e.updatedAt), sortKey: 'updatedAt', hideBelow: 'lg' },
    { key: 'status', header: t('common.status'), cell: (e) => <StatusBadge family="establishment" status={e.status} /> },
  ]

  // Export de toutes les lignes correspondant aux filtres (pas seulement la page affichée)
  const exportCsv = async () =>
    downloadCsv(
      datedName('etablissements'),
      [t('establishments.columns.name'), t('establishments.columns.category'), t('common.city'), t('common.partner'), t('establishments.columns.price'), t('establishments.columns.capacity'), t('common.status'), t('common.updatedAt')],
      (await fetchEstablishmentsFiltered(apiParams)).map((e) => [e.name, t(`common:domain.categories.${e.category}`), e.city, e.partnerName, e.pricePerNight, e.capacity, t(`common:status.establishment.${e.status}`), e.updatedAt]),
    )

  return (
    <>
      <PageHeader
        title={t('establishments.title')}
        subtitle={t('establishments.subtitle')}
        actions={
          <>
            <Button variant="outline" icon={faCalendarDays} to={ADMIN_PATHS.availability}>
              {t('establishments.availability.link')}
            </Button>
            {can('catalog', 'manage') && (
              <Button icon={faPlus} onClick={() => createDialog.open(true)}>
                {t('establishments.create.action')}
              </Button>
            )}
          </>
        }
      />
      {createDialog.isOpen && <EstablishmentCreateDialog open onClose={createDialog.close} />}
      <StatGrid>
        <StatCard
          label={t('establishments.stats.total')}
          value={show(stats.total)}
          icon={faBuilding}
          to={allHref()}
          accent="navy"
        />
        <StatCard
          label={t('establishments.stats.online')}
          value={show(stats.online)}
          icon={faCircleCheck}
          to={allHref('approved')}
          accent="turquoise"
        />
        <StatCard
          label={t('establishments.stats.pending')}
          value={show(stats.pending)}
          icon={faHourglassHalf}
          hint={oldestPending ? t('establishments.stats.pendingHint', { age: formatRelative(oldestPending.updatedAt) }) : undefined}
          tone={stats.pending ? 'warning' : 'default'}
          to={`${ADMIN_PATHS.establishments}?tab=queue`}
          accent="amber"
        />
        <StatCard
          label={t('establishments.stats.suspended')}
          value={show(stats.suspended)}
          icon={faBan}
          hint={stats.disabled ? t('establishments.stats.disabledHint', { count: stats.disabled }) : undefined}
          tone={stats.suspended ? 'danger' : 'default'}
          to={allHref('suspended')}
          accent="brand"
        />
      </StatGrid>

      <Tabs
        className="mb-6"
        value={tab}
        onChange={(k) => setFilter('tab', k)}
        items={[
          { key: 'queue', label: t('establishments.tabs.queue'), count: s?.byStatus.pending ?? (s ? 0 : undefined) },
          { key: 'all', label: t('establishments.tabs.all'), count: s?.total },
        ]}
      />

      {tab === 'queue' ? (
        <Card>
          <DataTable
            rows={queue}
            loading={queueQuery.isPending}
            fetching={queueQuery.isFetching && !queueQuery.isPending}
            total={queueQuery.data?.total ?? 0}
            page={list.page}
            pageSize={list.pageSize}
            onPageChange={list.setPage}
            onPageSizeChange={list.setPageSize}
            columns={queueColumns}
            rowKey={(e) => e.id}
            rowHref={(e) => ADMIN_PATHS.establishment(e.id)}
            empty={
              <EmptyState
                icon={faCircleCheck}
                title={t('establishments.queueEmpty')}
                description={t('establishments.queueEmptyHint')}
                action={
                  <Button variant="outline" onClick={() => setFilter('tab', 'all')}>
                    {t('establishments.tabs.all')}
                  </Button>
                }
              />
            }
          />
        </Card>
      ) : (
        <Card>
          <ListToolbar activeCount={activeCount - (filters.tab ? 1 : 0)} onReset={() => list.setFilters({ status: '', category: '', city: '', tab: 'all' })} actions={<ExportButton onExport={exportCsv} />}>
            <SearchInput value={q} onChange={setQ} placeholder={t('establishments.searchPlaceholder')} />
            <FilterSelect label={t('common.status')} value={filters.status} onChange={(e) => setFilter('status', e.target.value)} options={statusOptions(t, 'establishment')} />
            <FilterSelect
              label={t('establishments.columns.category')}
              value={filters.category}
              onChange={(e) => setFilter('category', e.target.value)}
              options={keyOptions(t, CATEGORIES, 'common:domain.categories', t('establishments.allCategories'))}
            />
            {(cities.length > 0 || filters.city) && (
              <FilterSelect
                label={t('common.city')}
                value={filters.city}
                onChange={(e) => setFilter('city', e.target.value)}
                options={[{ value: '', label: t('establishments.allCities') }, ...[...new Set([...cities, ...(filters.city ? [filters.city] : [])])].map((c) => ({ value: c, label: c }))]}
              />
            )}
          </ListToolbar>
          <DataTable
            rows={rows}
            loading={query.isPending}
            fetching={query.isFetching && !query.isPending}
            total={query.data?.total ?? 0}
            page={list.page}
            pageSize={list.pageSize}
            onPageChange={list.setPage}
            onPageSizeChange={list.setPageSize}
            sort={list.sort}
            onSortChange={list.setSort}
            columns={allColumns}
            rowKey={(e) => e.id}
            rowHref={(e) => ADMIN_PATHS.establishment(e.id)}
            empty={<EmptyState title={t('common:states.noResults')} />}
          />
        </Card>
      )}
    </>
  )
}
