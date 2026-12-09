import { faArrowLeft, faBell, faRotateLeft, faTriangleExclamation } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Field, inputClass } from '@/components/forms/Field'
import { Alert } from '@/components/ui/Alert'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { PageHeader } from '@/components/ui/PageHeader'
import { Skeleton } from '@/components/ui/Skeleton'
import type { Language, LocalizedText, NotificationTemplate } from '@/domain/types'
import { useDebouncedValue } from '@/hooks/useDebouncedValue'
import { cn } from '@/lib/cn'
import { ADMIN_QK, useAdminMutation, useCan, useDialog } from '../../hooks'
import { ADMIN_PATHS } from '../../nav'
import { previewNotificationTemplate, resetNotificationTemplate, saveNotificationTemplate, type NotificationTemplateDraft } from '../../services/referential'
import { AdminConfirm } from '../Dialogs'
import { Toggle } from '../Toggle'
import { EmailPreview, unknownVariables } from './EmailPreview'
import { LangSwitch, missingLangs, pick, useDataLang } from './LangSwitch'
import { useInsertAtCursor, VariableChips } from './VariableChips'

type FieldName = 'subject' | 'body' | 'notifTitle' | 'notifBody'
const EMPTY: LocalizedText = { fr: '', en: '' }

// Éditeur d'un modèle de notification : textes e-mail et in-app FR / EN, variables, aperçu rendu par l'API,
// envoi de l'e-mail activable, retour au modèle par défaut.
export function NotificationTemplateEditor({ template, onBack }: { template: NotificationTemplate; onBack: () => void }) {
  const { t } = useTranslation('admin')
  const can = useCan()
  const editable = can('notifications', 'manage')
  const dataLang = useDataLang()
  const [lang, setLang] = useState<Language>(dataLang)
  const [draft, setDraft] = useState<Record<FieldName, LocalizedText>>(() => fromTemplate(template))
  const [emailEnabled, setEmailEnabled] = useState(template.emailEnabled)
  const { bind, insert } = useInsertAtCursor<FieldName>(template.hasEmail ? 'body' : 'notifBody')
  const resetDialog = useDialog()

  const save = useAdminMutation(saveNotificationTemplate, { success: t('emails.saved') })
  const reset = useAdminMutation((key: string, actor) => resetNotificationTemplate(key, actor), {
    success: t('emails.editor.resetDone'),
    onSuccess: (data) => {
      setDraft(fromTemplate(data))
      setEmailEnabled(data.emailEnabled)
      resetDialog.close()
    },
  })

  const current = fromTemplate(template)
  const dirty = JSON.stringify([draft, emailEnabled]) !== JSON.stringify([current, template.emailEnabled])
  const activeFields: FieldName[] = [...(template.hasEmail ? (['subject', 'body'] as FieldName[]) : []), ...(template.hasNotif ? (['notifTitle', 'notifBody'] as FieldName[]) : [])]
  const missing = missingLangs(...activeFields.map((f) => draft[f]))
  const unknown = unknownVariables(activeFields.map((f) => draft[f][lang]).join(' '), template.variables)

  // Aperçu rendu par l'API avec le brouillon courant (retardé pendant la saisie)
  const apiDraft: NotificationTemplateDraft = {
    ...(template.hasEmail ? { subject: draft.subject, body: draft.body } : {}),
    ...(template.hasNotif ? { notifTitle: draft.notifTitle, notifBody: draft.notifBody } : {}),
  }
  const previewKey = useDebouncedValue(JSON.stringify([lang, apiDraft]), 500)
  const preview = useQuery({
    queryKey: [ADMIN_QK, 'notification-preview', template.key, previewKey],
    queryFn: () => previewNotificationTemplate(template.key, lang, missing.length ? undefined : apiDraft),
    placeholderData: keepPreviousData,
  })

  const setField = (name: FieldName, value: string) => setDraft((d) => ({ ...d, [name]: { ...d[name], [lang]: value } }))
  const insertVariable = (name: string) =>
    insert(`{{${name}}}`, Object.fromEntries(activeFields.map((f) => [f, draft[f][lang]])) as Record<FieldName, string>, setField)

  const submit = () =>
    save.mutate({
      key: template.key,
      ...(template.hasEmail ? { subject: draft.subject, body: draft.body } : {}),
      ...(template.hasNotif ? { notifTitle: draft.notifTitle, notifBody: draft.notifBody } : {}),
      emailEnabled,
    })

  const title = pick(template.description, dataLang)

  return (
    <>
      <PageHeader
        title={title}
        subtitle={
          <span className="inline-flex flex-wrap items-center gap-2">
            <code className="rounded bg-navy-50 px-1.5 py-0.5 font-mono text-xs text-navy-600">{template.key}</code>
            <Badge tone="neutral" dot={false}>{t(`emails.audiences.${template.audience}`)}</Badge>
            {template.customized && <Badge tone="warning">{t('emails.customized')}</Badge>}
          </span>
        }
        breadcrumb={[{ label: t('emails.title'), to: ADMIN_PATHS.emails }, { label: title }]}
        actions={
          <>
            <Button variant="outline" icon={faArrowLeft} onClick={onBack}>
              {t('common:actions.back')}
            </Button>
            {editable && (
              <>
                <Button variant="outline" icon={faRotateLeft} disabled={!template.customized || save.isPending} onClick={() => resetDialog.open(true)}>
                  {t('emails.editor.reset')}
                </Button>
                <Button loading={save.isPending} disabled={!dirty || missing.length > 0} onClick={submit}>
                  {t('common:actions.save')}
                </Button>
              </>
            )}
          </>
        }
      />

      {!editable && <Alert tone="info" className="mb-6" title={t('common:states.readOnly')} />}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader title={t('emails.editor.title')} action={<LangSwitch value={lang} onChange={setLang} missing={missing} />} />
          <CardBody className="space-y-5">
            {template.hasEmail && (
              <section className="space-y-4">
                <h3 className="text-xs font-semibold tracking-wide text-navy-400 uppercase">{t('emails.channels.email')}</h3>
                <Field label={t('emails.editor.subject')} required>
                  {(a11y) => <input {...a11y} {...bind('subject')} disabled={!editable} value={draft.subject[lang]} onChange={(e) => setField('subject', e.target.value)} className={cn(inputClass, 'h-11')} />}
                </Field>
                <Field label={t('emails.editor.body')} required>
                  {(a11y) => (
                    <textarea {...a11y} {...bind('body')} rows={10} disabled={!editable} value={draft.body[lang]} onChange={(e) => setField('body', e.target.value)} className={cn(inputClass, 'py-3 font-mono text-sm')} />
                  )}
                </Field>
                <Toggle checked={emailEnabled} onChange={setEmailEnabled} disabled={!editable} label={t('emails.editor.active')} description={t('emails.editor.activeHint')} />
              </section>
            )}
            {template.hasNotif && (
              <section className="space-y-4">
                <h3 className="text-xs font-semibold tracking-wide text-navy-400 uppercase">{t('emails.channels.inApp')}</h3>
                <Field label={t('emails.editor.notifTitle')} required>
                  {(a11y) => (
                    <input {...a11y} {...bind('notifTitle')} disabled={!editable} value={draft.notifTitle[lang]} onChange={(e) => setField('notifTitle', e.target.value)} className={cn(inputClass, 'h-11')} />
                  )}
                </Field>
                <Field label={t('emails.editor.notifBody')} required>
                  {(a11y) => (
                    <textarea {...a11y} {...bind('notifBody')} rows={4} disabled={!editable} value={draft.notifBody[lang]} onChange={(e) => setField('notifBody', e.target.value)} className={cn(inputClass, 'py-3 font-mono text-sm')} />
                  )}
                </Field>
              </section>
            )}

            <VariableChips variables={template.variables} onInsert={insertVariable} disabled={!editable} />

            {unknown.length > 0 && (
              <p className="flex items-center gap-2 text-sm text-amber-700">
                <FontAwesomeIcon icon={faTriangleExclamation} />
                {t('emails.editor.unknownVariables', { list: unknown.map((v) => `{{${v}}}`).join(', ') })}
              </p>
            )}
            {missing.length > 0 && <p className="text-sm text-amber-700">{t('common.missingTranslationList', { langs: missing.map((l) => l.toUpperCase()).join(', ') })}</p>}
          </CardBody>
        </Card>

        <Card className="self-start">
          <CardHeader title={t('emails.preview.title')} subtitle={t('emails.preview.subtitle')} />
          <CardBody className={cn('space-y-6 transition-opacity', preview.isFetching && 'opacity-70')}>
            {preview.isPending ? (
              <Skeleton className="h-64 w-full" />
            ) : preview.isError ? (
              <Alert tone="warning" title={t('emails.preview.error')} />
            ) : (
              <>
                {template.hasEmail && <EmailPreview subject={preview.data.subject ?? ''} body={preview.data.body ?? ''} values={{}} />}
                {template.hasNotif && (
                  <div>
                    <p className="mb-2 text-xs font-semibold tracking-wide text-navy-400 uppercase">{t('emails.preview.inApp')}</p>
                    <div className="flex gap-3 rounded-2xl bg-white p-4 ring-1 ring-navy-100">
                      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-50 text-brand-600">
                        <FontAwesomeIcon icon={faBell} />
                      </span>
                      <div className="min-w-0">
                        <p className="font-semibold text-navy-700">{preview.data.notifTitle}</p>
                        <p className="mt-0.5 text-sm text-navy-500">{preview.data.notifBody}</p>
                      </div>
                    </div>
                  </div>
                )}
              </>
            )}
          </CardBody>
        </Card>
      </div>

      <AdminConfirm
        open={resetDialog.isOpen}
        onClose={resetDialog.close}
        onConfirm={() => reset.mutate(template.key)}
        title={t('emails.editor.resetTitle')}
        tone="danger"
        confirmLabel={t('emails.editor.reset')}
        loading={reset.isPending}
      >
        <p className="text-sm text-navy-500">{t('emails.editor.resetBody')}</p>
      </AdminConfirm>
    </>
  )
}

const fromTemplate = (t: NotificationTemplate): Record<FieldName, LocalizedText> => ({
  subject: { ...(t.subject ?? EMPTY) },
  body: { ...(t.body ?? EMPTY) },
  notifTitle: { ...(t.notifTitle ?? EMPTY) },
  notifBody: { ...(t.notifBody ?? EMPTY) },
})
