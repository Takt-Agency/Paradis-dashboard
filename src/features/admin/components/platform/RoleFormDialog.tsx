import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { SelectField, TextArea, TextField } from '@/components/forms/inputs'
import { Button } from '@/components/ui/Button'
import type { AdminRoleRecord, LocalizedText } from '@/domain/types'
import { useAdminMutation } from '../../hooks'
import { createRole, ROLE_KEY_PATTERN, updateRole } from '../../services/roles'
import { AdminModal } from '../Dialogs'
import { pick, useDataLang } from './LangSwitch'

type Props = {
  open: boolean
  onClose: () => void
  /** Rôle à renommer / décrire ; absent = création */
  initial?: AdminRoleRecord
  /** Rôles existants : clés déjà prises et source des permissions initiales */
  roles: AdminRoleRecord[]
}

// Création d'un rôle (clé, nom FR / EN, description, permissions copiées d'un rôle existant) ou renommage d'un rôle, système compris
export function RoleFormDialog({ open, onClose, initial, roles }: Props) {
  const { t } = useTranslation('admin')
  return (
    <AdminModal open={open} onClose={onClose} title={initial ? t('roles.editRole') : t('roles.createRole')} description={initial?.key}>
      {open && <RoleForm key={initial?.key ?? 'new'} initial={initial} roles={roles} onDone={onClose} />}
    </AdminModal>
  )
}

const EMPTY: LocalizedText = { fr: '', en: '' }

function RoleForm({ initial, roles, onDone }: { initial?: AdminRoleRecord; roles: AdminRoleRecord[]; onDone: () => void }) {
  const { t } = useTranslation('admin')
  const lang = useDataLang()
  const [key, setKey] = useState(initial?.key ?? '')
  const [name, setName] = useState<LocalizedText>(initial?.name ?? EMPTY)
  const [description, setDescription] = useState<LocalizedText>(initial?.description ?? EMPTY)
  const [copyFrom, setCopyFrom] = useState('')

  const create = useAdminMutation(createRole, { success: t('roles.created'), onSuccess: onDone })
  const update = useAdminMutation(updateRole, { success: t('roles.updated'), onSuccess: onDone })
  const pending = create.isPending || update.isPending

  const keyValid = ROLE_KEY_PATTERN.test(key)
  const keyTaken = !initial && roles.some((r) => r.key === key)
  const hasDescription = description.fr.trim() || description.en.trim()
  const descriptionValid = !hasDescription || (description.fr.trim() && description.en.trim())
  const valid = (initial || (keyValid && !keyTaken)) && name.fr.trim() && name.en.trim() && descriptionValid

  const submit = () => {
    if (!valid) return
    const trimmed = { name: { fr: name.fr.trim(), en: name.en.trim() }, description: hasDescription ? { fr: description.fr.trim(), en: description.en.trim() } : undefined }
    if (initial) update.mutate({ key: initial.key, ...trimmed })
    else create.mutate({ key, ...trimmed, permissions: roles.find((r) => r.key === copyFrom)?.permissions as never })
  }

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault()
        submit()
      }}
    >
      {!initial && (
        <TextField
          label={t('roles.fields.key')}
          hint={t('roles.fields.keyHint')}
          required
          value={key}
          error={key && !keyValid ? t('roles.fields.keyInvalid') : keyTaken ? t('errors.roleKeyTaken') : undefined}
          onChange={(e) => setKey(e.target.value.trim())}
          autoComplete="off"
        />
      )}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <TextField label={t('roles.fields.nameFr')} required value={name.fr} onChange={(e) => setName({ ...name, fr: e.target.value })} />
        <TextField label={t('roles.fields.nameEn')} required value={name.en} onChange={(e) => setName({ ...name, en: e.target.value })} />
      </div>
      <TextArea label={t('roles.fields.descriptionFr')} rows={2} value={description.fr} onChange={(e) => setDescription({ ...description, fr: e.target.value })} />
      <TextArea
        label={t('roles.fields.descriptionEn')}
        rows={2}
        value={description.en}
        error={hasDescription && !descriptionValid ? t('common.missingTranslation') : undefined}
        onChange={(e) => setDescription({ ...description, en: e.target.value })}
      />
      {!initial && (
        <SelectField
          label={t('roles.fields.copyFrom')}
          hint={t('roles.fields.copyFromHint')}
          value={copyFrom}
          onChange={(e) => setCopyFrom(e.target.value)}
          placeholder={t('roles.fields.noCopy')}
          options={roles.map((r) => ({ value: r.key, label: pick(r.name, lang) }))}
        />
      )}
      <div className="flex flex-col-reverse gap-2 border-t border-navy-50 pt-4 sm:flex-row sm:justify-end">
        <Button variant="outline" onClick={onDone} disabled={pending}>
          {t('common:actions.cancel')}
        </Button>
        <Button type="submit" loading={pending} disabled={!valid}>
          {initial ? t('common:actions.save') : t('common:actions.create')}
        </Button>
      </div>
    </form>
  )
}
