import { faBan, faBuilding, faCircleCheck, faHourglassHalf } from '@fortawesome/free-solid-svg-icons'
import { useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router-dom'
import type { Establishment, EstablishmentCategory } from '@/domain/types'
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
import { matches } from '@/lib/text'
import { EstablishmentReviewActions } from '../components/catalog/EstablishmentReviewActions'
import { ExportButton, ListToolbar } from '../components/ListToolbar'
import { ThumbCell } from '../components/Thumb'
import { ADMIN_QK, useUrlFilters } from '../hooks'
import { ADMIN_PATHS } from '../nav'
import { fetchEstablishments } from '../services/catalog'
import { datedName, downloadCsv } from '../utils/csv'
import { keyOptions, statusOptions } from '../utils/options'

const CATEGORIES: EstablishmentCategory[] = ['hotel', 'residence', 'guesthouse', 'apartment', 'villa', 'ecolodge']

// Établissements : file de validation (plus anciens d'abord) et liste complète filtrable
export function EstablishmentsPage() {
  const { t } = useTranslation('admin')
  const { filters, setFilter, activeCount } = useUrlFilters({ tab: '', q: '', status: '', category: '', city: '' })
  const [, setParams] = useSearchParams()
  const query = useQuery({ queryKey: [ADMIN_QK, 'establishments'], queryFn: fetchEstablishments })
  const all = query.data

  // Sans onglet explicite : liste complète si un filtre de statut est passé, sinon file de validation
  const tab = filters.tab || (filters.status || filters.category || filters.city ? 'all' : 'queue')
  const queue = useMemo(() => (all ?? []).filter((e) => e.status === 'pending').sort((a, b) => a.updatedAt.localeCompare(b.updatedAt)), [all])
  const cities = useMemo(() => [...new Set((all ?? []).map((e) => e.city))].sort(), [all])

  // Répartition du catalogue par statut (données non filtrées)
  const stats = useMemo(() => {
    const list = all ?? []
    const online = list.filter((e) => e.status === 'approved')
    return {
      total: list.length,
      avgPrice: online.length ? Math.round(online.reduce((s, e) => s + e.pricePerNight, 0) / online.length) : 0,
      online: online.length,
      capacity: online.reduce((s, e) => s + e.capacity, 0),
      suspended: list.filter((e) => e.status === 'suspended').length,
      disabled: list.filter((e) => e.status === 'disabled').length,
    }
  }, [all])
  const show = (n: number) => (all ? formatNumber(n) : '—')
  const allHref = (status?: string) => `${ADMIN_PATHS.establishments}?tab=all${status ? `&status=${status}` : ''}`

  const rows = useMemo(
    () =>
      all?.filter(
        (e) =>
          matches(filters.q, e.name, e.partnerName, e.city) &&
          (!filters.status || e.status === filters.status) &&
          (!filters.category || e.category === filters.category) &&
          (!filters.city || e.city === filters.city),
      ),
    [all, filters.q, filters.status, filters.category, filters.city],
  )

  const nameColumn: Column<Establishment> = {
    key: 'name',
    header: t('establishments.columns.name'),
    cell: (e) => <ThumbCell src={e.coverUrl} title={e.name} subtitle={t(`common:domain.categories.${e.category}`)} />,
    sortValue: (e) => e.name,
  }
  const partnerColumn: Column<Establishment> = {
    key: 'partner',
    header: t('common.partner'),
    cell: (e) => (
      <Link to={ADMIN_PATHS.partner(e.partnerId)} className="font-medium text-navy-600 hover:text-brand-600 hover:underline">
        {e.partnerName}
      </Link>
    ),
    sortValue: (e) => e.partnerName,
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
    { key: 'submitted', header: t('establishments.columns.submitted'), cell: (e) => formatRelative(e.updatedAt), sortValue: (e) => e.updatedAt, hideBelow: 'sm' },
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
    { key: 'city', header: t('common.city'), cell: (e) => e.city, sortValue: (e) => e.city, hideBelow: 'lg' },
    { key: 'price', header: t('establishments.columns.price'), cell: (e) => formatAmount(e.pricePerNight), sortValue: (e) => e.pricePerNight, align: 'right', hideBelow: 'md' },
    { key: 'updated', header: t('common.updatedAt'), cell: (e) => formatDate(e.updatedAt), sortValue: (e) => e.updatedAt, hideBelow: 'lg' },
    { key: 'status', header: t('common.status'), cell: (e) => <StatusBadge family="establishment" status={e.status} />, sortValue: (e) => e.status },
  ]

  const exportCsv = () =>
    downloadCsv(
      datedName('etablissements'),
      [t('establishments.columns.name'), t('establishments.columns.category'), t('common.city'), t('common.partner'), t('establishments.columns.price'), t('establishments.columns.capacity'), t('common.status'), t('common.updatedAt')],
      (rows ?? []).map((e) => [e.name, t(`common:domain.categories.${e.category}`), e.city, e.partnerName, e.pricePerNight, e.capacity, t(`common:status.establishment.${e.status}`), e.updatedAt]),
    )

  return (
    <>
      <PageHeader title={t('establishments.title')} subtitle={t('establishments.subtitle')} />
      <StatGrid>
        <StatCard
          label={t('establishments.stats.total')}
          value={show(stats.total)}
          icon={faBuilding}
          hint={stats.online ? t('establishments.stats.avgPriceHint', { amount: formatAmount(stats.avgPrice) }) : undefined}
          to={allHref()}
          accent="navy"
        />
        <StatCard
          label={t('establishments.stats.online')}
          value={show(stats.online)}
          icon={faCircleCheck}
          hint={all ? t('establishments.stats.capacityHint', { capacity: formatNumber(stats.capacity) }) : undefined}
          to={allHref('approved')}
          accent="turquoise"
        />
        <StatCard
          label={t('establishments.stats.pending')}
          value={show(queue.length)}
          icon={faHourglassHalf}
          hint={queue[0] ? t('establishments.stats.pendingHint', { age: formatRelative(queue[0].updatedAt) }) : undefined}
          tone={queue.length ? 'warning' : 'default'}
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
          { key: 'queue', label: t('establishments.tabs.queue'), count: all ? queue.length : undefined },
          { key: 'all', label: t('establishments.tabs.all'), count: all?.length },
        ]}
      />

      {tab === 'queue' ? (
        <Card>
          <DataTable
            rows={all ? queue : undefined}
            loading={query.isPending}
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
          <ListToolbar activeCount={activeCount - (filters.tab ? 1 : 0)} onReset={() => setParams({ tab: 'all' }, { replace: true })} actions={<ExportButton onExport={exportCsv} />}>
            <SearchInput value={filters.q} onChange={(v) => setFilter('q', v)} placeholder={t('establishments.searchPlaceholder')} />
            <FilterSelect label={t('common.status')} value={filters.status} onChange={(e) => setFilter('status', e.target.value)} options={statusOptions(t, 'establishment')} />
            <FilterSelect
              label={t('establishments.columns.category')}
              value={filters.category}
              onChange={(e) => setFilter('category', e.target.value)}
              options={keyOptions(t, CATEGORIES, 'common:domain.categories', t('establishments.allCategories'))}
            />
            <FilterSelect
              label={t('common.city')}
              value={filters.city}
              onChange={(e) => setFilter('city', e.target.value)}
              options={[{ value: '', label: t('establishments.allCities') }, ...cities.map((c) => ({ value: c, label: c }))]}
            />
          </ListToolbar>
          <DataTable
            rows={rows}
            loading={query.isPending}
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
