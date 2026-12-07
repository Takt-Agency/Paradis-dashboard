import { faCalendarPlus, faFloppyDisk, faPaperPlane, faTrashCan } from '@fortawesome/free-solid-svg-icons'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useParams } from 'react-router-dom'
import { Checkbox, SelectField, TextArea, TextField } from '@/components/forms/inputs'
import { Alert } from '@/components/ui/Alert'
import { StatusBadge } from '@/components/ui/Badge'
import { Button, IconButton } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { PageHeader } from '@/components/ui/PageHeader'
import { Skeleton } from '@/components/ui/Skeleton'
import { useToast } from '@/components/ui/Toast'
import type { PropertyType } from '@/domain/types'
import { formatAmount, formatDateTime } from '@/lib/format'
import { AccessHint } from '../components/AccessHint'
import { NotFoundCard } from '../components/NotFoundCard'
import { usePartnerAccess } from '../hooks/usePartnerAccess'
import { fromInput, toDateInput } from '../lib/dates'
import { errorMessage } from '../lib/errors'
import { PARTNER_PATHS } from '../nav'
import { fetchListing, saveListing, submitListing } from '../services/rentals'
import type { ListingFull, ListingInput } from '../types'

const TYPES: PropertyType[] = ['studio', 'apartment', 'house', 'villa', 'office']

// Fiche d'un bien en location : création / édition et créneaux de visite (CDC §12.2, §15.4)
export function ListingEditPage() {
  const { t } = useTranslation('partner')
  const { id } = useParams()
  const { user } = usePartnerAccess()
  const query = useQuery({ queryKey: ['partner', 'listing', user.id, id], queryFn: () => fetchListing(user.id, id!), enabled: Boolean(id) })

  if (id && query.isPending) return <Skeleton className="h-96 w-full" />
  if (id && !query.data) {
    return (
      <>
        <PageHeader title={t('listings.title')} breadcrumb={[{ label: t('listings.title'), to: PARTNER_PATHS.listings }]} />
        <NotFoundCard backTo={PARTNER_PATHS.listings} />
      </>
    )
  }
  return <ListingForm key={id ?? 'new'} listing={query.data ?? undefined} />
}

function ListingForm({ listing }: { listing?: ListingFull }) {
  const { t } = useTranslation('partner')
  const toast = useToast()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { user, canEdit, canSubmit, editHint, submitHint } = usePartnerAccess()
  const [form, setForm] = useState<ListingInput>(() =>
    listing
      ? {
          title: listing.title, type: listing.type, furnished: listing.furnished, surface: listing.surface, rooms: listing.rooms, rent: listing.rent,
          charges: listing.charges, deposit: listing.deposit, city: listing.city, district: listing.district, availableFrom: listing.availableFrom,
          description: listing.description, visitSlots: listing.visitSlots,
        }
      : { title: '', type: 'apartment', furnished: false, surface: 0, rooms: 1, rent: 0, charges: 0, deposit: 0, city: '', district: '', availableFrom: new Date().toISOString(), description: '', visitSlots: [] },
  )
  const [slot, setSlot] = useState('')
  const [showErrors, setShowErrors] = useState(false)
  const [confirmSubmit, setConfirmSubmit] = useState(false)
  const set = <K extends keyof ListingInput>(key: K, value: ListingInput[K]) => setForm((f) => ({ ...f, [key]: value }))
  const status = listing?.status ?? 'draft'

  const errors = {
    title: !form.title.trim() ? t('form.required') : undefined,
    city: !form.city.trim() ? t('form.required') : undefined,
    district: !form.district.trim() ? t('form.required') : undefined,
    surface: form.surface <= 0 ? t('form.positive') : undefined,
    rooms: form.rooms < 1 ? t('form.positive') : undefined,
    rent: form.rent <= 0 ? t('form.positive') : undefined,
    description: !form.description.trim() ? t('form.required') : undefined,
  }
  const valid = Object.values(errors).every((e) => !e)
  const err = (k: keyof typeof errors) => (showErrors ? errors[k] : undefined)

  const save = useMutation({ mutationFn: () => saveListing(user.id, listing?.id, form) })
  const submit = useMutation({ mutationFn: (id: string) => submitListing(user.id, id) })
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['partner'] })

  async function onSave(e?: FormEvent) {
    e?.preventDefault()
    setShowErrors(true)
    if (!valid) return
    try {
      const saved = await save.mutateAsync()
      await refresh()
      toast.success(t('listings.saved'))
      if (!listing) navigate(PARTNER_PATHS.listing(saved.id), { replace: true })
    } catch (error) {
      toast.error(errorMessage(t, error))
    }
  }

  async function onSubmitForReview() {
    try {
      const saved = await save.mutateAsync()
      await submit.mutateAsync(saved.id)
      await refresh()
      setConfirmSubmit(false)
      toast.success(t('listings.submitted'))
      if (!listing) navigate(PARTNER_PATHS.listing(saved.id), { replace: true })
    } catch (error) {
      setConfirmSubmit(false)
      toast.error(errorMessage(t, error))
    }
  }

  const addSlot = () => {
    const iso = fromInput(slot)
    if (!iso || form.visitSlots.includes(iso)) return
    set('visitSlots', [...form.visitSlots, iso].toSorted())
    setSlot('')
  }

  const num = (v: string) => (v === '' ? 0 : Number(v))

  return (
    <>
      <PageHeader
        title={listing?.title ?? t('listings.new')}
        breadcrumb={[{ label: t('listings.title'), to: PARTNER_PATHS.listings }, { label: listing?.title ?? t('listings.new') }]}
        subtitle={listing && <StatusBadge family="listing" status={listing.status} />}
        actions={
          <>
            <Button variant="outline" icon={faFloppyDisk} onClick={() => void onSave()} loading={save.isPending && !confirmSubmit} disabled={!canEdit}>
              {t('form.saveDraft')}
            </Button>
            {status === 'draft' && (
              <Button
                icon={faPaperPlane}
                onClick={() => {
                  setShowErrors(true)
                  if (valid) setConfirmSubmit(true)
                }}
                disabled={!canSubmit}
                title={submitHint}
              >
                {t('form.submitForReview')}
              </Button>
            )}
          </>
        }
      />

      <div className="mb-6 space-y-3">
        {status === 'pending' && <Alert tone="info" title={t('form.pendingTitle')}>{t('form.pendingBody')}</Alert>}
        <AccessHint>{editHint ?? submitHint}</AccessHint>
      </div>

      <form onSubmit={onSave} noValidate>
        <fieldset disabled={!canEdit} className="grid grid-cols-1 min-w-0 gap-6 xl:grid-cols-3">
          <div className="space-y-6 xl:col-span-2">
            <Card>
              <CardHeader title={t('listings.sections.general')} />
              <CardBody className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <TextField label={t('listings.fields.title')} required value={form.title} onChange={(e) => set('title', e.target.value)} error={err('title')} />
                </div>
                <SelectField
                  label={t('listings.fields.type')}
                  value={form.type}
                  onChange={(e) => set('type', e.target.value as PropertyType)}
                  options={TYPES.map((x) => ({ value: x, label: t(`common:domain.propertyTypes.${x}`) }))}
                />
                <div className="flex items-end pb-2.5">
                  <Checkbox label={t('listings.fields.furnished')} checked={form.furnished} onChange={(e) => set('furnished', e.target.checked)} />
                </div>
                <TextField label={t('listings.fields.surface')} type="number" inputMode="numeric" min={1} required value={form.surface || ''} onChange={(e) => set('surface', num(e.target.value))} error={err('surface')} />
                <TextField label={t('listings.fields.rooms')} type="number" inputMode="numeric" min={1} required value={form.rooms || ''} onChange={(e) => set('rooms', num(e.target.value))} error={err('rooms')} />
                <TextField label={t('listings.fields.city')} required value={form.city} onChange={(e) => set('city', e.target.value)} error={err('city')} />
                <TextField label={t('listings.fields.district')} required value={form.district} onChange={(e) => set('district', e.target.value)} error={err('district')} />
                <div className="sm:col-span-2">
                  <TextArea label={t('listings.fields.description')} required rows={5} value={form.description} onChange={(e) => set('description', e.target.value)} error={err('description')} />
                </div>
              </CardBody>
            </Card>

            <Card>
              <CardHeader title={t('listings.sections.visits')} subtitle={t('listings.sections.visitsHint')} />
              <CardBody className="space-y-4">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                  <div className="flex-1">
                    <TextField label={t('listings.fields.visitSlot')} type="datetime-local" value={slot} onChange={(e) => setSlot(e.target.value)} />
                  </div>
                  <Button variant="outline" icon={faCalendarPlus} onClick={addSlot} disabled={!canEdit || !slot}>
                    {t('common:actions.add')}
                  </Button>
                </div>
                {form.visitSlots.length === 0 ? (
                  <p className="text-sm text-navy-400">{t('listings.noSlots')}</p>
                ) : (
                  <ul className="flex flex-wrap gap-2">
                    {form.visitSlots.map((s) => (
                      <li key={s} className="flex items-center gap-1 rounded-xl bg-mist-blue py-1 pr-1 pl-3 text-sm font-medium text-navy-700">
                        {formatDateTime(s)}
                        <IconButton
                          icon={faTrashCan}
                          label={t('listings.removeSlot', { date: formatDateTime(s) })}
                          onClick={() => set('visitSlots', form.visitSlots.filter((x) => x !== s))}
                          disabled={!canEdit}
                          className="size-7 text-xs hover:text-red-600"
                        />
                      </li>
                    ))}
                  </ul>
                )}
              </CardBody>
            </Card>
          </div>

          <div className="space-y-6">
            <Card>
              <CardHeader title={t('listings.sections.terms')} />
              <CardBody className="grid gap-5">
                <TextField label={t('listings.fields.rent')} type="number" inputMode="numeric" min={0} step={1000} required value={form.rent || ''} onChange={(e) => set('rent', num(e.target.value))} error={err('rent')} />
                <TextField label={t('listings.fields.charges')} type="number" inputMode="numeric" min={0} step={1000} value={form.charges || ''} onChange={(e) => set('charges', num(e.target.value))} />
                <TextField label={t('listings.fields.deposit')} type="number" inputMode="numeric" min={0} step={1000} value={form.deposit || ''} onChange={(e) => set('deposit', num(e.target.value))} />
                <TextField
                  label={t('listings.fields.availableFrom')}
                  type="date"
                  value={toDateInput(form.availableFrom)}
                  onChange={(e) => set('availableFrom', e.target.value ? new Date(`${e.target.value}T00:00`).toISOString() : form.availableFrom)}
                />
                <div className="rounded-2xl bg-surface p-4 text-sm">
                  <p className="flex justify-between gap-3">
                    <span className="text-navy-500">{t('listings.monthlyTotal')}</span>
                    <span className="font-semibold text-navy-700">{formatAmount(form.rent + form.charges)}</span>
                  </p>
                </div>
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
        <p className="text-sm text-navy-600">{t('listings.submitConfirm')}</p>
      </ConfirmDialog>
    </>
  )
}
