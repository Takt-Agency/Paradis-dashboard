import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Checkbox, TextField } from '@/components/forms/inputs'
import { Button } from '@/components/ui/Button'
import { MEDIA_FORMATS, type MediaRequirements } from '../../demo/catalog'
import { useAdminMutation } from '../../hooks'
import { saveMediaRequirements } from '../../services/media'
import { AdminModal } from '../Dialogs'

// Formulaire des exigences appliquées aux médias déposés (résolution, formats, poids, nombre de photos)
export function MediaRequirementsDialog({ open, onClose, initial }: { open: boolean; onClose: () => void; initial: MediaRequirements }) {
  const { t } = useTranslation('admin')
  const [values, setValues] = useState(initial)
  const [wasOpen, setWasOpen] = useState(open)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) setValues(initial)
  }
  const mutation = useAdminMutation(saveMediaRequirements, { success: t('media.requirements.saved'), onSuccess: onClose })

  const num = (key: 'minWidth' | 'minHeight' | 'maxPhotoMb' | 'maxVideoMb' | 'minPhotos') => ({
    type: 'number',
    min: 0,
    value: String(values[key]),
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => setValues((v) => ({ ...v, [key]: Number(e.target.value) })),
  })
  const invalid = [values.minWidth, values.minHeight, values.maxPhotoMb, values.maxVideoMb, values.minPhotos].some((n) => !Number.isFinite(n) || n <= 0) || values.formats.length === 0

  const toggleFormat = (f: string, checked: boolean) =>
    setValues((v) => ({ ...v, formats: checked ? [...v.formats, f] : v.formats.filter((x) => x !== f) }))

  return (
    <AdminModal
      open={open}
      onClose={onClose}
      title={t('media.requirements.title')}
      description={t('media.requirements.subtitle')}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            {t('common:actions.cancel')}
          </Button>
          <Button onClick={() => mutation.mutate(values)} loading={mutation.isPending} disabled={invalid}>
            {t('common:actions.save')}
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <TextField label={t('media.requirements.minWidth')} hint={t('media.requirements.pixels')} {...num('minWidth')} />
        <TextField label={t('media.requirements.minHeight')} hint={t('media.requirements.pixels')} {...num('minHeight')} />
        <TextField label={t('media.requirements.maxPhotoMb')} hint={t('media.requirements.megabytes')} {...num('maxPhotoMb')} />
        <TextField label={t('media.requirements.maxVideoMb')} hint={t('media.requirements.megabytes')} {...num('maxVideoMb')} />
        <TextField label={t('media.requirements.minPhotos')} hint={t('media.requirements.minPhotosHint')} {...num('minPhotos')} />
      </div>
      <fieldset className="mt-5">
        <legend className="text-sm font-semibold text-navy-700">{t('media.requirements.formats')}</legend>
        <div className="mt-3 flex flex-wrap gap-x-6 gap-y-3">
          {MEDIA_FORMATS.map((f) => (
            <Checkbox key={f} label={f.toUpperCase()} checked={values.formats.includes(f)} onChange={(e) => toggleFormat(f, e.target.checked)} />
          ))}
        </div>
      </fieldset>
    </AdminModal>
  )
}
