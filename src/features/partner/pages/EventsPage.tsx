import { faCalendarDays, faCoins, faLayerGroup, faLocationDot, faPlus, faTicket } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { FilterSelect } from '@/components/forms/inputs'
import { SearchInput } from '@/components/forms/SearchInput'
import { StatusBadge } from '@/components/ui/Badge'
import { Card } from '@/components/ui/Card'
import { ListFooter } from '@/components/ui/DataTable'
import { EmptyState } from '@/components/ui/EmptyState'
import { PageHeader } from '@/components/ui/PageHeader'
import { ProgressBar } from '@/components/ui/ProgressBar'
import { QueryState } from '@/components/ui/QueryState'
import { Skeleton } from '@/components/ui/Skeleton'
import { StatCard, StatGrid } from '@/components/ui/StatCard'
import type { EventStatus } from '@/domain/types'
import { useListParams } from '@/hooks/useListParams'
import { cn } from '@/lib/cn'
import { formatAmount, formatDateRange, formatNumber, formatPercent } from '@/lib/format'
import { LinkButton } from '../components/LinkButton'
import { usePartnerAccess } from '../hooks/usePartnerAccess'
import { PARTNER_PATHS } from '../nav'
import { eventTotals, fetchMyEventsPage, fetchMyEventsSummary } from '../services/events'

const STATUSES: EventStatus[] = ['draft', 'pending', 'published', 'soldOut', 'ended', 'cancelled']
const SORTS = ['-startAt', 'startAt', '-createdAt'] as const

// Événements de l'organisateur (CDC §15.3) : liste paginée par l'API, filtre statut, recherche et tri dans l'URL
export function EventsPage() {
  const { t } = useTranslation('partner')
  const { user, canEdit, editHint } = usePartnerAccess()
  const list = useListParams({ filters: { status: '' }, pageSize: 12, sort: '-startAt' })
  const query = useQuery({ queryKey: ['partner', 'events', user.id, list.params], queryFn: () => fetchMyEventsPage(user.id, list.params), placeholderData: keepPreviousData })
  // Indicateurs de billetterie sur l'ensemble des événements, indépendants des filtres
  const summary = useQuery({ queryKey: ['partner', 'events', user.id, 'summary'], queryFn: () => fetchMyEventsSummary(user.id) })
  const s = summary.data

  return (
    <>
      <PageHeader
        title={t('events.title')}
        subtitle={t('events.subtitle')}
        actions={
          <LinkButton to={PARTNER_PATHS.newEvent} icon={faPlus} disabled={!canEdit} title={editHint}>
            {t('events.new')}
          </LinkButton>
        }
      />
      <StatGrid>
        <StatCard
          label={t('events.stats.total')}
          value={s ? formatNumber(s.total) : '—'}
          icon={faLayerGroup}
          hint={s ? t('events.stats.totalHint', { drafts: s.byStatus.draft ?? 0, pending: s.byStatus.pending ?? 0 }) : undefined}
          accent="brand"
        />
        <StatCard
          label={t('events.stats.upcoming')}
          value={s ? formatNumber(s.upcoming) : '—'}
          icon={faCalendarDays}
          hint={s?.byStatus.soldOut ? t('events.stats.upcomingHint', { count: s.byStatus.soldOut }) : undefined}
          accent="turquoise"
        />
        <StatCard
          label={t('events.stats.sold')}
          value={s ? formatNumber(s.ticketsSold) : '—'}
          icon={faTicket}
          hint={s ? t('events.stats.fillRate', { rate: formatPercent(s.capacity ? s.ticketsSold / s.capacity : 0) }) : undefined}
          accent="navy"
        />
        <StatCard label={t('events.stats.revenue')} value={s ? formatAmount(s.revenue) : '—'} icon={faCoins} hint={t('events.stats.revenueHint')} accent="amber" />
      </StatGrid>

      <div className="mb-5 flex flex-wrap items-center gap-3">
        <SearchInput value={list.q} onChange={list.setQ} placeholder={t('events.search')} className="min-w-64 flex-1 sm:max-w-sm" />
        <FilterSelect
          label={t('events.filterStatus')}
          value={list.filters.status}
          onChange={(e) => list.setFilter('status', e.target.value)}
          options={[{ value: '', label: t('events.allStatuses') }, ...STATUSES.map((st) => ({ value: st, label: t(`common:status.event.${st}`) }))]}
        />
        <FilterSelect label={t('events.sort.label')} value={list.sort ?? '-startAt'} onChange={(e) => list.setSort(e.target.value)} options={SORTS.map((k) => ({ value: k, label: t(`events.sort.${k}`) }))} />
      </div>

      <QueryState
        query={query}
        skeleton={
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-80" />
            ))}
          </div>
        }
      >
        {(page) =>
          page.items.length === 0 ? (
            <Card>
              <EmptyState icon={faTicket} title={list.activeCount ? t('common:states.noResults') : t('events.empty')} />
            </Card>
          ) : (
            <div className={cn('space-y-6 transition-opacity', query.isFetching && 'opacity-60')}>
              <ul className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
                {page.items.map((e) => {
                  const totals = eventTotals(e)
                  return (
                    <li key={e.id}>
                      <Link to={PARTNER_PATHS.event(e.id)} className="group block overflow-hidden rounded-3xl bg-white shadow-card ring-1 ring-navy-100/40 transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-navy-700/10">
                        <div className="relative aspect-[16/9] bg-navy-50">
                          {e.coverUrl && <img src={e.coverUrl} alt="" className="size-full object-cover transition-transform duration-500 group-hover:scale-[1.03]" />}
                          <StatusBadge family="event" status={e.status} className="absolute top-3 left-3 bg-white/95" />
                        </div>
                        <div className="p-5">
                          <p className="text-xs font-semibold tracking-wide text-brand-600 uppercase">{t(`common:domain.eventCategories.${e.category}`)}</p>
                          <h2 className="mt-1 font-display text-lg font-bold text-navy-700">{e.title}</h2>
                          {e.titleEn && <p className="text-sm text-navy-400">{e.titleEn}</p>}
                          <p className="mt-1 text-sm text-navy-500">{formatDateRange(e.startAt, e.endAt)}</p>
                          <p className="mt-0.5 flex items-center gap-1.5 text-sm text-navy-400">
                            <FontAwesomeIcon icon={faLocationDot} className="text-xs" />
                            {e.venue}, {e.city}
                          </p>
                          <div className="mt-4">
                            <div className="mb-1.5 flex justify-between text-xs text-navy-500">
                              <span>{t('events.sold', { sold: formatNumber(totals.sold), capacity: formatNumber(totals.capacity) })}</span>
                              <span className="font-semibold">{e.isFree ? t('events.free') : formatAmount(totals.revenue)}</span>
                            </div>
                            <ProgressBar value={totals.sold} max={totals.capacity} tone={totals.sold >= totals.capacity ? 'brand' : 'navy'} label={e.title} />
                          </div>
                        </div>
                      </Link>
                    </li>
                  )
                })}
              </ul>
              <ListFooter total={page.total} page={list.page} pageSize={list.pageSize} count={page.items.length} onPageChange={list.setPage} onPageSizeChange={list.setPageSize} />
            </div>
          )
        }
      </QueryState>
    </>
  )
}
