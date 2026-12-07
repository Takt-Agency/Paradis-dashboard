import { faArrowLeft, faTriangleExclamation } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useQuery } from '@tanstack/react-query'
import { useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Field, inputClass } from '@/components/forms/Field'
import { FilterSelect } from '@/components/forms/inputs'
import { SearchInput } from '@/components/forms/SearchInput'
import { Alert } from '@/components/ui/Alert'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { DataTable, type Column } from '@/components/ui/DataTable'
import { PageHeader } from '@/components/ui/PageHeader'
import { QueryState } from '@/components/ui/QueryState'
import type { Language } from '@/domain/types'
import { cn } from '@/lib/cn'
import { formatDate } from '@/lib/format'
import { matches } from '@/lib/text'
import { EmailPreview, unknownVariables } from '../components/platform/EmailPreview'
import { LangSwitch, missingLangs, useDataLang } from '../components/platform/LangSwitch'
import { TextCell } from '../components/Thumb'
import { ListToolbar } from '../components/ListToolbar'
import { Toggle } from '../components/Toggle'
import { SAMPLE_VALUES, type EmailTemplate } from '../demo/referential'
import { ADMIN_QK, useAdminMutation, useCan, useUrlFilters } from '../hooks'
import { ADMIN_PATHS } from '../nav'
import { fetchEmailTemplates, saveEmailTemplate } from '../services/referential'

// Notifications et emails : modèles FR / EN des emails système (CDC §18)
export function EmailsPage() {
  const { t } = useTranslation('admin')
  const { filters, setFilter, reset, activeCount } = useUrlFilters({ q: '', recipient: '', id: '' })
  const query = useQuery({ queryKey: [ADMIN_QK, 'email-templates'], queryFn: fetchEmailTemplates })
  const selected = query.data?.find((e) => e.id === filters.id)

  const rows = useMemo(
    () =>
      query.data?.filter(
        (e) =>
          (!filters.recipient || e.recipient === filters.recipient) &&
          matches(filters.q, t(`emails.templates.${e.key}`), t(`emails.triggers.${e.key}`), e.subject.fr, e.subject.en),
      ),
    [query.data, filters.q, filters.recipient, t],
  )

  const columns: Column<EmailTemplate>[] = [
    { key: 'name', header: t('emails.columns.name'), cell: (e) => <TextCell title={t(`emails.templates.${e.key}`)} subtitle={t(`emails.triggers.${e.key}`)} />, sortValue: (e) => t(`emails.templates.${e.key}`) },
    { key: 'recipient', header: t('emails.columns.recipient'), cell: (e) => t(`emails.recipients.${e.recipient}`), sortValue: (e) => e.recipient, hideBelow: 'sm' },
    { key: 'updated', header: t('common.updatedAt'), cell: (e) => formatDate(e.updatedAt), sortValue: (e) => e.updatedAt, hideBelow: 'md' },
    {
      key: 'active',
      header: t('common.status'),
      cell: (e) => <Badge tone={e.active ? 'success' : 'neutral'}>{t(e.active ? 'emails.active' : 'emails.inactive')}</Badge>,
      sortValue: (e) => Number(e.active),
    },
  ]

  if (filters.id) {
    return (
      <QueryState query={query}>
        {() =>
          selected ? (
            <TemplateEditor key={selected.id} template={selected} onBack={() => setFilter('id', '')} />
          ) : (
            <>
              <PageHeader title={t('emails.title')} />
              <Alert tone="warning" title={t('common.notFound')} action={<Button size="sm" variant="outline" onClick={() => setFilter('id', '')}>{t('common:actions.back')}</Button>} />
            </>
          )
        }
      </QueryState>
    )
  }

  return (
    <>
      <PageHeader title={t('emails.title')} subtitle={t('emails.subtitle')} />
      <Card>
        <ListToolbar activeCount={activeCount} onReset={reset}>
          <SearchInput value={filters.q} onChange={(v) => setFilter('q', v)} placeholder={t('emails.search')} />
          <FilterSelect
            label={t('emails.columns.recipient')}
            value={filters.recipient}
            onChange={(e) => setFilter('recipient', e.target.value)}
            options={[
              { value: '', label: t('emails.allRecipients') },
              { value: 'client', label: t('emails.recipients.client') },
              { value: 'partner', label: t('emails.recipients.partner') },
            ]}
          />
        </ListToolbar>
        <DataTable
          rows={rows}
          columns={columns}
          rowKey={(e) => e.id}
          loading={query.isPending}
          rowHref={(e) => `${ADMIN_PATHS.emails}?id=${e.id}`}
          pageSize={20}
        />
      </Card>
    </>
  )
}

type FieldName = 'subject' | 'body'

function TemplateEditor({ template, onBack }: { template: EmailTemplate; onBack: () => void }) {
  const { t } = useTranslation('admin')
  const can = useCan()
  const editable = can('notifications', 'manage')
  const dataLang = useDataLang()
  const [lang, setLang] = useState<Language>(dataLang)
  const [subject, setSubject] = useState(template.subject)
  const [body, setBody] = useState(template.body)
  const [active, setActive] = useState(template.active)
  const subjectRef = useRef<HTMLInputElement>(null)
  const bodyRef = useRef<HTMLTextAreaElement>(null)
  const lastField = useRef<FieldName>('body')

  const save = useAdminMutation(saveEmailTemplate, { success: t('emails.saved') })
  const dirty = JSON.stringify([subject, body, active]) !== JSON.stringify([template.subject, template.body, template.active])
  const missing = missingLangs(subject, body)
  const unknown = unknownVariables(`${subject[lang]} ${body[lang]}`, template.variables)
  const name = t(`emails.templates.${template.key}`)

  // Insère {{variable}} à la position du curseur dans le dernier champ utilisé
  const insertVariable = (variable: string) => {
    const field = lastField.current
    const el = field === 'subject' ? subjectRef.current : bodyRef.current
    const token = `{{${variable}}}`
    const current = (field === 'subject' ? subject : body)[lang]
    const start = el?.selectionStart ?? current.length
    const end = el?.selectionEnd ?? current.length
    const next = current.slice(0, start) + token + current.slice(end)
    const setter = field === 'subject' ? setSubject : setBody
    setter((v) => ({ ...v, [lang]: next }))
    requestAnimationFrame(() => {
      el?.focus()
      el?.setSelectionRange(start + token.length, start + token.length)
    })
  }

  return (
    <>
      <PageHeader
        title={name}
        subtitle={t(`emails.triggers.${template.key}`)}
        breadcrumb={[{ label: t('emails.title'), to: ADMIN_PATHS.emails }, { label: name }]}
        actions={
          <>
            <Button variant="outline" icon={faArrowLeft} onClick={onBack}>
              {t('common:actions.back')}
            </Button>
            {editable && (
              <Button
                loading={save.isPending}
                disabled={!dirty || missing.length > 0}
                onClick={() => save.mutate({ id: template.id, subject, body, active })}
              >
                {t('common:actions.save')}
              </Button>
            )}
          </>
        }
      />

      {!editable && <Alert tone="info" className="mb-6" title={t('common:states.readOnly')} />}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader
            title={t('emails.editor.title')}
            subtitle={t(`emails.recipients.${template.recipient}`)}
            action={<LangSwitch value={lang} onChange={setLang} missing={missing} />}
          />
          <CardBody className="space-y-5">
            <Field label={t('emails.editor.subject')} required>
              {(a11y) => (
                <input
                  {...a11y}
                  ref={subjectRef}
                  disabled={!editable}
                  value={subject[lang]}
                  onFocus={() => (lastField.current = 'subject')}
                  onChange={(e) => setSubject({ ...subject, [lang]: e.target.value })}
                  className={cn(inputClass, 'h-11')}
                />
              )}
            </Field>
            <Field label={t('emails.editor.body')} required>
              {(a11y) => (
                <textarea
                  {...a11y}
                  ref={bodyRef}
                  rows={12}
                  disabled={!editable}
                  value={body[lang]}
                  onFocus={() => (lastField.current = 'body')}
                  onChange={(e) => setBody({ ...body, [lang]: e.target.value })}
                  className={cn(inputClass, 'py-3 font-mono text-sm')}
                />
              )}
            </Field>

            <div>
              <p className="text-sm font-semibold text-navy-700">{t('emails.editor.variables')}</p>
              <p className="mt-0.5 text-xs text-navy-400">{t('emails.editor.variablesHint')}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {template.variables.map((v) => (
                  <button
                    key={v}
                    type="button"
                    disabled={!editable}
                    onClick={() => insertVariable(v)}
                    className="rounded-lg bg-turquoise-50 px-2.5 py-1 font-mono text-xs font-semibold text-turquoise-600 transition-colors hover:bg-turquoise-100 disabled:opacity-50"
                  >
                    {`{{${v}}}`}
                  </button>
                ))}
              </div>
            </div>

            {unknown.length > 0 && (
              <p className="flex items-center gap-2 text-sm text-amber-700">
                <FontAwesomeIcon icon={faTriangleExclamation} />
                {t('emails.editor.unknownVariables', { list: unknown.map((v) => `{{${v}}}`).join(', ') })}
              </p>
            )}
            {missing.length > 0 && <p className="text-sm text-amber-700">{t('common.missingTranslationList', { langs: missing.map((l) => l.toUpperCase()).join(', ') })}</p>}

            <Toggle checked={active} onChange={setActive} disabled={!editable} label={t('emails.editor.active')} description={t('emails.editor.activeHint')} />
          </CardBody>
        </Card>

        <Card>
          <CardHeader title={t('emails.preview.title')} subtitle={t('emails.preview.subtitle')} />
          <CardBody>
            <EmailPreview subject={subject[lang]} body={body[lang]} values={SAMPLE_VALUES} />
          </CardBody>
        </Card>
      </div>
    </>
  )
}
