import { faBuilding, faCalendarDays, faHandshake, faKey } from '@fortawesome/free-solid-svg-icons'
import { useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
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
import { formatDate, formatNumber } from '@/lib/format'
import { matches } from '@/lib/text'
import { ExportButton, ListToolbar } from '../components/ListToolbar'
import { ActivityBadges, CancellationCounter } from '../components/partners/badges'
import { QueryError } from '../components/partners/QueryError'
import { TextCell } from '../components/Thumb'
import { ADMIN_QK, useUrlFilters } from '../hooks'
import { ADMIN_PATHS } from '../nav'
import { fetchPartners, partnerName, type PartnerSummary } from '../services/partners'
import { datedName, downloadCsv } from '../utils/csv'
import { keyOptions, statusOptions } from '../utils/options'

const ACTIVITIES: PartnerActivity[] = ['host', 'organizer', 'landlord']

const atThreshold = (p: PartnerSummary) => (p.user.partner?.cancellationCount ?? 0) >= (p.user.partner?.cancellationTolerance ?? Infinity)

// Partenaires : activités, statut, compteur d'annulations ; accès aux fiches
export function PartnersPage() {
  const { t } = useTranslation('admin')
  const query = useQuery({ queryKey: [ADMIN_QK, 'partners'], queryFn: fetchPartners })
  const { filters, setFilter, reset, activeCount } = useUrlFilters({ q: '', status: '', activity: '', risk: '' })

  const rows = useMemo(
    () =>
      query.data?.filter(
        (p) =>
          matches(filters.q, p.user.partner?.companyName, `${p.user.firstName} ${p.user.lastName}`, p.user.email) &&
          (!filters.status || p.user.status === filters.status) &&
          (!filters.activity || p.user.partner?.activities.includes(filters.activity as PartnerActivity)) &&
          (filters.risk !== 'threshold' || atThreshold(p)),
      ),
    [query.data, filters.q, filters.status, filters.activity, filters.risk],
  )
  const pendingCount = query.data?.filter((p) => p.user.status === 'pending').length ?? 0

  // Répartition par activité (données non filtrées) ; blocages et seuil d'annulations en indications
  const stats = useMemo(() => {
    const all = query.data ?? []
    const byActivity = (a: PartnerActivity) => {
      const list = all.filter((p) => p.user.partner?.activities.includes(a))
      return { count: list.length, blocked: list.filter((p) => p.user.status === 'blocked').length, threshold: list.filter(atThreshold).length }
    }
    return {
      total: all.length,
      active: all.filter((p) => p.user.status === 'active').length,
      host: byActivity('host'),
      organizer: byActivity('organizer'),
      landlord: byActivity('landlord'),
    }
  }, [query.data])
  const show = (n: number) => (query.data ? formatNumber(n) : '—')
  // Indication d'attention par activité : seuil d'annulations atteint, sinon comptes bloqués
  const attention = (a: { blocked: number; threshold: number }) =>
    a.threshold > 0 ? t('partners.stats.thresholdHint', { count: a.threshold }) : a.blocked > 0 ? t('partners.stats.blockedHint', { count: a.blocked }) : undefined
  const activityCard = (key: PartnerActivity, label: string, icon: typeof faBuilding, accent: 'turquoise' | 'brand' | 'amber') => {
    const a = stats[key]
    return (
      <StatCard
        label={label}
        value={show(a.count)}
        icon={icon}
        hint={attention(a)}
        tone={a.threshold > 0 ? 'warning' : 'default'}
        to={a.threshold > 0 ? `${ADMIN_PATHS.partners}?activity=${key}&risk=threshold` : `${ADMIN_PATHS.partners}?activity=${key}`}
        accent={accent}
      />
    )
  }

  const columns: Column<PartnerSummary>[] = [
    {
      key: 'company',
      header: t('partners.columns.company'),
      sortValue: (p) => partnerName(p.user),
      cell: (p) => <TextCell title={partnerName(p.user)} subtitle={`${p.user.firstName} ${p.user.lastName} · ${p.user.email}`} />,
    },
    { key: 'activities', header: t('partners.columns.activities'), hideBelow: 'md', cell: (p) => <ActivityBadges activities={p.user.partner?.activities ?? []} /> },
    { key: 'status', header: t('common.status'), sortValue: (p) => p.user.status, cell: (p) => <StatusBadge family="account" status={p.user.status} /> },
    {
      key: 'cancellations',
      header: t('partners.columns.cancellations'),
      sortValue: (p) => p.user.partner?.cancellationCount ?? 0,
      hideBelow: 'sm',
      cell: (p) => <CancellationCounter count={p.user.partner?.cancellationCount ?? 0} tolerance={p.user.partner?.cancellationTolerance ?? 3} />,
    },
    { key: 'createdAt', header: t('partners.columns.createdAt'), sortValue: (p) => p.user.createdAt, hideBelow: 'lg', cell: (p) => formatDate(p.user.createdAt) },
  ]

  const exportCsv = () =>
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
      (rows ?? []).map(({ user: u }) => [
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
          hint={query.data ? t('partners.stats.totalHint', { active: formatNumber(stats.active), pending: formatNumber(pendingCount) }) : undefined}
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
          <SearchInput value={filters.q} onChange={(v) => setFilter('q', v)} placeholder={t('partners.searchPlaceholder')} />
          <FilterSelect label={t('common.status')} value={filters.status} onChange={(e) => setFilter('status', e.target.value)} options={statusOptions(t, 'account')} />
          <FilterSelect
            label={t('partners.columns.activities')}
            value={filters.activity}
            onChange={(e) => setFilter('activity', e.target.value)}
            options={keyOptions(t, ACTIVITIES, 'common:roles.activities', t('partners.allActivities'))}
          />
          <FilterSelect
            label={t('partners.columns.cancellations')}
            value={filters.risk}
            onChange={(e) => setFilter('risk', e.target.value)}
            options={[
              { value: '', label: t('partners.risk.all') },
              { value: 'threshold', label: t('partners.risk.threshold') },
            ]}
          />
        </ListToolbar>
        <QueryError query={query}>
          <DataTable
            rows={rows}
            columns={columns}
            rowKey={(p) => p.user.id}
            loading={query.isPending}
            rowHref={(p) => ADMIN_PATHS.partner(p.user.id)}
            empty={<EmptyState title={t('common:states.noResults')} />}
          />
        </QueryError>
      </Card>
    </>
  )
}
