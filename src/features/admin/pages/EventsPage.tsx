import { faCalendarDays, faCheck, faHourglassHalf, faSackDollar, faTicket, faXmark } from '@fortawesome/free-solid-svg-icons'
import { useQuery } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { PdEvent } from '@/domain/types'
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
import { formatAmount, formatDateRange, formatNumber, formatPercent } from '@/lib/format'
import { matches } from '@/lib/text'
import { EventPanel, ticketTotals } from '../components/catalog/EventPanel'
import { AdminConfirm, ReasonDialog } from '../components/Dialogs'
import { ExportButton, ListToolbar } from '../components/ListToolbar'
import { ThumbCell } from '../components/Thumb'
import { Toggle } from '../components/Toggle'
import { ADMIN_QK, useAdminMutation, useCan, useDialog, useUrlFilters } from '../hooks'
import { ADMIN_PATHS } from '../nav'
import { fetchEvents, reviewEvent, setEventFeatured } from '../services/catalog'
import { datedName, downloadCsv } from '../utils/csv'
import { statusOptions } from '../utils/options'

type Review = { event: PdEvent; decision: 'validate' | 'reject' }

// Événements : validation, mise en avant sur l'accueil, billetterie et quotas d'hébergements
export function EventsPage() {
  const { t } = useTranslation('admin')
  const can = useCan()
  const { filters, setFilter, reset, activeCount } = useUrlFilters({ q: '', status: '', featured: '' })
  const query = useQuery({ queryKey: [ADMIN_QK, 'events'], queryFn: fetchEvents })

  const panel = useDialog<string>()
  const [shownId, setShownId] = useState<string | null>(null)
  if (panel.value && panel.value !== shownId) setShownId(panel.value)
  const shown = query.data?.find((e) => e.id === shownId)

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

  const pendingCount = query.data?.filter((e) => e.status === 'pending').length ?? 0
  const rows = useMemo(
    () =>
      query.data?.filter(
        (e) =>
          matches(filters.q, e.title, e.organizerName, e.city, e.venue) &&
          (!filters.status || e.status === filters.status) &&
          (filters.featured !== '1' || e.featured),
      ),
    [query.data, filters.q, filters.status, filters.featured],
  )

  const columns: Column<PdEvent>[] = [
    {
      key: 'title',
      header: t('events.columns.title'),
      cell: (e) => <ThumbCell src={e.coverUrl} title={e.title} subtitle={`${e.venue} · ${e.city}`} />,
      sortValue: (e) => e.title,
    },
    { key: 'date', header: t('events.columns.dates'), cell: (e) => formatDateRange(e.startAt, e.endAt), sortValue: (e) => e.startAt, hideBelow: 'md' },
    { key: 'organizer', header: t('events.columns.organizer'), cell: (e) => e.organizerName, sortValue: (e) => e.organizerName, hideBelow: 'lg' },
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
      sortValue: (e) => ticketTotals(e).sold,
      hideBelow: 'sm',
    },
    { key: 'status', header: t('common.status'), cell: (e) => <StatusBadge family="event" status={e.status} />, sortValue: (e) => e.status },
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
          <Button size="sm" variant="ghost" onClick={() => panel.open(e.id)}>
            {t('common:actions.details')}
          </Button>
        </div>
      ),
    },
  ]

  const exportCsv = () =>
    downloadCsv(
      datedName('evenements'),
      [t('events.columns.title'), t('events.columns.category'), t('events.columns.start'), t('common.city'), t('events.columns.organizer'), t('events.columns.sold'), t('events.columns.capacity'), t('events.columns.revenue'), t('common.status'), t('events.columns.featured')],
      (rows ?? []).map((e) => {
        const tot = ticketTotals(e)
        return [e.title, t(`common:domain.eventCategories.${e.category}`), e.startAt, e.city, e.organizerName, tot.sold, tot.capacity, tot.revenue, t(`common:status.event.${e.status}`), e.featured ? t('common.yes') : t('common.no')]
      }),
    )

  const featuredCount = query.data?.filter((e) => e.featured).length ?? 0
  const totalRevenue = query.data?.reduce((s, e) => s + ticketTotals(e).revenue, 0) ?? 0

  // Répartition par statut et billetterie (données non filtrées)
  const stats = useMemo(() => {
    const list = query.data ?? []
    const tickets = list.map(ticketTotals)
    return {
      published: list.filter((e) => e.status === 'published').length,
      soldOut: list.filter((e) => e.status === 'soldOut').length,
      sold: tickets.reduce((s, x) => s + x.sold, 0),
      capacity: tickets.reduce((s, x) => s + x.capacity, 0),
    }
  }, [query.data])
  const show = (n: number) => (query.data ? formatNumber(n) : '—')

  return (
    <>
      <PageHeader
        title={t('events.title')}
        subtitle={query.data ? t('events.subtitle', { featured: featuredCount, revenue: formatAmount(totalRevenue) }) : undefined}
      />
      <StatGrid>
        <StatCard
          label={t('events.stats.total')}
          value={show(query.data?.length ?? 0)}
          icon={faCalendarDays}
          hint={featuredCount ? t('events.stats.featuredHint', { count: featuredCount }) : undefined}
          to={featuredCount ? `${ADMIN_PATHS.events}?featured=1` : ADMIN_PATHS.events}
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
          value={query.data ? formatAmount(totalRevenue) : '—'}
          icon={faSackDollar}
          hint={
            query.data
              ? t('events.stats.ticketsHint', { sold: formatNumber(stats.sold), percent: formatPercent(stats.capacity ? stats.sold / stats.capacity : 0) })
              : undefined
          }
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
          <SearchInput value={filters.q} onChange={(v) => setFilter('q', v)} placeholder={t('events.searchPlaceholder')} />
          <FilterSelect label={t('common.status')} value={filters.status} onChange={(e) => setFilter('status', e.target.value)} options={statusOptions(t, 'event')} />
          <FilterSelect
            label={t('events.columns.featured')}
            value={filters.featured}
            onChange={(e) => setFilter('featured', e.target.value)}
            options={[
              { value: '', label: t('events.featuredAll') },
              { value: '1', label: t('events.featuredOnly') },
            ]}
          />
        </ListToolbar>
        <DataTable rows={rows} loading={query.isPending} columns={columns} rowKey={(e) => e.id} empty={<EmptyState title={t('common:states.noResults')} />} />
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
