import { faCalendarXmark, faCoins, faGaugeHigh, faTriangleExclamation } from '@fortawesome/free-solid-svg-icons'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { SearchInput } from '@/components/forms/SearchInput'
import { FilterSelect } from '@/components/forms/inputs'
import { Alert } from '@/components/ui/Alert'
import { Badge, StatusBadge } from '@/components/ui/Badge'
import { Card } from '@/components/ui/Card'
import { DataTable, ListFooter, type Column } from '@/components/ui/DataTable'
import { EmptyState } from '@/components/ui/EmptyState'
import { PageHeader } from '@/components/ui/PageHeader'
import { StatCard, StatGrid } from '@/components/ui/StatCard'
import { Tabs } from '@/components/ui/Tabs'
import { useListParams } from '@/hooks/useListParams'
import { formatAmount, formatDate, formatDateTime, formatNumber } from '@/lib/format'
import { matches } from '@/lib/text'
import { ExportButton, ListToolbar } from '../components/ListToolbar'
import { CancellationCounter } from '../components/partners/badges'
import { cancellationObjectLabel, withEventLabels } from '../components/partners/cancellationLabels'
import { CancellationsTable, type PartnerCounter } from '../components/partners/CancellationsTable'
import { QueryError } from '../components/partners/QueryError'
import { TextCell } from '../components/Thumb'
import { ADMIN_QK } from '../hooks'
import { ADMIN_PATHS } from '../nav'
import { fetchBlockLog, fetchCancellationsFiltered, fetchCancellationsPage, fetchCancellationsSummary, fetchPartners, partnerName, type PartnerSummary } from '../services/partners'
import { currentSettings } from '../services/settings'
import type { AuditEntry } from '../types'
import { datedName, downloadCsv } from '../utils/csv'

const TABS = ['partners', 'cancellations', 'blocks'] as const
type Tab = (typeof TABS)[number]

// Annulations et pénalités : compteur par partenaire, annulations paginées par l'API (filtres dans l'URL), journal des blocages
export function PenaltiesPage() {
  const { t } = useTranslation('admin')
  const list = useListParams({ filters: { tab: 'partners', partnerId: '', forceMajeure: '' } })
  const { filters, q, setFilter, setQ, reset } = list
  const tab = (TABS as readonly string[]).includes(filters.tab) ? (filters.tab as Tab) : 'partners'
  // L'onglet n'est pas un paramètre de l'API
  const { tab: _tab, ...apiParams } = list.params
  const activeCount = list.activeCount - (filters.tab !== 'partners' ? 1 : 0)
  const months = currentSettings().partnerCancellationWindowMonths

  // Compteurs par partenaire : liste complète (tri par compteur, non proposé par l'API)
  const partnersQuery = useQuery({ queryKey: [ADMIN_QK, 'partners'], queryFn: fetchPartners })
  const cancellationsQuery = useQuery({
    queryKey: [ADMIN_QK, 'cancellations', apiParams],
    queryFn: () => fetchCancellationsPage(apiParams),
    placeholderData: keepPreviousData,
    enabled: tab === 'cancellations',
  })
  const summary = useQuery({ queryKey: [ADMIN_QK, 'cancellations', 'summary'], queryFn: fetchCancellationsSummary })
  const blocksQuery = useQuery({ queryKey: [ADMIN_QK, 'blockLog'], queryFn: fetchBlockLog, enabled: tab === 'blocks' })

  const partners = partnersQuery.data
  const counters = useMemo(() => {
    const map = new Map<string, PartnerCounter>()
    partners?.forEach((p) =>
      map.set(p.user.id, {
        count: p.user.partner?.cancellationCount ?? 0,
        tolerance: p.user.partner?.cancellationTolerance ?? currentSettings().partnerCancellationTolerance,
        blocked: p.user.status === 'blocked',
      }),
    )
    return map
  }, [partners])

  const tolerance = (p: PartnerSummary) => p.user.partner?.cancellationTolerance ?? currentSettings().partnerCancellationTolerance
  const atRisk = partners?.filter((p) => p.windowCount >= tolerance(p) && p.user.status !== 'blocked') ?? []

  // Synthèse des annulations et pénalités (données non filtrées)
  const s = summary.data
  const stats = {
    total: s?.total ?? 0,
    forceMajeure: s?.forceMajeure ?? 0,
    counted: s?.counted ?? 0,
    due: s?.penaltiesDue.amount ?? 0,
    waived: s?.penaltiesWaived ?? 0,
    blocked: partners?.filter((p) => p.user.status === 'blocked').length ?? 0,
  }
  const showC = (n: number) => (s ? formatNumber(n) : '—')
  const cancellationsHref = (forceMajeure?: boolean) => `${ADMIN_PATHS.penalties}?tab=cancellations${forceMajeure ? '&forceMajeure=true' : ''}`

  const partnerRows = useMemo(
    () => partners?.filter((p) => matches(q, partnerName(p.user), p.user.email)).sort((a, b) => b.windowCount - a.windowCount),
    [partners, q],
  )

  // Annulations d'événement (organisateur) : le titre de l'événement remplace la référence de réservation
  const cancellationRows = useMemo(() => withEventLabels(cancellationsQuery.data?.items, t), [cancellationsQuery.data, t])

  const blockRows = useMemo(() => blocksQuery.data?.filter((e) => matches(q, e.objectLabel, e.actorName, e.reason)), [blocksQuery.data, q])

  const partnerColumns: Column<PartnerSummary>[] = [
    {
      key: 'partner',
      header: t('common.partner'),
      sortValue: (p) => partnerName(p.user),
      cell: (p) => <TextCell title={partnerName(p.user)} subtitle={p.user.email} />,
    },
    {
      key: 'counter',
      header: t('penalties.columns.counter', { months }),
      sortValue: (p) => p.windowCount,
      cell: (p) => <CancellationCounter count={p.windowCount} tolerance={tolerance(p)} />,
    },
    { key: 'due', header: t('penalties.columns.penaltiesDue'), align: 'right', hideBelow: 'sm', sortValue: (p) => p.penaltiesDue, cell: (p) => formatAmount(p.penaltiesDue) },
    { key: 'waived', header: t('penalties.columns.waived'), align: 'right', hideBelow: 'lg', sortValue: (p) => p.waivedCount, cell: (p) => p.waivedCount },
    {
      key: 'last',
      header: t('penalties.columns.lastCancellation'),
      hideBelow: 'md',
      sortValue: (p) => p.lastCancellationAt ?? '',
      cell: (p) => (p.lastCancellationAt ? formatDate(p.lastCancellationAt) : t('common.none')),
    },
    { key: 'status', header: t('common.status'), cell: (p) => <StatusBadge family="account" status={p.user.status} /> },
  ]

  const blockColumns: Column<AuditEntry>[] = [
    { key: 'at', header: t('common.date'), sortValue: (e) => e.at, cell: (e) => formatDateTime(e.at) },
    {
      key: 'partner',
      header: t('common.partner'),
      sortValue: (e) => e.objectLabel,
      cell: (e) => (
        <Link to={ADMIN_PATHS.partner(e.objectId)} className="font-semibold text-navy-700 hover:text-brand-600">
          {e.objectLabel}
        </Link>
      ),
    },
    {
      key: 'action',
      header: t('penalties.columns.action'),
      cell: (e) => <Badge tone={e.action === 'partnerBlock' ? 'danger' : 'success'}>{t(`auditActions.${e.action}`)}</Badge>,
    },
    { key: 'author', header: t('penalties.columns.author'), hideBelow: 'md', sortValue: (e) => e.actorName, cell: (e) => e.actorName },
    { key: 'reason', header: t('common.reason'), hideBelow: 'sm', className: 'max-w-sm', cell: (e) => <span className="text-navy-500">{e.reason ?? t('common.none')}</span> },
  ]

  // Export de toutes les annulations correspondant aux filtres (pas seulement la page affichée)
  const exportCancellations = async () =>
    downloadCsv(
      datedName(t('penalties.exportFile')),
      [
        t('common.date'),
        t('common.partner'),
        t('penalties.columns.booking'),
        t('common.reason'),
        t('penalties.columns.penalty'),
        t('penalties.flags.forceMajeure'),
        t('penalties.flags.waived'),
        t('penalties.flags.counted'),
      ],
      (await fetchCancellationsFiltered(apiParams)).map((c) => [
        c.at.slice(0, 10),
        c.partnerName,
        cancellationObjectLabel(c, t),
        c.reason,
        c.penalty,
        c.forceMajeure ? t('common.yes') : t('common.no'),
        c.penaltyWaived ? t('common.yes') : t('common.no'),
        c.inWindow && !c.forceMajeure ? t('common.yes') : t('common.no'),
      ]),
    )

  const tabCounts: Record<Tab, number | undefined> = {
    partners: partners?.length,
    cancellations: s?.total,
    blocks: blocksQuery.data?.length,
  }

  return (
    <>
      <PageHeader title={t('penalties.title')} subtitle={t('penalties.subtitle', { months, tolerance: currentSettings().partnerCancellationTolerance })} />
      <StatGrid>
        <StatCard
          label={t('penalties.stats.total')}
          value={showC(stats.total)}
          icon={faCalendarXmark}
          hint={stats.forceMajeure ? t('penalties.stats.forceMajeureHint', { count: stats.forceMajeure }) : undefined}
          to={cancellationsHref(stats.forceMajeure > 0)}
          accent="navy"
        />
        <StatCard
          label={t('penalties.stats.counted')}
          value={showC(stats.counted)}
          icon={faGaugeHigh}
          hint={t('penalties.stats.countedHint', { months })}
          to={cancellationsHref()}
          accent="turquoise"
        />
        <StatCard
          label={t('penalties.stats.due')}
          value={s ? formatAmount(stats.due) : '—'}
          icon={faCoins}
          hint={stats.waived ? t('penalties.stats.waivedHint', { count: stats.waived }) : undefined}
          to={cancellationsHref()}
          accent="amber"
        />
        <StatCard
          label={t('penalties.stats.threshold')}
          value={partners ? formatNumber(atRisk.length) : '—'}
          icon={faTriangleExclamation}
          hint={stats.blocked ? t('penalties.stats.blockedHint', { count: stats.blocked }) : undefined}
          tone={atRisk.length ? 'warning' : 'default'}
          to={`${ADMIN_PATHS.penalties}?tab=partners`}
          accent="brand"
        />
      </StatGrid>

      {atRisk.length > 0 && (
        <Alert tone="warning" className="mb-6" title={t('penalties.thresholdAlert', { count: atRisk.length })}>
          {atRisk.map((p) => partnerName(p.user)).join(', ')}
        </Alert>
      )}

      <Card>
        <Tabs
          className="px-3 pt-4 sm:px-4"
          items={TABS.map((k) => ({ key: k, label: t(`penalties.tabs.${k}`), count: tabCounts[k] }))}
          value={tab}
          onChange={(k) => list.setFilters({ tab: k, partnerId: '', forceMajeure: '' })}
        />
        <ListToolbar
          activeCount={activeCount}
          onReset={reset}
          actions={tab === 'cancellations' && <ExportButton onExport={exportCancellations} />}
        >
          <SearchInput value={q} onChange={setQ} placeholder={t('penalties.searchPlaceholder')} />
          {tab === 'cancellations' && (
            <>
              <FilterSelect
                label={t('common.partner')}
                value={filters.partnerId}
                onChange={(e) => setFilter('partnerId', e.target.value)}
                options={[{ value: '', label: t('penalties.allPartners') }, ...(partners ?? []).map((p) => ({ value: p.user.id, label: partnerName(p.user) }))]}
              />
              <FilterSelect
                label={t('penalties.flags.forceMajeure')}
                value={filters.forceMajeure}
                onChange={(e) => setFilter('forceMajeure', e.target.value)}
                options={[
                  { value: '', label: t('penalties.allFlags') },
                  { value: 'true', label: t('penalties.flags.forceMajeure') },
                  { value: 'false', label: t('penalties.flags.notForceMajeure') },
                ]}
              />
            </>
          )}
        </ListToolbar>

        {tab === 'partners' && (
          <QueryError query={partnersQuery}>
            <DataTable
              rows={partnerRows}
              columns={partnerColumns}
              rowKey={(p) => p.user.id}
              loading={partnersQuery.isPending}
              rowHref={(p) => `${ADMIN_PATHS.partner(p.user.id)}?tab=cancellations`}
              empty={<EmptyState title={t('common:states.noResults')} />}
            />
          </QueryError>
        )}
        {tab === 'cancellations' && (
          <QueryError query={cancellationsQuery}>
            <div className={cancellationsQuery.isFetching && !cancellationsQuery.isPending ? 'opacity-60 transition-opacity' : 'transition-opacity'}>
              <CancellationsTable rows={cancellationRows} loading={cancellationsQuery.isPending} showPartner counterOf={(id) => counters.get(id)} pageSize={0} />
            </div>
            {cancellationsQuery.data && cancellationRows?.length ? (
              <ListFooter
                className="border-t border-navy-100/50 px-6 py-4"
                total={cancellationsQuery.data.total}
                page={list.page}
                pageSize={list.pageSize}
                count={cancellationRows.length}
                onPageChange={list.setPage}
                onPageSizeChange={list.setPageSize}
              />
            ) : null}
          </QueryError>
        )}
        {tab === 'blocks' && (
          <QueryError query={blocksQuery}>
            <DataTable
              rows={blockRows}
              columns={blockColumns}
              rowKey={(e) => e.id}
              loading={blocksQuery.isPending}
              empty={<EmptyState title={t('penalties.noBlocks')} />}
            />
          </QueryError>
        )}
      </Card>
    </>
  )
}
