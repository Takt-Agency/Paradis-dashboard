import { faCalendarDays, faCheck, faHourglassHalf, faSackDollar, faTicket, faXmark } from '@fortawesome/free-solid-svg-icons'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { PdEvent } from '@/domain/types'
import { useListParams } from '@/hooks/useListParams'
import { FilterSelect } from '@/components/forms/inputs'
import { SearchInput } from '@/components/forms/SearchInput'
import { Alert } from '@/components/ui/Alert'
import { StatusBadge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { DataTable, type Column } from '@/components/ui/DataTable'
import { EmptyState } from '@/components/ui/EmptyState'
import { PageHeader } from '@/components/ui/PageHeader'
import { ProgressBar } from '@/components/ui/ProgressBar'
import { StatCard, StatGrid } from '@/components/ui/StatCard'
import { formatAmount, formatDateRange, formatNumber } from '@/lib/format'
import { EventPanel, ticketTotals } from '../components/catalog/EventPanel'
import { ParticipantsExportMenu } from '../components/catalog/ParticipantsExportMenu'
import { AdminConfirm, ReasonDialog } from '../components/Dialogs'
import { ExportButton, ListToolbar } from '../components/ListToolbar'
import { ThumbCell } from '../components/Thumb'
import { Toggle } from '../components/Toggle'
import { ADMIN_QK, useAdminMutation, useCan, useDialog } from '../hooks'
import { ADMIN_PATHS } from '../nav'
import { fetchEventsFiltered, fetchEventsPage, fetchEventsSummary, reviewEvent, setEventFeatured } from '../services/catalog'
import { datedName, downloadCsv } from '../utils/csv'
import { statusOptions } from '../utils/options'

type Review = { event: PdEvent; decision: 'validate' | 'reject' }

// Événements : liste paginée par l'API (filtres dans l'URL), validation, mise en avant, billetterie et quotas
export function EventsPage() {
  const { t } = useTranslation('admin')
  const can = useCan()
  const list = useListParams({ filters: { status: '', featured: '' } })
  const { filters, q, setFilter, setQ, reset, activeCount } = list
  const query = useQuery({ queryKey: [ADMIN_QK, 'events', list.params], queryFn: () => fetchEventsPage(list.params), placeholderData: keepPreviousData })
  const rows = query.data?.items

  const panel = useDialog<string>()
  const [shownId, setShownId] = useState<string | null>(null)
  if (panel.value && panel.value !== shownId) setShownId(panel.value)
  const shown = rows?.find((e) => e.id === shownId)

  const review = useDialog<Review>()
  const [lastReview, setLastReview] = useState<Review | null>(null)
  if (review.value && review.value !== lastReview) setLastReview(review.value)

  const reviewMutation = useAdminMutation(reviewEvent, {
    success: (_, v) => t(`events.done.${v.decision}`),
    onSuccess: review.close,
  })
  const featureMutation = useAdminMutation(setEventFeatured, {
    success: (_, v) => t(v.featured ? 'events.done.featured' : 'events.done.unfeatured'),
  })

  // Répartition par statut et billetterie (données non filtrées)
  const summary = useQuery({ queryKey: [ADMIN_QK, 'events', 'summary'], queryFn: fetchEventsSummary })
  const s = summary.data
  const pendingCount = s?.byStatus.pending ?? 0

  const columns: Column<PdEvent>[] = [
    {
      key: 'title',
      header: t('events.columns.title'),
      cell: (e) => (
        <ThumbCell
          src={e.coverUrl}
          title={
            <>
              {e.title}
              {e.titleEn && e.titleEn !== e.title && (
                <span className="ml-2 font-normal text-navy-400" lang="en">
                  {e.titleEn}
                </span>
              )}
            </>
          }
          subtitle={`${e.venue} · ${e.city}`}
        />
      ),
      sortKey: 'title',
    },
    { key: 'date', header: t('events.columns.dates'), cell: (e) => formatDateRange(e.startAt, e.endAt), sortKey: 'startAt', hideBelow: 'md' },
    { key: 'organizer', header: t('events.columns.organizer'), cell: (e) => e.organizerName, hideBelow: 'lg' },
    {
      key: 'tickets',
      header: t('events.columns.tickets'),
      cell: (e) => {
        const tot = ticketTotals(e)
        return (
          <div className="w-36">
            <p className="text-xs text-navy-500">
              {formatNumber(tot.sold)} / {formatNumber(tot.capacity)}
            </p>
            <ProgressBar className="mt-1" value={tot.sold} max={tot.capacity} tone={tot.sold >= tot.capacity ? 'brand' : 'navy'} label={t('events.columns.tickets')} />
          </div>
        )
      },
      hideBelow: 'sm',
    },
    { key: 'status', header: t('common.status'), cell: (e) => <StatusBadge family="event" status={e.status} /> },
    {
      key: 'featured',
      header: t('events.columns.featured'),
      cell: (e) => (
        <Toggle
          checked={e.featured}
          disabled={!can('catalog', 'manage') || featureMutation.isPending || e.status !== 'published'}
          onChange={(featured) => featureMutation.mutate({ id: e.id, featured })}
          label={<span className="sr-only">{t('events.featureLabel', { name: e.title })}</span>}
        />
      ),
      hideBelow: 'md',
    },
    {
      key: 'actions',
      header: t('common.actions'),
      align: 'right',
      cell: (e) => (
        <div className="flex justify-end gap-2">
          {e.status === 'pending' && can('catalog', 'validate') && (
            <>
              <Button size="sm" icon={faCheck} onClick={() => review.open({ event: e, decision: 'validate' })}>
                {t('common:actions.approve')}
              </Button>
              <Button size="sm" variant="outline" icon={faXmark} onClick={() => review.open({ event: e, decision: 'reject' })}>
                {t('common:actions.reject')}
              </Button>
            </>
          )}
          <ParticipantsExportMenu event={e} />
          <Button size="sm" variant="ghost" onClick={() => panel.open(e.id)}>
            {t('common:actions.details')}
          </Button>
        </div>
      ),
    },
  ]

  // Export de toutes les lignes correspondant aux filtres (pas seulement la page affichée)
  const exportCsv = async () =>
    downloadCsv(
      datedName('evenements'),
      [t('events.columns.title'), t('events.columns.category'), t('events.columns.start'), t('common.city'), t('events.columns.organizer'), t('events.columns.sold'), t('events.columns.capacity'), t('events.columns.revenue'), t('common.status'), t('events.columns.featured')],
      (await fetchEventsFiltered(list.params)).map((e) => {
        const tot = ticketTotals(e)
        return [e.titleEn ? `${e.title} / ${e.titleEn}` : e.title, t(`common:domain.eventCategories.${e.category}`), e.startAt, e.city, e.organizerName, tot.sold, tot.capacity, tot.revenue, t(`common:status.event.${e.status}`), e.featured ? t('common.yes') : t('common.no')]
      }),
    )

  const featuredCount = s?.featured ?? 0
  const totalRevenue = s?.ticketRevenue ?? 0
  const stats = { published: s?.byStatus.published ?? 0, soldOut: s?.byStatus.soldOut ?? 0, sold: s?.ticketsSold ?? 0 }
  const show = (n: number) => (s ? formatNumber(n) : '—')

  return (
    <>
      <PageHeader
        title={t('events.title')}
        subtitle={s ? t('events.subtitle', { featured: featuredCount, revenue: formatAmount(totalRevenue) }) : undefined}
      />
      <StatGrid>
        <StatCard
          label={t('events.stats.total')}
          value={show(s?.total ?? 0)}
          icon={faCalendarDays}
          hint={featuredCount ? t('events.stats.featuredHint', { count: featuredCount }) : undefined}
          to={featuredCount ? `${ADMIN_PATHS.events}?featured=true` : ADMIN_PATHS.events}
          accent="navy"
        />
        <StatCard
          label={t('events.stats.published')}
          value={show(stats.published)}
          icon={faTicket}
          hint={stats.soldOut ? t('events.stats.soldOutHint', { count: stats.soldOut }) : undefined}
          to={`${ADMIN_PATHS.events}?status=published`}
          accent="turquoise"
        />
        <StatCard
          label={t('events.stats.pending')}
          value={show(pendingCount)}
          icon={faHourglassHalf}
          hint={pendingCount ? t('events.stats.pendingHint') : undefined}
          tone={pendingCount ? 'warning' : 'default'}
          to={`${ADMIN_PATHS.events}?status=pending`}
          accent="amber"
        />
        <StatCard
          label={t('events.stats.revenue')}
          value={s ? formatAmount(totalRevenue) : '—'}
          icon={faSackDollar}
          hint={s ? t('events.stats.soldHint', { sold: formatNumber(stats.sold) }) : undefined}
          accent="brand"
        />
      </StatGrid>

      {pendingCount > 0 && filters.status !== 'pending' && (
        <Alert
          tone="warning"
          className="mb-6"
          title={t('events.pendingAlert', { count: pendingCount })}
          action={
            <Button size="sm" variant="outline" onClick={() => setFilter('status', 'pending')}>
              {t('common:actions.view')}
            </Button>
          }
        />
      )}

      <Card>
        <ListToolbar activeCount={activeCount} onReset={reset} actions={<ExportButton onExport={exportCsv} />}>
          <SearchInput value={q} onChange={setQ} placeholder={t('events.searchPlaceholder')} />
          <FilterSelect label={t('common.status')} value={filters.status} onChange={(e) => setFilter('status', e.target.value)} options={statusOptions(t, 'event')} />
          <FilterSelect
            label={t('events.columns.featured')}
            value={filters.featured}
            onChange={(e) => setFilter('featured', e.target.value)}
            options={[
              { value: '', label: t('events.featuredAll') },
              { value: 'true', label: t('events.featuredOnly') },
              { value: 'false', label: t('events.featuredNot') },
            ]}
          />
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
          columns={columns}
          rowKey={(e) => e.id}
          empty={<EmptyState title={t('common:states.noResults')} />}
        />
      </Card>

      <EventPanel event={shown} open={panel.isOpen} onClose={panel.close} />

      <AdminConfirm
        open={review.value?.decision === 'validate'}
        onClose={review.close}
        onConfirm={() => lastReview && reviewMutation.mutate({ id: lastReview.event.id, decision: 'validate' })}
        title={t('events.dialogs.validateTitle', { name: lastReview?.event.title })}
        confirmLabel={t('common:actions.approve')}
        loading={reviewMutation.isPending}
      >
        <p className="text-sm text-navy-500">{t('events.dialogs.validateBody')}</p>
      </AdminConfirm>
      <ReasonDialog
        open={review.value?.decision === 'reject'}
        onClose={review.close}
        onConfirm={(reason) => lastReview && reviewMutation.mutate({ id: lastReview.event.id, decision: 'reject', reason })}
        title={t('events.dialogs.rejectTitle', { name: lastReview?.event.title })}
        confirmLabel={t('common:actions.reject')}
        tone="danger"
        loading={reviewMutation.isPending}
      >
        {t('events.dialogs.rejectBody')}
      </ReasonDialog>
    </>
  )
}
