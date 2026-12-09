import { faBuilding, faCalendarDays, faHandshake, faKey } from '@fortawesome/free-solid-svg-icons'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { SearchInput } from '@/components/forms/SearchInput'
import { FilterSelect } from '@/components/forms/inputs'
import { Alert } from '@/components/ui/Alert'
import { StatusBadge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { DataTable, type Column } from '@/components/ui/DataTable'
import { EmptyState } from '@/components/ui/EmptyState'
import { PageHeader } from '@/components/ui/PageHeader'
import { StatCard, StatGrid } from '@/components/ui/StatCard'
import type { PartnerActivity } from '@/domain/types'
import { useListParams } from '@/hooks/useListParams'
import { formatDate, formatNumber } from '@/lib/format'
import { ExportButton, ListToolbar } from '../components/ListToolbar'
import { ActivityBadges, CancellationCounter } from '../components/partners/badges'
import { QueryError } from '../components/partners/QueryError'
import { TextCell } from '../components/Thumb'
import { ADMIN_QK } from '../hooks'
import { ADMIN_PATHS } from '../nav'
import { fetchPartnersFiltered, fetchPartnersPage, fetchPartnersSummary, partnerName, type PartnerSummary } from '../services/partners'
import { datedName, downloadCsv } from '../utils/csv'
import { keyOptions, statusOptions } from '../utils/options'

const ACTIVITIES: PartnerActivity[] = ['host', 'organizer', 'landlord']

// Partenaires : liste paginée par l'API, filtres dans l'URL (statut, activité) ; accès aux fiches
export function PartnersPage() {
  const { t } = useTranslation('admin')
  const list = useListParams({ filters: { status: '', activity: '' } })
  const { filters, q, setFilter, setQ, reset, activeCount } = list
  const query = useQuery({ queryKey: [ADMIN_QK, 'partners', list.params], queryFn: () => fetchPartnersPage(list.params), placeholderData: keepPreviousData })
  const rows = query.data?.items

  // Répartition par statut et activité (données non filtrées) ; seuil d'annulations en indication
  const summary = useQuery({ queryKey: [ADMIN_QK, 'partners', 'summary'], queryFn: fetchPartnersSummary })
  const s = summary.data
  const pendingCount = s?.byStatus.pending ?? 0
  const stats = {
    total: s?.total ?? 0,
    active: s?.byStatus.active ?? 0,
    blocked: s?.byStatus.blocked ?? 0,
    threshold: (s?.atTolerance ?? 0) + (s?.aboveTolerance ?? 0),
    host: s?.byActivity.host ?? 0,
    organizer: s?.byActivity.organizer ?? 0,
    landlord: s?.byActivity.landlord ?? 0,
  }
  const show = (n: number) => (s ? formatNumber(n) : '—')
  const activityCard = (key: PartnerActivity, label: string, icon: typeof faBuilding, accent: 'turquoise' | 'brand' | 'amber') => (
    <StatCard label={label} value={show(stats[key])} icon={icon} to={`${ADMIN_PATHS.partners}?activity=${key}`} accent={accent} />
  )

  const columns: Column<PartnerSummary>[] = [
    {
      key: 'company',
      header: t('partners.columns.company'),
      sortKey: 'name',
      cell: (p) => <TextCell title={partnerName(p.user)} subtitle={`${p.user.firstName} ${p.user.lastName} · ${p.user.email}`} />,
    },
    { key: 'activities', header: t('partners.columns.activities'), hideBelow: 'md', cell: (p) => <ActivityBadges activities={p.user.partner?.activities ?? []} /> },
    { key: 'status', header: t('common.status'), sortKey: 'status', cell: (p) => <StatusBadge family="account" status={p.user.status} /> },
    {
      key: 'cancellations',
      header: t('partners.columns.cancellations'),
      hideBelow: 'sm',
      cell: (p) => <CancellationCounter count={p.user.partner?.cancellationCount ?? 0} tolerance={p.user.partner?.cancellationTolerance ?? 3} />,
    },
    { key: 'createdAt', header: t('partners.columns.createdAt'), sortKey: 'createdAt', hideBelow: 'lg', cell: (p) => formatDate(p.user.createdAt) },
  ]

  // Export de toutes les lignes correspondant aux filtres (pas seulement la page affichée)
  const exportCsv = async () =>
    downloadCsv(
      datedName(t('partners.exportFile')),
      [
        t('partners.columns.company'),
        t('partners.columns.contact'),
        t('common.email'),
        t('partners.columns.activities'),
        t('common.status'),
        t('partners.columns.cancellations'),
        t('partners.columns.createdAt'),
      ],
      (await fetchPartnersFiltered(list.params)).map(({ user: u }) => [
        partnerName(u),
        `${u.firstName} ${u.lastName}`,
        u.email,
        (u.partner?.activities ?? []).map((a) => t(`common:roles.activities.${a}`)).join(', '),
        t(`common:status.account.${u.status}`),
        `${u.partner?.cancellationCount ?? 0}/${u.partner?.cancellationTolerance ?? 3}`,
        u.createdAt.slice(0, 10),
      ]),
    )

  return (
    <>
      <PageHeader title={t('partners.title')} subtitle={t('partners.subtitle')} />
      <StatGrid>
        <StatCard
          label={t('partners.stats.total')}
          value={show(stats.total)}
          icon={faHandshake}
          hint={
            s
              ? stats.threshold > 0
                ? t('partners.stats.thresholdHint', { count: stats.threshold })
                : stats.blocked > 0
                  ? t('partners.stats.blockedHint', { count: stats.blocked })
                  : t('partners.stats.totalHint', { active: formatNumber(stats.active), pending: formatNumber(pendingCount) })
              : undefined
          }
          tone={stats.threshold > 0 ? 'warning' : 'default'}
          to={ADMIN_PATHS.partners}
          accent="navy"
        />
        {activityCard('host', t('partners.stats.hosts'), faBuilding, 'turquoise')}
        {activityCard('organizer', t('partners.stats.organizers'), faCalendarDays, 'brand')}
        {activityCard('landlord', t('partners.stats.landlords'), faKey, 'amber')}
      </StatGrid>
      {pendingCount > 0 && filters.status !== 'pending' && (
        <Alert
          tone="warning"
          className="mb-6"
          title={t('partners.pendingQueue', { count: pendingCount })}
          action={
            <Button size="sm" variant="outline" onClick={() => setFilter('status', 'pending')}>
              {t('partners.showPending')}
            </Button>
          }
        />
      )}
      <Card>
        <ListToolbar activeCount={activeCount} onReset={reset} actions={<ExportButton onExport={exportCsv} />}>
          <SearchInput value={q} onChange={setQ} placeholder={t('partners.searchPlaceholder')} />
          <FilterSelect label={t('common.status')} value={filters.status} onChange={(e) => setFilter('status', e.target.value)} options={statusOptions(t, 'account')} />
          <FilterSelect
            label={t('partners.columns.activities')}
            value={filters.activity}
            onChange={(e) => setFilter('activity', e.target.value)}
            options={keyOptions(t, ACTIVITIES, 'common:roles.activities', t('partners.allActivities'))}
          />
        </ListToolbar>
        <QueryError query={query}>
          <DataTable
            rows={rows}
            columns={columns}
            rowKey={(p) => p.user.id}
            loading={query.isPending}
            fetching={query.isFetching && !query.isPending}
            total={query.data?.total ?? 0}
            page={list.page}
            pageSize={list.pageSize}
            onPageChange={list.setPage}
            onPageSizeChange={list.setPageSize}
            sort={list.sort}
            onSortChange={list.setSort}
            rowHref={(p) => ADMIN_PATHS.partner(p.user.id)}
            empty={<EmptyState title={t('common:states.noResults')} />}
          />
        </QueryError>
      </Card>
    </>
  )
}
