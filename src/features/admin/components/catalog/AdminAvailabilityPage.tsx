import { faCalendarDays } from '@fortawesome/free-solid-svg-icons'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { inputClass } from '@/components/forms/Field'
import { FilterSelect } from '@/components/forms/inputs'
import { SearchInput } from '@/components/forms/SearchInput'
import { Alert } from '@/components/ui/Alert'
import { Card } from '@/components/ui/Card'
import { ListFooter } from '@/components/ui/DataTable'
import { EmptyState } from '@/components/ui/EmptyState'
import { PageHeader } from '@/components/ui/PageHeader'
import { Skeleton } from '@/components/ui/Skeleton'
import { useListParams } from '@/hooks/useListParams'
import { cn } from '@/lib/cn'
import { ADMIN_QK } from '../../hooks'
import { ADMIN_PATHS } from '../../nav'
import { AVAILABILITY_MAX_DAYS, fetchAvailabilityPage } from '../../services/catalog'
import { fetchPartnersPage, partnerName } from '../../services/partners'
import { fetchPlaces } from '../../services/referential'
import { ListToolbar } from '../ListToolbar'
import { AvailabilityGrid, AvailabilityLegend, daysBetween } from './AvailabilityGrid'

/** Plage par défaut : aujourd'hui et les 13 jours suivants */
function defaultRange() {
  const from = new Date()
  const to = new Date()
  to.setDate(from.getDate() + 13)
  return { from: from.toLocaleDateString('en-CA'), to: to.toLocaleDateString('en-CA') }
}

const isDay = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s)

// Disponibilités de tous les établissements (CDC §5) : plage de dates, filtres, grille par établissement paginée par l'API
export function AdminAvailabilityPage() {
  const { t } = useTranslation('admin')
  const [defaults] = useState(defaultRange)
  const list = useListParams({ filters: { from: defaults.from, to: defaults.to, city: '', partnerId: '' }, pageSize: 10 })
  const { filters, q, setFilter, setQ, reset, activeCount } = list

  const days = useMemo(() => (isDay(filters.from) && isDay(filters.to) && filters.from <= filters.to ? daysBetween(filters.from, filters.to) : []), [filters.from, filters.to])
  const rangeError = !isDay(filters.from) || !isDay(filters.to) || filters.from > filters.to ? t('establishments.availability.rangeInvalid') : days.length > AVAILABILITY_MAX_DAYS ? t('establishments.availability.rangeTooLong', { max: AVAILABILITY_MAX_DAYS }) : undefined

  const query = useQuery({
    queryKey: [ADMIN_QK, 'availability', list.params],
    queryFn: () => fetchAvailabilityPage({ ...list.params, from: filters.from, to: filters.to }),
    placeholderData: keepPreviousData,
    enabled: !rangeError,
  })

  // Listes de référence des filtres (modules référentiel / partenaires : silencieux si refusés)
  const places = useQuery({ queryKey: [ADMIN_QK, 'places'], queryFn: () => fetchPlaces().catch(() => []) })
  const cities = useMemo(() => [...new Set((places.data ?? []).filter((p) => p.kind === 'city').map((p) => p.name))].sort(), [places.data])
  const partners = useQuery({
    queryKey: [ADMIN_QK, 'partners', 'hosts'],
    queryFn: () => fetchPartnersPage({ activity: 'host', pageSize: 100, sort: 'companyName' }).catch(() => ({ items: [], total: 0, page: 1, pageSize: 100 })),
  })

  const rows = query.data?.items

  return (
    <>
      <PageHeader
        icon={faCalendarDays}
        title={t('establishments.availability.title')}
        subtitle={t('establishments.availability.subtitle')}
        breadcrumb={[{ label: t('establishments.title'), to: ADMIN_PATHS.establishments }, { label: t('establishments.availability.title') }]}
        meta={<AvailabilityLegend />}
      />
      <Card>
        <ListToolbar activeCount={activeCount} onReset={reset}>
          <SearchInput value={q} onChange={setQ} placeholder={t('establishments.searchPlaceholder')} />
          <label className="flex items-center gap-2 text-sm text-navy-400">
            {t('establishments.availability.from')}
            <input type="date" value={filters.from} onChange={(e) => setFilter('from', e.target.value)} className={cn(inputClass, 'h-10 w-auto px-3 text-sm')} aria-invalid={Boolean(rangeError)} />
          </label>
          <label className="flex items-center gap-2 text-sm text-navy-400">
            {t('establishments.availability.to')}
            <input type="date" value={filters.to} onChange={(e) => setFilter('to', e.target.value)} className={cn(inputClass, 'h-10 w-auto px-3 text-sm')} aria-invalid={Boolean(rangeError)} />
          </label>
          {(cities.length > 0 || filters.city) && (
            <FilterSelect
              label={t('common.city')}
              value={filters.city}
              onChange={(e) => setFilter('city', e.target.value)}
              options={[{ value: '', label: t('establishments.allCities') }, ...[...new Set([...cities, ...(filters.city ? [filters.city] : [])])].map((c) => ({ value: c, label: c }))]}
            />
          )}
          {(partners.data?.items.length ?? 0) > 0 && (
            <FilterSelect
              label={t('common.partner')}
              value={filters.partnerId}
              onChange={(e) => setFilter('partnerId', e.target.value)}
              options={[{ value: '', label: t('penalties.allPartners') }, ...(partners.data?.items ?? []).map((p) => ({ value: p.user.id, label: partnerName(p.user) }))]}
            />
          )}
        </ListToolbar>

        <div className="space-y-4 px-4 pb-5 sm:px-5">
          {rangeError ? (
            <Alert tone="warning">{rangeError}</Alert>
          ) : query.isPending ? (
            <>
              <Skeleton className="h-32 w-full rounded-2xl" />
              <Skeleton className="h-32 w-full rounded-2xl" />
            </>
          ) : query.isError ? (
            <Alert tone="danger">{t('common:states.error')}</Alert>
          ) : rows && rows.length === 0 ? (
            <EmptyState title={t('common:states.noResults')} />
          ) : (
            <div className={cn('space-y-4', query.isFetching && 'opacity-60 transition-opacity')}>{rows?.map((row) => <AvailabilityGrid key={row.id} row={row} days={days} />)}</div>
          )}
        </div>
        {query.data && rows?.length ? (
          <ListFooter className="border-t border-navy-100/50 px-6 py-4" total={query.data.total} page={list.page} pageSize={list.pageSize} count={rows.length} onPageChange={list.setPage} onPageSizeChange={list.setPageSize} />
        ) : null}
      </Card>
    </>
  )
}
