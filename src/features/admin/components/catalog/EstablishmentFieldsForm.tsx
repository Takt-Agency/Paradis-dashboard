import { useTranslation } from 'react-i18next'
import { SelectField, TextArea, TextField } from '@/components/forms/inputs'
import type { EstablishmentCategory } from '@/domain/types'
import type { EstablishmentFields } from '../../services/catalog'

export const ESTABLISHMENT_CATEGORIES: EstablishmentCategory[] = ['hotel', 'residence', 'guesthouse', 'apartment', 'villa', 'ecolodge']

export const EMPTY_FIELDS: EstablishmentFields = {
  name: '',
  category: 'hotel',
  city: '',
  district: '',
  address: '',
  description: '',
  practicalInfo: '',
  checkInTime: '14:00',
  checkOutTime: '11:00',
}

/** Erreurs de validation locale des champs de base */
export function validateFields(f: EstablishmentFields, t: (key: string) => string): Partial<Record<keyof EstablishmentFields, string>> {
  const errors: Partial<Record<keyof EstablishmentFields, string>> = {}
  if (f.name.trim().length < 2) errors.name = t('establishments.form.errors.name')
  if (f.city.trim().length < 2) errors.city = t('establishments.form.errors.city')
  return errors
}

/** Champs envoyés à l'API : chaînes vides des champs facultatifs retirées */
export function cleanFields(f: EstablishmentFields): EstablishmentFields {
  return {
    ...f,
    name: f.name.trim(),
    city: f.city.trim(),
    district: f.district?.trim() || undefined,
    address: f.address?.trim() || undefined,
    description: f.description.trim(),
    practicalInfo: f.practicalInfo.trim(),
  }
}

// Champs de base d'un établissement, communs à la création et à la modification par l'administration
export function EstablishmentFieldsForm({
  value,
  onChange,
  errors = {},
}: {
  value: EstablishmentFields
  onChange: (next: EstablishmentFields) => void
  errors?: Partial<Record<keyof EstablishmentFields, string>>
}) {
  const { t } = useTranslation('admin')
  const set = <K extends keyof EstablishmentFields>(key: K, v: EstablishmentFields[K]) => onChange({ ...value, [key]: v })

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <TextField label={t('establishments.columns.name')} required value={value.name} onChange={(e) => set('name', e.target.value)} error={errors.name} maxLength={120} />
      </div>
      <SelectField
        label={t('establishments.columns.category')}
        required
        value={value.category}
        onChange={(e) => set('category', e.target.value as EstablishmentCategory)}
        options={ESTABLISHMENT_CATEGORIES.map((c) => ({ value: c, label: t(`common:domain.categories.${c}`) }))}
      />
      <TextField label={t('common.city')} required value={value.city} onChange={(e) => set('city', e.target.value)} error={errors.city} maxLength={80} />
      <TextField label={t('establishments.form.district')} value={value.district ?? ''} onChange={(e) => set('district', e.target.value)} maxLength={80} />
      <TextField label={t('establishments.form.address')} value={value.address ?? ''} onChange={(e) => set('address', e.target.value)} maxLength={200} />
      <TextField label={t('establishments.form.checkInTime')} type="time" value={value.checkInTime} onChange={(e) => set('checkInTime', e.target.value)} />
      <TextField label={t('establishments.form.checkOutTime')} type="time" value={value.checkOutTime} onChange={(e) => set('checkOutTime', e.target.value)} />
      <div className="sm:col-span-2">
        <TextArea label={t('establishments.form.description')} rows={4} value={value.description} onChange={(e) => set('description', e.target.value)} maxLength={10_000} />
      </div>
      <div className="sm:col-span-2">
        <TextArea label={t('establishments.form.practicalInfo')} rows={3} value={value.practicalInfo} onChange={(e) => set('practicalInfo', e.target.value)} maxLength={5_000} hint={t('establishments.form.practicalInfoHint')} />
      </div>
    </div>
  )
}
