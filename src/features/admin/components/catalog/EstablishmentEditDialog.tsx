import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/Button'
import type { Establishment, EstablishmentDetails } from '@/domain/types'
import { useAdminMutation } from '../../hooks'
import { updateEstablishment, type EstablishmentFields } from '../../services/catalog'
import { AdminModal } from '../Dialogs'
import { cleanFields, EstablishmentFieldsForm, validateFields } from './EstablishmentFieldsForm'

// Modification des champs de base d'un établissement par l'administration (PATCH /admin/establishments/:id)
export function EstablishmentEditDialog({ establishment: e, details, onClose }: { establishment: Establishment; details: EstablishmentDetails; onClose: () => void }) {
  const { t } = useTranslation('admin')
  const [fields, setFields] = useState<EstablishmentFields>({
    name: e.name,
    category: e.category,
    city: e.city,
    district: details.district ?? '',
    address: details.address ?? '',
    description: details.description,
    practicalInfo: details.practicalInfo,
    checkInTime: details.checkInTime,
    checkOutTime: details.checkOutTime,
  })
  const [touched, setTouched] = useState(false)
  const errors = touched ? validateFields(fields, t) : {}
  const save = useAdminMutation(updateEstablishment, { success: t('establishments.edit.done'), onSuccess: onClose })

  const submit = () => {
    setTouched(true)
    if (Object.keys(validateFields(fields, t)).length) return
    save.mutate({ id: e.id, patch: cleanFields(fields) })
  }

  return (
    <AdminModal
      open
      onClose={onClose}
      title={t('establishments.edit.title')}
      description={t('establishments.edit.subtitle')}
      size="lg"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            {t('common:actions.cancel')}
          </Button>
          <Button onClick={submit} loading={save.isPending}>
            {t('common:actions.save')}
          </Button>
        </>
      }
    >
      <EstablishmentFieldsForm value={fields} onChange={setFields} errors={errors} />
    </AdminModal>
  )
}
