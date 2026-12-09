import { faBell, faEnvelope } from '@fortawesome/free-regular-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { FilterSelect } from '@/components/forms/inputs'
import { SearchInput } from '@/components/forms/SearchInput'
import { Alert } from '@/components/ui/Alert'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardHeader } from '@/components/ui/Card'
import { DataTable, type Column } from '@/components/ui/DataTable'
import { EmptyState } from '@/components/ui/EmptyState'
import { PageHeader } from '@/components/ui/PageHeader'
import { QueryState } from '@/components/ui/QueryState'
import type { NotificationAudience, NotificationTemplate } from '@/domain/types'
import { matches } from '@/lib/text'
import { ListToolbar } from '../components/ListToolbar'
import { NotificationTemplateEditor } from '../components/platform/NotificationTemplateEditor'
import { pick, useDataLang } from '../components/platform/LangSwitch'
import { Toggle } from '../components/Toggle'
import { ADMIN_QK, useAdminMutation, useCan, useUrlFilters } from '../hooks'
import { ADMIN_PATHS } from '../nav'
import { fetchNotificationTemplates, saveNotificationTemplate } from '../services/referential'

const AUDIENCE_TONE: Record<NotificationAudience, 'info' | 'brand' | 'violet' | 'neutral'> = { client: 'info', partner: 'brand', staff: 'violet', any: 'neutral' }

// Notifications et e-mails (CDC §6) : tous les modèles de la plateforme groupés par catégorie, éditeur FR / EN avec aperçu
export function EmailsPage() {
  const { t } = useTranslation('admin')
  const lang = useDataLang()
  const can = useCan()
  const editable = can('notifications', 'manage')
  const { filters, setFilter, reset, activeCount } = useUrlFilters({ q: '', category: '', key: '' })
  const query = useQuery({ queryKey: [ADMIN_QK, 'notification-templates'], queryFn: fetchNotificationTemplates })
  const selected = query.data?.items.find((tpl) => tpl.key === filters.key)
  const toggleEmail = useAdminMutation(saveNotificationTemplate, { success: t('emails.saved') })

  const rows = useMemo(
    () =>
      query.data?.items.filter(
        (tpl) =>
          (!filters.category || tpl.category === filters.category) &&
          matches(filters.q, tpl.key, tpl.description.fr, tpl.description.en, tpl.subject?.fr, tpl.subject?.en, tpl.notifTitle?.fr, tpl.notifTitle?.en),
      ) ?? [],
    [query.data, filters.q, filters.category],
  )

  const columns: Column<NotificationTemplate>[] = [
    {
      key: 'key',
      header: t('emails.columns.name'),
      sortValue: (tpl) => tpl.key,
      cell: (tpl) => (
        <div className="min-w-0">
          <p className="truncate font-semibold text-navy-700">{pick(tpl.description, lang)}</p>
          <p className="truncate font-mono text-xs text-navy-400">{tpl.key}</p>
        </div>
      ),
    },
    {
      key: 'audience',
      header: t('emails.columns.audience'),
      sortValue: (tpl) => tpl.audience,
      hideBelow: 'sm',
      cell: (tpl) => (
        <Badge tone={AUDIENCE_TONE[tpl.audience]} dot={false}>
          {t(`emails.audiences.${tpl.audience}`)}
        </Badge>
      ),
    },
    {
      key: 'channels',
      header: t('emails.columns.channels'),
      hideBelow: 'md',
      cell: (tpl) => (
        <span className="flex flex-wrap gap-1.5">
          {tpl.hasEmail && <Chip icon={faEnvelope}>{t('emails.channels.email')}</Chip>}
          {tpl.hasNotif && <Chip icon={faBell}>{t('emails.channels.inApp')}</Chip>}
        </span>
      ),
    },
    {
      key: 'emailEnabled',
      header: t('emails.columns.emailEnabled'),
      sortValue: (tpl) => Number(tpl.emailEnabled),
      cell: (tpl) =>
        tpl.hasEmail ? (
          <Toggle
            checked={tpl.emailEnabled}
            disabled={!editable || toggleEmail.isPending}
            onChange={(emailEnabled) => toggleEmail.mutate({ key: tpl.key, emailEnabled })}
            label={<span className="sr-only">{t('emails.editor.active')}</span>}
            className="justify-start"
          />
        ) : (
          <span className="text-navy-300">{t('common.none')}</span>
        ),
    },
    {
      key: 'customized',
      header: t('common.status'),
      sortValue: (tpl) => Number(tpl.customized),
      hideBelow: 'sm',
      cell: (tpl) => (tpl.customized ? <Badge tone="warning">{t('emails.customized')}</Badge> : <Badge tone="neutral">{t('emails.default')}</Badge>),
    },
  ]

  if (filters.key) {
    return (
      <QueryState query={query}>
        {() =>
          selected ? (
            <NotificationTemplateEditor key={selected.key} template={selected} onBack={() => setFilter('key', '')} />
          ) : (
            <>
              <PageHeader title={t('emails.title')} />
              <Alert tone="warning" title={t('common.notFound')} action={<Button size="sm" variant="outline" onClick={() => setFilter('key', '')}>{t('common:actions.back')}</Button>} />
            </>
          )
        }
      </QueryState>
    )
  }

  const categories = query.data?.categories ?? []
  const groups = categories.map((c) => ({ category: c, rows: rows.filter((r) => r.category === c) })).filter((g) => g.rows.length > 0)

  return (
    <>
      <PageHeader title={t('emails.title')} subtitle={t('emails.subtitle')} />
      <Card className="mb-6">
        <ListToolbar activeCount={activeCount} onReset={reset}>
          <SearchInput value={filters.q} onChange={(v) => setFilter('q', v)} placeholder={t('emails.search')} />
          <FilterSelect
            label={t('emails.columns.category')}
            value={filters.category}
            onChange={(e) => setFilter('category', e.target.value)}
            options={[{ value: '', label: t('emails.allCategories') }, ...categories.map((c) => ({ value: c, label: t(`emails.categories.${c}`) }))]}
          />
        </ListToolbar>
      </Card>

      <QueryState query={query}>
        {() =>
          groups.length === 0 ? (
            <Card>
              <EmptyState title={t('common:states.noResults')} />
            </Card>
          ) : (
            <div className="space-y-6">
              {groups.map((g) => (
                <Card key={g.category}>
                  <CardHeader title={t(`emails.categories.${g.category}`)} subtitle={t('emails.templatesCount', { count: g.rows.length })} />
                  <div className="mt-3">
                    <DataTable rows={g.rows} columns={columns} rowKey={(tpl) => tpl.key} rowHref={(tpl) => `${ADMIN_PATHS.emails}?key=${tpl.key}`} pageSize={0} />
                  </div>
                </Card>
              ))}
            </div>
          )
        }
      </QueryState>
    </>
  )
}

function Chip({ icon, children }: { icon: typeof faEnvelope; children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-navy-50 px-2.5 py-1 text-xs font-semibold text-navy-600">
      <FontAwesomeIcon icon={icon} className="text-[0.8em]" />
      {children}
    </span>
  )
}
