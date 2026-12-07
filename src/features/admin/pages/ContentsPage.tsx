import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { TextArea, TextField } from '@/components/forms/inputs'
import { Alert } from '@/components/ui/Alert'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { PageHeader } from '@/components/ui/PageHeader'
import { QueryState } from '@/components/ui/QueryState'
import { Skeleton } from '@/components/ui/Skeleton'
import { Tabs } from '@/components/ui/Tabs'
import type { Language } from '@/domain/types'
import { cn } from '@/lib/cn'
import { formatDate, formatRelative } from '@/lib/format'
import { LangSwitch, missingLangs, Paragraphs, pick, useDataLang } from '../components/platform/LangSwitch'
import { Toggle } from '../components/Toggle'
import type { ContentPage } from '../demo/referential'
import { ADMIN_QK, useAdminMutation, useCan, useUrlFilters } from '../hooks'
import { fetchContents, saveContent } from '../services/referential'

// Contenus : pages informatives et conditions (CGU, annulation…) — éditeur FR / EN
export function ContentsPage() {
  const { t } = useTranslation('admin')
  const lang = useDataLang()
  const { filters, setFilter } = useUrlFilters({ id: '' })
  const query = useQuery({ queryKey: [ADMIN_QK, 'contents'], queryFn: fetchContents })
  const selected = query.data?.find((c) => c.id === filters.id) ?? query.data?.[0]

  return (
    <>
      <PageHeader title={t('contents.title')} subtitle={t('contents.subtitle')} />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]">
        <Card className="self-start">
          <CardHeader title={t('contents.pages')} />
          <CardBody className="p-3 sm:p-3">
            {query.isPending ? (
              <Skeleton className="h-60 w-full" />
            ) : (
              <ul className="space-y-1">
                {query.data?.map((c) => (
                  <li key={c.id}>
                    <button
                      type="button"
                      onClick={() => setFilter('id', c.id)}
                      aria-current={selected?.id === c.id || undefined}
                      className={cn(
                        'w-full rounded-xl px-3 py-2.5 text-left transition-colors',
                        selected?.id === c.id ? 'bg-mist-blue ring-1 ring-navy-100' : 'hover:bg-navy-50',
                      )}
                    >
                      <span className="flex items-center justify-between gap-2">
                        <span className="truncate text-sm font-semibold text-navy-700">{pick(c.title, lang)}</span>
                        {!c.published && <Badge tone="neutral">{t('contents.draft')}</Badge>}
                      </span>
                      <span className="mt-0.5 block truncate text-xs text-navy-400">
                        /{c.slug} · {formatRelative(c.updatedAt)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>

        <QueryState query={query}>{() => (selected ? <ContentEditor key={selected.id} page={selected} /> : <Alert title={t('common.notFound')} />)}</QueryState>
      </div>
    </>
  )
}

function ContentEditor({ page }: { page: ContentPage }) {
  const { t } = useTranslation('admin')
  const can = useCan()
  const editable = can('referential', 'manage')
  const dataLang = useDataLang()
  const [lang, setLang] = useState<Language>(dataLang)
  const [view, setView] = useState<'edit' | 'preview'>('edit')
  const [title, setTitle] = useState(page.title)
  const [body, setBody] = useState(page.body)
  const [published, setPublished] = useState(page.published)
  const save = useAdminMutation(saveContent, { success: t('contents.saved') })

  const dirty = JSON.stringify([title, body, published]) !== JSON.stringify([page.title, page.body, page.published])
  const missing = missingLangs(title, body)

  return (
    <Card>
      <CardHeader
        title={pick(title, lang) || t('contents.untitled')}
        subtitle={t('contents.lastUpdate', { slug: page.slug, date: formatDate(page.updatedAt) })}
        action={<LangSwitch value={lang} onChange={setLang} missing={missing} />}
      />
      <CardBody className="space-y-5">
        {!editable && <Alert tone="info" title={t('common:states.readOnly')} />}
        <Tabs
          items={[
            { key: 'edit', label: t('contents.edit') },
            { key: 'preview', label: t('contents.preview') },
          ]}
          value={view}
          onChange={setView}
        />
        {view === 'edit' ? (
          <div className="space-y-5">
            <TextField
              label={t('contents.fields.title')}
              required
              disabled={!editable}
              value={title[lang]}
              onChange={(e) => setTitle({ ...title, [lang]: e.target.value })}
            />
            <TextArea
              label={t('contents.fields.body')}
              hint={t('contents.fields.bodyHint')}
              required
              rows={16}
              disabled={!editable}
              value={body[lang]}
              onChange={(e) => setBody({ ...body, [lang]: e.target.value })}
            />
          </div>
        ) : (
          <article className="rounded-2xl bg-mist p-6 ring-1 ring-navy-100/70">
            <h2 className="mb-4 font-display text-2xl font-bold text-navy-700">{title[lang]}</h2>
            <Paragraphs text={body[lang]} />
          </article>
        )}
        <Toggle checked={published} onChange={setPublished} disabled={!editable} label={t('contents.fields.published')} description={t('contents.fields.publishedHint')} />
        {missing.length > 0 && <p className="text-sm text-amber-700">{t('common.missingTranslationList', { langs: missing.map((l) => l.toUpperCase()).join(', ') })}</p>}
        {editable && (
          <div className="flex flex-wrap justify-end gap-2 border-t border-navy-50 pt-5">
            <Button
              variant="outline"
              disabled={!dirty || save.isPending}
              onClick={() => {
                setTitle(page.title)
                setBody(page.body)
                setPublished(page.published)
              }}
            >
              {t('contents.discard')}
            </Button>
            <Button loading={save.isPending} disabled={!dirty || missing.length > 0} onClick={() => save.mutate({ id: page.id, slug: page.slug, title, body, published })}>
              {t('common:actions.save')}
            </Button>
          </div>
        )}
      </CardBody>
    </Card>
  )
}
