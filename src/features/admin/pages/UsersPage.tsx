import { useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { SearchInput } from '@/components/forms/SearchInput'
import { FilterSelect } from '@/components/forms/inputs'
import { Avatar } from '@/components/ui/Avatar'
import { StatusBadge } from '@/components/ui/Badge'
import { Card } from '@/components/ui/Card'
import { DataTable, type Column } from '@/components/ui/DataTable'
import { EmptyState } from '@/components/ui/EmptyState'
import { PageHeader } from '@/components/ui/PageHeader'
import type { AuthUser } from '@/domain/types'
import { formatDate } from '@/lib/format'
import { matches } from '@/lib/text'
import { ExportButton, ListToolbar } from '../components/ListToolbar'
import { roleLabels, RoleBadges } from '../components/partners/badges'
import { QueryError } from '../components/partners/QueryError'
import { ADMIN_QK, useUrlFilters } from '../hooks'
import { ADMIN_PATHS } from '../nav'
import { fetchUsers } from '../services/users'
import { datedName, downloadCsv } from '../utils/csv'
import { keyOptions, statusOptions } from '../utils/options'

// Utilisateurs : tous les comptes (clients, partenaires, administrateurs)
export function UsersPage() {
  const { t } = useTranslation('admin')
  const query = useQuery({ queryKey: [ADMIN_QK, 'users'], queryFn: fetchUsers })
  const { filters, setFilter, reset, activeCount } = useUrlFilters({ q: '', status: '', role: '' })

  const rows = useMemo(
    () =>
      query.data?.filter(
        (u) =>
          matches(filters.q, u.firstName, u.lastName, `${u.firstName} ${u.lastName}`, u.email, u.phone, u.partner?.companyName) &&
          (!filters.status || u.status === filters.status) &&
          (!filters.role || u.roles.includes(filters.role as AuthUser['roles'][number])),
      ),
    [query.data, filters.q, filters.status, filters.role],
  )

  const columns: Column<AuthUser>[] = [
    {
      key: 'name',
      header: t('common.name'),
      sortValue: (u) => `${u.lastName} ${u.firstName}`,
      cell: (u) => (
        <div className="flex min-w-0 items-center gap-3">
          <Avatar name={`${u.firstName} ${u.lastName}`} src={u.avatarUrl} className="size-9 text-xs" />
          <div className="min-w-0">
            <p className="truncate font-semibold text-navy-700">
              {u.firstName} {u.lastName}
            </p>
            <p className="truncate text-xs text-navy-400 md:hidden">{u.email}</p>
          </div>
        </div>
      ),
    },
    { key: 'email', header: t('common.email'), sortValue: (u) => u.email, hideBelow: 'md', cell: (u) => <span className="text-navy-500">{u.email}</span> },
    { key: 'roles', header: t('users.columns.roles'), hideBelow: 'sm', cell: (u) => <RoleBadges user={u} /> },
    { key: 'status', header: t('common.status'), sortValue: (u) => u.status, cell: (u) => <StatusBadge family="account" status={u.status} /> },
    { key: 'createdAt', header: t('users.columns.createdAt'), sortValue: (u) => u.createdAt, hideBelow: 'lg', cell: (u) => formatDate(u.createdAt) },
  ]

  const exportCsv = () =>
    downloadCsv(
      datedName(t('users.exportFile')),
      [t('common.name'), t('common.email'), t('common.phone'), t('users.columns.roles'), t('common.status'), t('users.columns.createdAt')],
      (rows ?? []).map((u) => [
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
      <Card>
        <ListToolbar activeCount={activeCount} onReset={reset} actions={<ExportButton onExport={exportCsv} />}>
          <SearchInput value={filters.q} onChange={(v) => setFilter('q', v)} placeholder={t('users.searchPlaceholder')} />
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
            rowHref={(u) => ADMIN_PATHS.user(u.id)}
            empty={<EmptyState title={t('common:states.noResults')} />}
          />
        </QueryError>
      </Card>
    </>
  )
}
