import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { SearchInput } from '@/components/forms/SearchInput'
import { FilterSelect } from '@/components/forms/inputs'
import { Badge } from '@/components/ui/Badge'
import { Card } from '@/components/ui/Card'
import { DataTable, type Column } from '@/components/ui/DataTable'
import { EmptyState } from '@/components/ui/EmptyState'
import { PageHeader } from '@/components/ui/PageHeader'
import { useListParams } from '@/hooks/useListParams'
import { formatDateTime } from '@/lib/format'
import { ExportButton, ListToolbar } from '../components/ListToolbar'
import { ADMIN_QK } from '../hooks'
import { ADMIN_PATHS } from '../nav'
import { fetchAuditLogsFiltered, fetchAuditLogsPage } from '../services/audit'
import { fetchAdmins } from '../services/roles'
import type { AuditEntry } from '../types'
import { datedName, downloadCsv } from '../utils/csv'

/** Lien vers la fiche de l'objet, quand elle existe */
function auditObjectHref(e: Pick<AuditEntry, 'objectType' | 'objectId'>): string | undefined {
  switch (e.objectType) {
    case 'user':
      return ADMIN_PATHS.user(e.objectId)
    case 'partner':
      return ADMIN_PATHS.partner(e.objectId)
    case 'establishment':
      return ADMIN_PATHS.establishment(e.objectId)
    case 'booking':
      return ADMIN_PATHS.booking(e.objectId)
    case 'claim':
      return ADMIN_PATHS.claim(e.objectId)
    default:
      return undefined
  }
}

// Journal d'audit (CDC §16.6) : toutes les actions sensibles, paginées par l'API, filtres dans l'URL
export function AuditPage() {
  const { t } = useTranslation('admin')
  const list = useListParams({ filters: { action: '', actorId: '', objectType: '' } })
  const { filters, q, setFilter, setQ, reset, activeCount } = list
  const query = useQuery({ queryKey: [ADMIN_QK, 'audit', list.params], queryFn: () => fetchAuditLogsPage(list.params), placeholderData: keepPreviousData })
  const rows = query.data?.items
  // Auteurs possibles : l'équipe (liste inaccessible sans le module Rôles → seuls les auteurs de la page restent proposés)
  const staff = useQuery({ queryKey: [ADMIN_QK, 'staff'], queryFn: () => fetchAdmins().catch(() => []) })

  // Options : toutes les actions et types d'objets connus des traductions, auteurs de l'équipe
  const options = useMemo(() => {
    const labels = (prefix: string) => Object.entries(t(prefix, { returnObjects: true }) as Record<string, string>)
    const actors = new Map<string, string>()
    for (const e of rows ?? []) actors.set(e.actorId, e.actorName)
    for (const u of staff.data ?? []) actors.set(u.id, `${u.firstName} ${u.lastName}`)
    return {
      actions: labels('auditActions').map(([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label)),
      actors: [...actors].map(([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label)),
      objects: labels('auditObjects').map(([value, label]) => ({ value, label })),
    }
  }, [rows, staff.data, t])

  const columns: Column<AuditEntry>[] = [
    { key: 'at', header: t('audit.columns.date'), cell: (e) => <span className="whitespace-nowrap text-navy-500">{formatDateTime(e.at)}</span> },
    { key: 'actor', header: t('audit.columns.actor'), cell: (e) => <span className="font-medium text-navy-700">{e.actorName}</span> },
    { key: 'action', header: t('audit.columns.action'), cell: (e) => <span className="font-semibold text-navy-700">{t(`auditActions.${e.action}`)}</span> },
    {
      key: 'object',
      header: t('audit.columns.object'),
      cell: (e) => {
        const href = auditObjectHref(e)
        return (
          <div className="flex min-w-0 flex-col items-start gap-1">
            <Badge tone="neutral" dot={false}>
              {t(`auditObjects.${e.objectType}`)}
            </Badge>
            {href ? (
              <Link to={href} className="truncate font-medium text-navy-700 underline-offset-2 hover:underline">
                {e.objectLabel}
              </Link>
            ) : (
              <span className="truncate text-navy-600">{e.objectLabel}</span>
            )}
          </div>
        )
      },
    },
    {
      key: 'reason',
      header: t('audit.columns.reason'),
      hideBelow: 'md',
      className: 'max-w-sm',
      cell: (e) => (e.reason ? <span className="line-clamp-2 text-navy-500">{e.reason}</span> : <span className="text-navy-300">{t('common.none')}</span>),
    },
  ]

  // Export de toutes les entrées correspondant aux filtres (pas seulement la page affichée)
  const exportRows = async () =>
    downloadCsv(
      datedName('journal-audit'),
      [t('audit.columns.date'), t('audit.columns.actor'), t('audit.columns.action'), t('audit.columns.objectType'), t('audit.columns.object'), t('audit.columns.reason')],
      (await fetchAuditLogsFiltered(list.params)).map((e) => [e.at, e.actorName, t(`auditActions.${e.action}`), t(`auditObjects.${e.objectType}`), e.objectLabel, e.reason]),
    )

  return (
    <>
      <PageHeader title={t('audit.title')} subtitle={t('audit.subtitle')} />
      <Card>
        <ListToolbar activeCount={activeCount} onReset={reset} actions={<ExportButton onExport={exportRows} />}>
          <SearchInput value={q} onChange={setQ} placeholder={t('audit.search')} />
          <FilterSelect
            label={t('audit.columns.action')}
            value={filters.action}
            onChange={(e) => setFilter('action', e.target.value)}
            options={[{ value: '', label: t('audit.allActions') }, ...options.actions]}
          />
          <FilterSelect
            label={t('audit.columns.actor')}
            value={filters.actorId}
            onChange={(e) => setFilter('actorId', e.target.value)}
            options={[{ value: '', label: t('audit.allActors') }, ...options.actors]}
          />
          <FilterSelect
            label={t('audit.columns.objectType')}
            value={filters.objectType}
            onChange={(e) => setFilter('objectType', e.target.value)}
            options={[{ value: '', label: t('audit.allObjects') }, ...options.objects]}
          />
        </ListToolbar>
        <DataTable
          rows={rows}
          columns={columns}
          rowKey={(e) => e.id}
          loading={query.isPending}
          fetching={query.isFetching && !query.isPending}
          total={query.data?.total ?? 0}
          page={list.page}
          pageSize={list.pageSize}
          onPageChange={list.setPage}
          onPageSizeChange={list.setPageSize}
          empty={<EmptyState title={t('common:states.noResults')} />}
        />
      </Card>
    </>
  )
}
