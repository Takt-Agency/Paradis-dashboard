import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { faCalendar } from '@fortawesome/free-regular-svg-icons'
import { faEye, faHandshake, faUserShield, faUsers, faUserTie } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { SearchInput } from '@/components/forms/SearchInput'
import { FilterSelect } from '@/components/forms/inputs'
import { Avatar } from '@/components/ui/Avatar'
import { StatusBadge } from '@/components/ui/Badge'
import { Card } from '@/components/ui/Card'
import { DataTable, type Column } from '@/components/ui/DataTable'
import { EmptyState } from '@/components/ui/EmptyState'
import { MenuItem } from '@/components/ui/Menu'
import { PageHeader } from '@/components/ui/PageHeader'
import { RowActions } from '@/components/ui/RowActions'
import { StatCard, StatGrid } from '@/components/ui/StatCard'
import type { AuthUser } from '@/domain/types'
import { useListParams } from '@/hooks/useListParams'
import { formatDate, formatNumber } from '@/lib/format'
import { ExportButton, ListToolbar } from '../components/ListToolbar'
import { roleLabels, RoleBadges } from '../components/partners/badges'
import { QueryError } from '../components/partners/QueryError'
import { ADMIN_QK } from '../hooks'
import { ADMIN_PATHS } from '../nav'
import { fetchUsersFiltered, fetchUsersPage, fetchUsersSummary } from '../services/users'
import { datedName, downloadCsv } from '../utils/csv'
import { keyOptions, statusOptions } from '../utils/options'

// Utilisateurs : tous les comptes (clients, partenaires, administrateurs)
export function UsersPage() {
  const { t } = useTranslation('admin')
  const navigate = useNavigate()
  // Pagination, tri, recherche et filtres dans l'URL ; la liste est paginée par l'API
  const list = useListParams({ filters: { status: '', role: '' } })
  const { filters, q, setFilter, setQ, reset, activeCount } = list
  const query = useQuery({ queryKey: [ADMIN_QK, 'users', list.params], queryFn: () => fetchUsersPage(list.params), placeholderData: keepPreviousData })
  const rows = query.data?.items

  // Répartition des comptes (données non filtrées)
  const summary = useQuery({ queryKey: [ADMIN_QK, 'users', 'summary'], queryFn: fetchUsersSummary })
  const s = summary.data
  const stats = {
    total: s?.total ?? 0,
    active: s?.byStatus.active ?? 0,
    clients: s?.byRole.client ?? 0,
    partners: s?.byRole.partner ?? 0,
    partnersPending: s?.pendingPartners ?? 0,
    admins: s?.byRole.admin ?? 0,
    blocked: s?.byStatus.blocked ?? 0,
  }
  const show = (n: number) => (s ? formatNumber(n) : '—')

  const columns: Column<AuthUser>[] = [
    {
      key: 'name',
      header: t('common.name'),
      sortKey: 'name',
      cell: (u) => (
        <div className="flex min-w-0 items-center gap-3">
          <Avatar name={`${u.firstName} ${u.lastName}`} src={u.avatarUrl} className="size-10 text-xs" />
          <div className="min-w-0">
            <p className="truncate font-bold text-navy-700">
              {u.firstName} {u.lastName}
            </p>
            <p className="truncate text-xs text-navy-400 md:hidden">{u.email}</p>
          </div>
        </div>
      ),
    },
    { key: 'email', header: t('common.email'), sortKey: 'email', hideBelow: 'md', cell: (u) => <span className="text-navy-700">{u.email}</span> },
    { key: 'roles', header: t('users.columns.roles'), hideBelow: 'sm', cell: (u) => <RoleBadges user={u} /> },
    { key: 'status', header: t('common.status'), cell: (u) => <StatusBadge family="account" status={u.status} /> },
    { key: 'createdAt', header: t('users.columns.createdAt'), sortKey: 'createdAt', hideBelow: 'lg',
      cell: (u) => (
        <span className="inline-flex items-center gap-2 whitespace-nowrap text-navy-700">
          <FontAwesomeIcon icon={faCalendar} className="text-navy-400" />
          {formatDate(u.createdAt)}
        </span>
      ),
    },
    {
      key: 'actions',
      header: t('common:table.actions'),
      align: 'right',
      cell: (u) => (
        <RowActions>
          {(close) => (
            <MenuItem onClick={() => (close(), navigate(ADMIN_PATHS.user(u.id)))}>
              <FontAwesomeIcon icon={faEye} className="w-4 text-navy-400" />
              {t('common:actions.details')}
            </MenuItem>
          )}
        </RowActions>
      ),
    },
  ]

  // Export de toutes les lignes correspondant aux filtres (pas seulement la page affichée)
  const exportCsv = async () =>
    downloadCsv(
      datedName(t('users.exportFile')),
      [t('common.name'), t('common.email'), t('common.phone'), t('users.columns.roles'), t('common.status'), t('users.columns.createdAt')],
      (await fetchUsersFiltered(list.params)).map((u) => [
        `${u.firstName} ${u.lastName}`,
        u.email,
        u.phone,
        roleLabels(u, t).join(', '),
        t(`common:status.account.${u.status}`),
        u.createdAt.slice(0, 10),
      ]),
    )

  return (
    <>
      <PageHeader title={t('users.title')} subtitle={t('users.subtitle')} />
      <StatGrid>
        <StatCard
          label={t('users.stats.total')}
          value={show(stats.total)}
          icon={faUsers}
          hint={s ? t('users.stats.activeHint', { count: stats.active }) : undefined}
          to={ADMIN_PATHS.users}
          accent="navy"
        />
        <StatCard label={t('users.stats.clients')} value={show(stats.clients)} icon={faUserTie} to={`${ADMIN_PATHS.users}?role=client`} accent="turquoise" />
        <StatCard
          label={t('users.stats.partners')}
          value={show(stats.partners)}
          icon={faHandshake}
          hint={stats.partnersPending > 0 ? t('users.stats.pendingHint', { count: stats.partnersPending }) : undefined}
          to={`${ADMIN_PATHS.users}?role=partner`}
          accent="brand"
        />
        <StatCard
          label={t('users.stats.admins')}
          value={show(stats.admins)}
          icon={faUserShield}
          hint={stats.blocked > 0 ? t('users.stats.blockedHint', { count: stats.blocked }) : undefined}
          to={`${ADMIN_PATHS.users}?role=admin`}
          accent="amber"
        />
      </StatGrid>
      <Card>
        <ListToolbar activeCount={activeCount} onReset={reset} actions={<ExportButton onExport={exportCsv} />}>
          <SearchInput value={q} onChange={setQ} placeholder={t('users.searchPlaceholder')} />
          <FilterSelect label={t('common.status')} value={filters.status} onChange={(e) => setFilter('status', e.target.value)} options={statusOptions(t, 'account')} />
          <FilterSelect
            label={t('users.columns.roles')}
            value={filters.role}
            onChange={(e) => setFilter('role', e.target.value)}
            options={keyOptions(t, ['client', 'partner', 'admin'], 'common:roles', t('users.allRoles'))}
          />
        </ListToolbar>
        <QueryError query={query}>
          <DataTable
            rows={rows}
            columns={columns}
            rowKey={(u) => u.id}
            loading={query.isPending}
            fetching={query.isFetching && !query.isPending}
            total={query.data?.total ?? 0}
            page={list.page}
            pageSize={list.pageSize}
            onPageChange={list.setPage}
            onPageSizeChange={list.setPageSize}
            sort={list.sort}
            onSortChange={list.setSort}
            rowHref={(u) => ADMIN_PATHS.user(u.id)}
            empty={<EmptyState title={t('common:states.noResults')} />}
          />
        </QueryError>
      </Card>
    </>
  )
}
