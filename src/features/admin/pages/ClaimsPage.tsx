import { faCircleCheck, faEnvelopeOpenText, faLifeRing, faStopwatch } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { FilterSelect } from '@/components/forms/inputs'
import { SearchInput } from '@/components/forms/SearchInput'
import { Alert } from '@/components/ui/Alert'
import { Badge, StatusBadge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { DataTable, type Column } from '@/components/ui/DataTable'
import { PageHeader } from '@/components/ui/PageHeader'
import { StatCard, StatGrid } from '@/components/ui/StatCard'
import type { Claim } from '@/domain/types'
import { formatNumber, formatRelative } from '@/lib/format'
import { matches } from '@/lib/text'
import { ExportButton, ListToolbar } from '../components/ListToolbar'
import { TextCell } from '../components/Thumb'
import { ADMIN_QK, useUrlFilters } from '../hooks'
import { ADMIN_PATHS } from '../nav'
import { fetchAgents, fetchClaims, FINAL_STATUSES, firstResponse } from '../services/claims'
import { currentSettings } from '../services/settings'
import { datedName, downloadCsv } from '../utils/csv'
import { hoursSince, keyOptions, statusOptions } from '../utils/options'

const CATEGORIES = ['stay', 'payment', 'refund', 'event', 'rental', 'partnerBehaviour', 'other'] as const
const PRIORITIES = ['low', 'normal', 'high', 'urgent'] as const
const AGES = ['lt24', '24to48', 'gt48'] as const
const PRIORITY_RANK = { low: 0, normal: 1, high: 2, urgent: 3 }

const ageMatches = (age: string, hours: number) =>
  !age || (age === 'lt24' && hours < 24) || (age === '24to48' && hours >= 24 && hours <= 48) || (age === 'gt48' && hours > 48)

// File des réclamations : filtres, ancienneté, alerte de première réponse > 48 h (CDC §16.5)
export function ClaimsPage() {
  const { t } = useTranslation('admin')
  const query = useQuery({ queryKey: [ADMIN_QK, 'claims'], queryFn: fetchClaims })
  const agents = useQuery({ queryKey: [ADMIN_QK, 'claims', 'agents'], queryFn: fetchAgents })
  const { filters, setFilter, reset, activeCount } = useUrlFilters({ q: '', status: '', category: '', priority: '', agent: '', age: '', overdue: '' })

  const overdueCount = query.data?.filter((c) => firstResponse(c).overdue).length ?? 0
  const limit = currentSettings().claimFirstResponseHours

  // Répartition de la file (données non filtrées)
  const stats = useMemo(() => {
    const list = query.data ?? []
    const ongoing = list.filter((c) => !FINAL_STATUSES.includes(c.status))
    const resolved = list.filter((c) => c.status === 'resolved')
    const rated = list.filter((c) => c.satisfaction)
    return {
      total: list.length,
      ongoing: ongoing.length,
      open: list.filter((c) => c.status === 'open').length,
      urgent: ongoing.filter((c) => c.priority === 'urgent').length,
      resolved: resolved.length,
      satisfaction: rated.length ? Math.round((rated.reduce((s, c) => s + (c.satisfaction ?? 0), 0) / rated.length) * 10) / 10 : undefined,
    }
  }, [query.data])
  const show = (n: number) => (query.data ? formatNumber(n) : '—')

  const rows = useMemo(
    () =>
      query.data?.filter((c) => {
        const agentOk = !filters.agent || (filters.agent === 'none' ? !c.assigneeName : c.assigneeName === filters.agent)
        return (
          matches(filters.q, c.number, c.subject, c.clientName, c.related?.label) &&
          (!filters.status || c.status === filters.status) &&
          (!filters.category || c.category === filters.category) &&
          (!filters.priority || c.priority === filters.priority) &&
          agentOk &&
          ageMatches(filters.age, hoursSince(c.createdAt)) &&
          (filters.overdue !== '1' || firstResponse(c).overdue)
        )
      }),
    [query.data, filters],
  )

  const agentOptions = [
    { value: '', label: t('claims.filters.allAgents') },
    { value: 'none', label: t('claims.filters.unassigned') },
    ...(agents.data ?? []).map((a) => ({ value: a.name, label: a.name })),
  ]

  const columns: Column<Claim>[] = [
    { key: 'number', header: t('claims.columns.claim'), cell: (c) => <TextCell title={c.subject} subtitle={`${c.number} · ${t(`common:domain.claimCategories.${c.category}`)}`} />, sortValue: (c) => c.number },
    { key: 'client', header: t('common.client'), cell: (c) => <TextCell title={c.clientName} subtitle={c.related?.label} />, sortValue: (c) => c.clientName, hideBelow: 'md' },
    { key: 'priority', header: t('claims.columns.priority'), cell: (c) => <StatusBadge family="priority" status={c.priority} />, sortValue: (c) => PRIORITY_RANK[c.priority] },
    { key: 'status', header: t('common.status'), cell: (c) => <StatusBadge family="claim" status={c.status} />, sortValue: (c) => c.status },
    { key: 'agent', header: t('claims.columns.agent'), cell: (c) => c.assigneeName ?? <span className="text-navy-300">{t('claims.filters.unassigned')}</span>, hideBelow: 'lg' },
    {
      key: 'age',
      header: t('claims.columns.age'),
      sortValue: (c) => c.createdAt,
      hideBelow: 'sm',
      cell: (c) => {
        const fr = firstResponse(c)
        return (
          <div className="flex flex-col items-start gap-1">
            <span className="text-sm text-navy-600">{formatRelative(c.createdAt)}</span>
            {fr.overdue && (
              <Badge tone="danger">
                <FontAwesomeIcon icon={faStopwatch} className="text-[0.7rem]" /> {t('claims.overdueBadge', { hours: limit })}
              </Badge>
            )}
          </div>
        )
      },
    },
  ]

  const exportCsv = () =>
    downloadCsv(
      datedName('reclamations'),
      [t('common.reference'), t('common.createdAt'), t('claims.columns.claim'), t('claims.columns.category'), t('claims.columns.priority'), t('common.status'), t('common.client'), t('claims.columns.agent'), t('claims.columns.firstResponse')],
      (rows ?? []).map((c) => {
        const fr = firstResponse(c)
        return [
          c.number, c.createdAt, c.subject, t(`common:domain.claimCategories.${c.category}`), t(`common:status.priority.${c.priority}`), t(`common:status.claim.${c.status}`),
          c.clientName, c.assigneeName ?? '', fr.answered ? Math.round(fr.hours) : '',
        ]
      }),
    )

  return (
    <>
      <PageHeader title={t('claims.title')} subtitle={t('claims.subtitle')} />
      <StatGrid>
        <StatCard
          label={t('claims.stats.total')}
          value={show(stats.total)}
          icon={faLifeRing}
          hint={query.data ? t('claims.stats.inProgressHint', { count: stats.ongoing }) : undefined}
          to={ADMIN_PATHS.claims}
          accent="navy"
        />
        <StatCard
          label={t('claims.stats.open')}
          value={show(stats.open)}
          icon={faEnvelopeOpenText}
          hint={stats.urgent ? t('claims.stats.urgentHint', { count: stats.urgent }) : undefined}
          tone={stats.urgent ? 'warning' : 'default'}
          to={`${ADMIN_PATHS.claims}?status=open`}
          accent="amber"
        />
        <StatCard
          label={t('claims.stats.overdue')}
          value={show(overdueCount)}
          icon={faStopwatch}
          hint={t('claims.stats.overdueHint', { hours: limit })}
          tone={overdueCount ? 'danger' : 'default'}
          to={`${ADMIN_PATHS.claims}?overdue=1`}
          accent="brand"
        />
        <StatCard
          label={t('claims.stats.resolved')}
          value={show(stats.resolved)}
          icon={faCircleCheck}
          hint={stats.satisfaction !== undefined ? t('claims.stats.satisfactionHint', { value: formatNumber(stats.satisfaction) }) : undefined}
          to={`${ADMIN_PATHS.claims}?status=resolved`}
          accent="turquoise"
        />
      </StatGrid>
      {overdueCount > 0 && filters.overdue !== '1' && (
        <Alert
          tone="danger"
          className="mb-6"
          title={t('claims.overdueAlert', { count: overdueCount, hours: limit })}
          action={
            <Button size="sm" variant="outline" to="?overdue=1">
              {t('common:actions.view')}
            </Button>
          }
        />
      )}
      <Card>
        <ListToolbar activeCount={activeCount} onReset={reset} actions={<ExportButton onExport={exportCsv} />}>
          <SearchInput value={filters.q} onChange={(v) => setFilter('q', v)} placeholder={t('claims.searchPlaceholder')} />
          <FilterSelect label={t('common.status')} value={filters.status} onChange={(e) => setFilter('status', e.target.value)} options={statusOptions(t, 'claim')} />
          <FilterSelect
            label={t('claims.columns.category')}
            value={filters.category}
            onChange={(e) => setFilter('category', e.target.value)}
            options={keyOptions(t, CATEGORIES, 'common:domain.claimCategories', t('claims.filters.allCategories'))}
          />
          <FilterSelect
            label={t('claims.columns.priority')}
            value={filters.priority}
            onChange={(e) => setFilter('priority', e.target.value)}
            options={keyOptions(t, PRIORITIES, 'common:status.priority', t('claims.filters.allPriorities'))}
          />
          <FilterSelect label={t('claims.columns.agent')} value={filters.agent} onChange={(e) => setFilter('agent', e.target.value)} options={agentOptions} />
          <FilterSelect
            label={t('claims.columns.age')}
            value={filters.age}
            onChange={(e) => setFilter('age', e.target.value)}
            options={keyOptions(t, AGES, 'claims.ages', t('claims.filters.allAges'))}
          />
          <FilterSelect
            label={t('claims.filters.overdue')}
            value={filters.overdue}
            onChange={(e) => setFilter('overdue', e.target.value)}
            options={[
              { value: '', label: t('claims.filters.overdueAll') },
              { value: '1', label: t('claims.filters.overdueOnly', { hours: limit }) },
            ]}
          />
        </ListToolbar>
        <DataTable rows={rows} columns={columns} rowKey={(c) => c.id} loading={query.isPending} rowHref={(c) => ADMIN_PATHS.claim(c.id)} />
      </Card>
    </>
  )
}
