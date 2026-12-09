import { faCalendarXmark, faCoins, faGaugeHigh, faTriangleExclamation } from '@fortawesome/free-solid-svg-icons'
import { useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { SearchInput } from '@/components/forms/SearchInput'
import { FilterSelect } from '@/components/forms/inputs'
import { Alert } from '@/components/ui/Alert'
import { Badge, StatusBadge } from '@/components/ui/Badge'
import { Card } from '@/components/ui/Card'
import { DataTable, type Column } from '@/components/ui/DataTable'
import { EmptyState } from '@/components/ui/EmptyState'
import { PageHeader } from '@/components/ui/PageHeader'
import { StatCard, StatGrid } from '@/components/ui/StatCard'
import { Tabs } from '@/components/ui/Tabs'
import { formatAmount, formatDate, formatDateTime, formatNumber } from '@/lib/format'
import { matches } from '@/lib/text'
import { ExportButton, ListToolbar } from '../components/ListToolbar'
import { CancellationCounter } from '../components/partners/badges'
import { CancellationsTable, type PartnerCounter } from '../components/partners/CancellationsTable'
import { QueryError } from '../components/partners/QueryError'
import { TextCell } from '../components/Thumb'
import { ADMIN_QK, useUrlFilters } from '../hooks'
import { ADMIN_PATHS } from '../nav'
import { fetchBlockLog, fetchCancellations, fetchPartners, partnerName, type PartnerSummary } from '../services/partners'
import { currentSettings } from '../services/settings'
import type { AuditEntry } from '../types'
import { datedName, downloadCsv } from '../utils/csv'

const TABS = ['partners', 'cancellations', 'blocks'] as const
type Tab = (typeof TABS)[number]

// Annulations et pénalités : compteur par partenaire, levée de pénalité, force majeure, journal des blocages
export function PenaltiesPage() {
  const { t } = useTranslation('admin')
  const tabs = useUrlFilters({ tab: 'partners' })
  const { filters, setFilter, reset, activeCount } = useUrlFilters({ q: '', partner: '', flag: '' })
  const tab = (TABS as readonly string[]).includes(tabs.filters.tab) ? (tabs.filters.tab as Tab) : 'partners'
  const months = currentSettings().partnerCancellationWindowMonths

  const partnersQuery = useQuery({ queryKey: [ADMIN_QK, 'partners'], queryFn: fetchPartners })
  const cancellationsQuery = useQuery({ queryKey: [ADMIN_QK, 'cancellations'], queryFn: fetchCancellations })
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
  const stats = useMemo(() => {
    const list = cancellationsQuery.data ?? []
    return {
      total: list.length,
      forceMajeure: list.filter((c) => c.forceMajeure).length,
      counted: list.filter((c) => c.inWindow && !c.forceMajeure).length,
      due: list.filter((c) => !c.penaltyWaived && c.penalty > 0).reduce((s, c) => s + c.penalty, 0),
      waived: list.filter((c) => c.penaltyWaived).length,
      blocked: partners?.filter((p) => p.user.status === 'blocked').length ?? 0,
    }
  }, [cancellationsQuery.data, partners])
  const showC = (n: number) => (cancellationsQuery.data ? formatNumber(n) : '—')
  const cancellationsHref = (flag?: string) => `${ADMIN_PATHS.penalties}?tab=cancellations${flag ? `&flag=${flag}` : ''}`

  const partnerRows = useMemo(
    () => partners?.filter((p) => matches(filters.q, partnerName(p.user), p.user.email)).sort((a, b) => b.windowCount - a.windowCount),
    [partners, filters.q],
  )

  const cancellationRows = useMemo(
    () =>
      cancellationsQuery.data?.filter(
        (c) =>
          matches(filters.q, c.partnerName, c.bookingReference, c.reason) &&
          (!filters.partner || c.partnerId === filters.partner) &&
          (!filters.flag ||
            (filters.flag === 'counted' && c.inWindow && !c.forceMajeure) ||
            (filters.flag === 'forceMajeure' && c.forceMajeure) ||
            (filters.flag === 'waived' && c.penaltyWaived) ||
            (filters.flag === 'due' && !c.penaltyWaived && c.penalty > 0)),
      ),
    [cancellationsQuery.data, filters.q, filters.partner, filters.flag],
  )

  const blockRows = useMemo(() => blocksQuery.data?.filter((e) => matches(filters.q, e.objectLabel, e.actorName, e.reason)), [blocksQuery.data, filters.q])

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

  const exportCancellations = () =>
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
      (cancellationRows ?? []).map((c) => [
        c.at.slice(0, 10),
        c.partnerName,
        c.bookingReference,
        c.reason,
        c.penalty,
        c.forceMajeure ? t('common.yes') : t('common.no'),
        c.penaltyWaived ? t('common.yes') : t('common.no'),
        c.inWindow && !c.forceMajeure ? t('common.yes') : t('common.no'),
      ]),
    )

  const tabCounts: Record<Tab, number | undefined> = {
    partners: partners?.length,
    cancellations: cancellationsQuery.data?.length,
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
          to={cancellationsHref()}
          accent="navy"
        />
        <StatCard
          label={t('penalties.stats.counted')}
          value={showC(stats.counted)}
          icon={faGaugeHigh}
          hint={t('penalties.stats.countedHint', { months })}
          to={cancellationsHref('counted')}
          accent="turquoise"
        />
        <StatCard
          label={t('penalties.stats.due')}
          value={cancellationsQuery.data ? formatAmount(stats.due) : '—'}
          icon={faCoins}
          hint={stats.waived ? t('penalties.stats.waivedHint', { count: stats.waived }) : undefined}
          to={cancellationsHref('due')}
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
          onChange={(k) => tabs.setFilter('tab', k)}
        />
        <ListToolbar
          activeCount={activeCount}
          onReset={reset}
          actions={tab === 'cancellations' && <ExportButton onExport={exportCancellations} />}
        >
          <SearchInput value={filters.q} onChange={(v) => setFilter('q', v)} placeholder={t('penalties.searchPlaceholder')} />
          {tab === 'cancellations' && (
            <>
              <FilterSelect
                label={t('common.partner')}
                value={filters.partner}
                onChange={(e) => setFilter('partner', e.target.value)}
                options={[{ value: '', label: t('penalties.allPartners') }, ...(partners ?? []).map((p) => ({ value: p.user.id, label: partnerName(p.user) }))]}
              />
              <FilterSelect
                label={t('penalties.columns.flags')}
                value={filters.flag}
                onChange={(e) => setFilter('flag', e.target.value)}
                options={[
                  { value: '', label: t('penalties.allFlags') },
                  { value: 'counted', label: t('penalties.flags.counted') },
                  { value: 'due', label: t('penalties.flags.due') },
                  { value: 'waived', label: t('penalties.flags.waived') },
                  { value: 'forceMajeure', label: t('penalties.flags.forceMajeure') },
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
            <CancellationsTable rows={cancellationRows} loading={cancellationsQuery.isPending} showPartner counterOf={(id) => counters.get(id)} />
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
