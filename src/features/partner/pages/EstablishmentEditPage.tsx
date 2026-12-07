import { faFloppyDisk, faPaperPlane } from '@fortawesome/free-solid-svg-icons'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useParams } from 'react-router-dom'
import { SelectField, TextArea, TextField } from '@/components/forms/inputs'
import { Alert } from '@/components/ui/Alert'
import { StatusBadge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { PageHeader } from '@/components/ui/PageHeader'
import { Skeleton } from '@/components/ui/Skeleton'
import { useToast } from '@/components/ui/Toast'
import type { EstablishmentCategory } from '@/domain/types'
import { AccessHint } from '../components/AccessHint'
import { MediaGallery } from '../components/MediaGallery'
import { NotFoundCard } from '../components/NotFoundCard'
import { usePartnerAccess } from '../hooks/usePartnerAccess'
import { errorMessage } from '../lib/errors'
import { MEDIA_RULES } from '../lib/media'
import { PARTNER_PATHS } from '../nav'
import { fetchEstablishment, saveEstablishment, submitEstablishment } from '../services/establishments'
import type { EstablishmentFull, EstablishmentInput } from '../types'

const CATEGORIES: EstablishmentCategory[] = ['hotel', 'residence', 'guesthouse', 'apartment', 'villa', 'ecolodge']

const EMPTY: EstablishmentInput = {
  name: '', category: 'hotel', city: '', pricePerNight: 0, capacity: 2, description: '', practicalInfo: '', checkInTime: '14:00', checkOutTime: '11:00', media: [],
}

// Création / édition d'un établissement, galerie médias et soumission pour validation (CDC §7, §15.2)
export function EstablishmentEditPage() {
  const { t } = useTranslation('partner')
  const { id } = useParams()
  const { user } = usePartnerAccess()
  const query = useQuery({ queryKey: ['partner', 'establishment', user.id, id], queryFn: () => fetchEstablishment(user.id, id!), enabled: Boolean(id) })
  const crumbs = [{ label: t('establishments.title'), to: PARTNER_PATHS.establishments }]

  if (id && query.isPending) return <Skeleton className="h-96 w-full" />
  if (id && !query.data) {
    return (
      <>
        <PageHeader title={t('establishments.title')} breadcrumb={crumbs} />
        <NotFoundCard backTo={PARTNER_PATHS.establishments} />
      </>
    )
  }
  return <EstablishmentForm key={id ?? 'new'} establishment={query.data ?? undefined} />
}

function EstablishmentForm({ establishment }: { establishment?: EstablishmentFull }) {
  const { t } = useTranslation('partner')
  const toast = useToast()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { user, canEdit, canSubmit, editHint, submitHint } = usePartnerAccess()
  const [form, setForm] = useState<EstablishmentInput>(() => (establishment ? pick(establishment) : EMPTY))
  const [showErrors, setShowErrors] = useState(false)
  const [confirmSubmit, setConfirmSubmit] = useState(false)
  const set = <K extends keyof EstablishmentInput>(key: K, value: EstablishmentInput[K]) => setForm((f) => ({ ...f, [key]: value }))

  const errors = {
    name: !form.name.trim() ? t('form.required') : undefined,
    city: !form.city.trim() ? t('form.required') : undefined,
    description: !form.description.trim() ? t('form.required') : undefined,
    pricePerNight: form.pricePerNight <= 0 ? t('form.positive') : undefined,
    capacity: form.capacity < 1 ? t('form.positive') : undefined,
  }
  const valid = Object.values(errors).every((e) => !e)
  const photos = form.media.filter((m) => m.kind === 'photo').length
  const enoughPhotos = photos >= MEDIA_RULES.minEstablishmentPhotos
  const status = establishment?.status ?? 'draft'
  const submittable = status === 'draft' || status === 'disabled'

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['partner'] })
  const save = useMutation({ mutationFn: () => saveEstablishment(user.id, establishment?.id, form) })
  const submit = useMutation({ mutationFn: (id: string) => submitEstablishment(user.id, id) })

  async function onSave(e?: FormEvent) {
    e?.preventDefault()
    setShowErrors(true)
    if (!valid) return
    try {
      const saved = await save.mutateAsync()
      await refresh()
      toast.success(t('establishments.saved'))
      if (!establishment) navigate(PARTNER_PATHS.establishment(saved.id), { replace: true })
    } catch (err) {
      toast.error(errorMessage(t, err))
    }
  }

  async function onSubmitForReview() {
    try {
      const saved = await save.mutateAsync()
      await submit.mutateAsync(saved.id)
      await refresh()
      setConfirmSubmit(false)
      toast.success(t('establishments.submitted'))
      if (!establishment) navigate(PARTNER_PATHS.establishment(saved.id), { replace: true })
    } catch (err) {
      setConfirmSubmit(false)
      toast.error(errorMessage(t, err))
    }
  }

  return (
    <>
      <PageHeader
        title={establishment?.name ?? t('establishments.new')}
        breadcrumb={[{ label: t('establishments.title'), to: PARTNER_PATHS.establishments }, { label: establishment?.name ?? t('establishments.new') }]}
        subtitle={establishment && <StatusBadge family="establishment" status={establishment.status} />}
        actions={
          <>
            <Button variant="outline" icon={faFloppyDisk} onClick={() => void onSave()} loading={save.isPending && !confirmSubmit} disabled={!canEdit}>
              {t('form.saveDraft')}
            </Button>
            {submittable && (
              <Button
                icon={faPaperPlane}
                onClick={() => {
                  setShowErrors(true)
                  if (valid) setConfirmSubmit(true)
                }}
                disabled={!canSubmit || !enoughPhotos}
                title={submitHint ?? (!enoughPhotos ? t('media.missing', { count: MEDIA_RULES.minEstablishmentPhotos - photos }) : undefined)}
              >
                {t('form.submitForReview')}
              </Button>
            )}
          </>
        }
      />

      <div className="mb-6 space-y-3">
        {establishment?.reviewNote && (
          <Alert tone="danger" title={t('form.reviewNoteTitle')}>
            {establishment.reviewNote}
          </Alert>
        )}
        {status === 'pending' && <Alert tone="info" title={t('form.pendingTitle')}>{t('form.pendingBody')}</Alert>}
        {status === 'suspended' && <Alert tone="danger" title={t('establishments.suspendedTitle')}>{t('establishments.suspendedBody')}</Alert>}
        {submittable && !enoughPhotos && canSubmit && (
          <Alert tone="warning">{t('establishments.minPhotos', { min: MEDIA_RULES.minEstablishmentPhotos, count: photos })}</Alert>
        )}
        <AccessHint>{editHint ?? submitHint}</AccessHint>
      </div>

      <form onSubmit={onSave} noValidate>
        <fieldset disabled={!canEdit} className="grid grid-cols-1 min-w-0 gap-6 xl:grid-cols-3">
          <div className="space-y-6 xl:col-span-2">
            <Card>
              <CardHeader title={t('establishments.sections.general')} />
              <CardBody className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <TextField label={t('establishments.fields.name')} required value={form.name} onChange={(e) => set('name', e.target.value)} error={showErrors ? errors.name : undefined} />
                </div>
                <SelectField
                  label={t('establishments.fields.category')}
                  required
                  value={form.category}
                  onChange={(e) => set('category', e.target.value as EstablishmentCategory)}
                  options={CATEGORIES.map((c) => ({ value: c, label: t(`common:domain.categories.${c}`) }))}
                />
                <TextField label={t('establishments.fields.city')} required value={form.city} onChange={(e) => set('city', e.target.value)} error={showErrors ? errors.city : undefined} />
                <div className="sm:col-span-2">
                  <TextArea
                    label={t('establishments.fields.description')}
                    required
                    rows={5}
                    value={form.description}
                    onChange={(e) => set('description', e.target.value)}
                    error={showErrors ? errors.description : undefined}
                  />
                </div>
                <div className="sm:col-span-2">
                  <TextArea
                    label={t('establishments.fields.practicalInfo')}
                    hint={t('establishments.fields.practicalInfoHint')}
                    rows={3}
                    value={form.practicalInfo}
                    onChange={(e) => set('practicalInfo', e.target.value)}
                  />
                </div>
              </CardBody>
            </Card>

            <Card>
              <CardHeader title={t('establishments.sections.media')} subtitle={t('establishments.sections.mediaHint')} />
              <CardBody>
                <MediaGallery value={form.media} onChange={(media) => set('media', media)} disabled={!canEdit} minPhotos={MEDIA_RULES.minEstablishmentPhotos} />
              </CardBody>
            </Card>
          </div>

          <div className="space-y-6">
            <Card>
              <CardHeader title={t('establishments.sections.stay')} />
              <CardBody className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-1">
                <TextField label={t('establishments.fields.checkIn')} type="time" value={form.checkInTime} onChange={(e) => set('checkInTime', e.target.value)} />
                <TextField label={t('establishments.fields.checkOut')} type="time" value={form.checkOutTime} onChange={(e) => set('checkOutTime', e.target.value)} />
                <TextField
                  label={t('establishments.fields.price')}
                  type="number"
                  inputMode="numeric"
                  min={0}
                  step={500}
                  required
                  value={form.pricePerNight || ''}
                  onChange={(e) => set('pricePerNight', Number(e.target.value))}
                  hint={t('establishments.fields.priceHint')}
                  error={showErrors ? errors.pricePerNight : undefined}
                />
                <TextField
                  label={t('establishments.fields.capacity')}
                  type="number"
                  inputMode="numeric"
                  min={1}
                  required
                  value={form.capacity || ''}
                  onChange={(e) => set('capacity', Number(e.target.value))}
                  error={showErrors ? errors.capacity : undefined}
                />
              </CardBody>
            </Card>
          </div>
        </fieldset>
      </form>

      <ConfirmDialog
        open={confirmSubmit}
        onClose={() => setConfirmSubmit(false)}
        onConfirm={() => void onSubmitForReview()}
        loading={save.isPending || submit.isPending}
        title={t('form.submitForReview')}
        confirmLabel={t('common:actions.submit')}
      >
        <p className="text-sm text-navy-600">{t('establishments.submitConfirm')}</p>
      </ConfirmDialog>
    </>
  )
}

const pick = (e: EstablishmentFull): EstablishmentInput => ({
  name: e.name,
  category: e.category,
  city: e.city,
  pricePerNight: e.pricePerNight,
  capacity: e.capacity,
  description: e.description,
  practicalInfo: e.practicalInfo,
  checkInTime: e.checkInTime,
  checkOutTime: e.checkOutTime,
  media: e.media,
})
