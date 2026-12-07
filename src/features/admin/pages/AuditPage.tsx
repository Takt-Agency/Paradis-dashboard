import { useQuery } from '@tanstack/react-query'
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
import { formatDateTime } from '@/lib/format'
import { matches } from '@/lib/text'
import { ExportButton, ListToolbar } from '../components/ListToolbar'
import { ADMIN_QK, useUrlFilters } from '../hooks'
import { ADMIN_PATHS } from '../nav'
import { fetchAuditLogs } from '../services/audit'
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

// Journal d'audit (CDC §16.6) : toutes les actions sensibles des écrans du back-office
export function AuditPage() {
  const { t } = useTranslation('admin')
  const query = useQuery({ queryKey: [ADMIN_QK, 'audit'], queryFn: fetchAuditLogs })
  const { filters, setFilter, reset, activeCount } = useUrlFilters({ q: '', action: '', actor: '', object: '' })
  const entries = query.data

  // Options construites à partir des entrées présentes
  const options = useMemo(() => {
    const list = entries ?? []
    const uniq = <T,>(values: T[]) => [...new Set(values)]
    return {
      actions: uniq(list.map((e) => e.action)).map((a) => ({ value: a, label: t(`auditActions.${a}`) })).sort((a, b) => a.label.localeCompare(b.label)),
      actors: uniq(list.map((e) => e.actorId)).map((id) => ({ value: id, label: list.find((e) => e.actorId === id)?.actorName ?? id })),
      objects: uniq(list.map((e) => e.objectType)).map((o) => ({ value: o, label: t(`auditObjects.${o}`) })),
    }
  }, [entries, t])

  const rows = useMemo(
    () =>
      entries?.filter(
        (e) =>
          (!filters.action || e.action === filters.action) &&
          (!filters.actor || e.actorId === filters.actor) &&
          (!filters.object || e.objectType === filters.object) &&
          matches(filters.q, e.objectLabel, e.actorName, e.reason, t(`auditActions.${e.action}`)),
      ),
    [entries, filters.action, filters.actor, filters.object, filters.q, t],
  )

  const columns: Column<AuditEntry>[] = [
    { key: 'at', header: t('audit.columns.date'), sortValue: (e) => e.at, cell: (e) => <span className="whitespace-nowrap text-navy-500">{formatDateTime(e.at)}</span> },
    { key: 'actor', header: t('audit.columns.actor'), sortValue: (e) => e.actorName, cell: (e) => <span className="font-medium text-navy-700">{e.actorName}</span> },
    { key: 'action', header: t('audit.columns.action'), sortValue: (e) => t(`auditActions.${e.action}`), cell: (e) => <span className="font-semibold text-navy-700">{t(`auditActions.${e.action}`)}</span> },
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

  const exportRows = () =>
    downloadCsv(
      datedName('journal-audit'),
      [t('audit.columns.date'), t('audit.columns.actor'), t('audit.columns.action'), t('audit.columns.objectType'), t('audit.columns.object'), t('audit.columns.reason')],
      (rows ?? []).map((e) => [e.at, e.actorName, t(`auditActions.${e.action}`), t(`auditObjects.${e.objectType}`), e.objectLabel, e.reason]),
    )

  return (
    <>
      <PageHeader title={t('audit.title')} subtitle={t('audit.subtitle')} />
      <Card>
        <ListToolbar activeCount={activeCount} onReset={reset} actions={<ExportButton onExport={exportRows} />}>
          <SearchInput value={filters.q} onChange={(v) => setFilter('q', v)} placeholder={t('audit.search')} />
          <FilterSelect
            label={t('audit.columns.action')}
            value={filters.action}
            onChange={(e) => setFilter('action', e.target.value)}
            options={[{ value: '', label: t('audit.allActions') }, ...options.actions]}
          />
          <FilterSelect
            label={t('audit.columns.actor')}
            value={filters.actor}
            onChange={(e) => setFilter('actor', e.target.value)}
            options={[{ value: '', label: t('audit.allActors') }, ...options.actors]}
          />
          <FilterSelect
            label={t('audit.columns.objectType')}
            value={filters.object}
            onChange={(e) => setFilter('object', e.target.value)}
            options={[{ value: '', label: t('audit.allObjects') }, ...options.objects]}
          />
        </ListToolbar>
        <DataTable
          rows={rows}
          columns={columns}
          rowKey={(e) => e.id}
          loading={query.isPending}
          pageSize={15}
          empty={<EmptyState title={t('common:states.noResults')} />}
        />
      </Card>
    </>
  )
}
