import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { TextArea, TextField } from '@/components/forms/inputs'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { QueryState } from '@/components/ui/QueryState'
import { ASSISTANT_PAGES, type AssistantSettings } from '../../demo/assistant'
import { ADMIN_QK, useAdminMutation, useCan } from '../../hooks'
import { fetchAssistantSettings, saveAssistantSettings } from '../../services/assistant'
import { Toggle } from '../Toggle'

// Onglet « Paramètres » de l'assistant : accueil, horaires du support, activation par page
export function AssistantSettingsPanel() {
  const query = useQuery({ queryKey: [ADMIN_QK, 'assistant', 'settings'], queryFn: fetchAssistantSettings })
  return <QueryState query={query}>{(settings) => <SettingsForm initial={settings} />}</QueryState>
}

function SettingsForm({ initial }: { initial: AssistantSettings }) {
  const { t } = useTranslation('admin')
  const can = useCan()
  const editable = can('assistant', 'manage')
  const [value, setValue] = useState<AssistantSettings>(initial)
  const save = useAdminMutation(saveAssistantSettings, { success: t('assistant.settings.saved') })
  const dirty = JSON.stringify(value) !== JSON.stringify(initial)
  const valid = value.welcome.fr.trim() && value.welcome.en.trim()

  return (
    <form
      className="grid grid-cols-1 gap-6 lg:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault()
        if (valid) save.mutate(value)
      }}
    >
      <Card>
        <CardHeader title={t('assistant.settings.messagesTitle')} subtitle={t('assistant.settings.messagesSubtitle')} />
        <CardBody className="space-y-4">
          {!editable && <Alert tone="info" title={t('common:states.readOnly')} />}
          <TextArea label={t('assistant.settings.welcomeFr')} required rows={3} disabled={!editable} value={value.welcome.fr} onChange={(e) => setValue({ ...value, welcome: { ...value.welcome, fr: e.target.value } })} />
          <TextArea label={t('assistant.settings.welcomeEn')} required rows={3} disabled={!editable} value={value.welcome.en} onChange={(e) => setValue({ ...value, welcome: { ...value.welcome, en: e.target.value } })} />
          <TextField label={t('assistant.settings.hoursFr')} disabled={!editable} value={value.supportHours.fr} onChange={(e) => setValue({ ...value, supportHours: { ...value.supportHours, fr: e.target.value } })} />
          <TextField label={t('assistant.settings.hoursEn')} disabled={!editable} value={value.supportHours.en} onChange={(e) => setValue({ ...value, supportHours: { ...value.supportHours, en: e.target.value } })} />
          <Toggle
            checked={value.transferEnabled}
            disabled={!editable}
            onChange={(transferEnabled) => setValue({ ...value, transferEnabled })}
            label={t('assistant.settings.transfer')}
            description={t('assistant.settings.transferHint')}
          />
        </CardBody>
      </Card>

      <Card className="self-start">
        <CardHeader title={t('assistant.settings.pagesTitle')} subtitle={t('assistant.settings.pagesSubtitle')} />
        <CardBody className="space-y-4">
          {ASSISTANT_PAGES.map((page) => (
            <Toggle
              key={page}
              checked={value.pages[page]}
              disabled={!editable}
              onChange={(on) => setValue({ ...value, pages: { ...value.pages, [page]: on } })}
              label={t(`assistant.pages.${page}`)}
            />
          ))}
          {editable && (
            <div className="flex justify-end gap-2 border-t border-navy-50 pt-4">
              <Button variant="outline" disabled={!dirty || save.isPending} onClick={() => setValue(initial)}>
                {t('contents.discard')}
              </Button>
              <Button type="submit" loading={save.isPending} disabled={!dirty || !valid}>
                {t('common:actions.save')}
              </Button>
            </div>
          )}
        </CardBody>
      </Card>
    </form>
  )
}
