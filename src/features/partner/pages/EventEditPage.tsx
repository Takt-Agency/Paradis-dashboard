import { faFloppyDisk, faPaperPlane, faPlus, faTrashCan } from '@fortawesome/free-solid-svg-icons'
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
import type { EventCategory, TicketType } from '@/domain/types'
import { AccessHint } from '../components/AccessHint'
import { MediaGallery } from '../components/MediaGallery'
import { NotFoundCard } from '../components/NotFoundCard'
import { usePartnerAccess } from '../hooks/usePartnerAccess'
import { fromInput, toDateTimeInput } from '../lib/dates'
import { errorMessage } from '../lib/errors'
import { PARTNER_PATHS } from '../nav'
import { fetchEvent, saveEvent, submitEvent } from '../services/events'
import type { EventFull, EventInput } from '../types'

const CATEGORIES: EventCategory[] = ['festival', 'concert', 'culture', 'sport', 'conference', 'excursion']

const newTicketType = (): TicketType => ({ id: `tt-${crypto.randomUUID().slice(0, 8)}`, name: '', price: 0, capacity: 100, sold: 0 })

// Création / édition d'un événement et de ses catégories de billets (CDC §11, §15.3)
export function EventEditPage() {
  const { t } = useTranslation('partner')
  const { id } = useParams()
  const { user } = usePartnerAccess()
  const query = useQuery({ queryKey: ['partner', 'event', user.id, id], queryFn: () => fetchEvent(user.id, id!), enabled: Boolean(id) })

  if (id && query.isPending) return <Skeleton className="h-96 w-full" />
  if (id && !query.data) {
    return (
      <>
        <PageHeader title={t('events.title')} breadcrumb={[{ label: t('events.title'), to: PARTNER_PATHS.events }]} />
        <NotFoundCard backTo={PARTNER_PATHS.events} />
      </>
    )
  }
  return <EventForm key={id ?? 'new'} event={query.data ?? undefined} />
}

function EventForm({ event }: { event?: EventFull }) {
  const { t } = useTranslation('partner')
  const toast = useToast()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { user, canEdit: accountCanEdit, canSubmit, editHint, submitHint } = usePartnerAccess()
  const [form, setForm] = useState<EventInput>(() =>
    event
      ? {
          title: event.title, category: event.category, startAt: event.startAt, endAt: event.endAt, city: event.city, venue: event.venue,
          ticketTypes: event.ticketTypes, description: event.description, salesEndAt: event.salesEndAt, isFree: event.isFree, media: event.media,
        }
      : { title: '', category: 'festival', startAt: '', endAt: '', city: '', venue: '', ticketTypes: [newTicketType()], description: '', salesEndAt: '', isFree: false, media: [] },
  )
  const [showErrors, setShowErrors] = useState(false)
  const [confirmSubmit, setConfirmSubmit] = useState(false)
  const set = <K extends keyof EventInput>(key: K, value: EventInput[K]) => setForm((f) => ({ ...f, [key]: value }))
  const setTicket = (id: string, patch: Partial<TicketType>) => set('ticketTypes', form.ticketTypes.map((tt) => (tt.id === id ? { ...tt, ...patch } : tt)))

  const status = event?.status ?? 'draft'
  const closed = status === 'cancelled' || status === 'ended'
  const canEdit = accountCanEdit && !closed
  const photos = form.media.filter((m) => m.kind === 'photo').length

  const errors = {
    title: !form.title.trim() ? t('form.required') : undefined,
    city: !form.city.trim() ? t('form.required') : undefined,
    venue: !form.venue.trim() ? t('form.required') : undefined,
    description: !form.description.trim() ? t('form.required') : undefined,
    startAt: !form.startAt ? t('form.required') : undefined,
    endAt: !form.endAt ? t('form.required') : form.startAt && form.endAt <= form.startAt ? t('events.errors.endBeforeStart') : undefined,
    salesEndAt: !form.salesEndAt ? t('form.required') : form.endAt && form.salesEndAt > form.endAt ? t('events.errors.salesAfterEnd') : undefined,
    tickets: form.ticketTypes.length === 0 ? t('events.errors.noTickets') : undefined,
    media: photos === 0 ? t('events.errors.noVisual') : undefined,
  }
  const ticketError = (tt: TicketType) => ({
    name: !tt.name.trim() ? t('form.required') : undefined,
    price: !form.isFree && tt.price <= 0 ? t('form.positive') : undefined,
    capacity: tt.capacity < Math.max(1, tt.sold) ? t('events.errors.capacityBelowSold', { sold: tt.sold }) : undefined,
  })
  const valid = Object.values(errors).every((e) => !e) && form.ticketTypes.every((tt) => Object.values(ticketError(tt)).every((e) => !e))

  const save = useMutation({ mutationFn: () => saveEvent(user.id, event?.id, form) })
  const submit = useMutation({ mutationFn: (id: string) => submitEvent(user.id, id) })
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['partner'] })

  async function onSave(e?: FormEvent) {
    e?.preventDefault()
    setShowErrors(true)
    // Un brouillon peut être enregistré incomplet : seuls le titre et les dates sont exigés
    if (errors.title || errors.startAt || errors.endAt) return
    try {
      const saved = await save.mutateAsync()
      await refresh()
      toast.success(t('events.saved'))
      navigate(PARTNER_PATHS.event(saved.id), { replace: !event })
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
      toast.success(t('events.submitted'))
      navigate(PARTNER_PATHS.event(saved.id), { replace: true })
    } catch (err) {
      setConfirmSubmit(false)
      toast.error(errorMessage(t, err))
    }
  }

  const title = event?.title ?? t('events.new')
  const err = (key: keyof typeof errors) => (showErrors ? errors[key] : undefined)

  return (
    <>
      <PageHeader
        title={event ? t('events.editTitle', { title }) : title}
        breadcrumb={[
          { label: t('events.title'), to: PARTNER_PATHS.events },
          ...(event ? [{ label: event.title, to: PARTNER_PATHS.event(event.id) }] : []),
          { label: event ? t('common:actions.edit') : t('events.new') },
        ]}
        subtitle={event && <StatusBadge family="event" status={event.status} />}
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
        {event?.reviewNote && (
          <Alert tone="danger" title={t('form.reviewNoteTitle')}>
            {event.reviewNote}
          </Alert>
        )}
        {status === 'pending' && <Alert tone="info" title={t('form.pendingTitle')}>{t('form.pendingBody')}</Alert>}
        {closed && <Alert tone="info">{t('events.closedNotice')}</Alert>}
        {showErrors && !valid && <Alert tone="warning">{t('form.fixErrors')}</Alert>}
        <AccessHint>{editHint ?? submitHint}</AccessHint>
      </div>

      <form onSubmit={onSave} noValidate>
        <fieldset disabled={!canEdit} className="grid grid-cols-1 min-w-0 gap-6 xl:grid-cols-3">
          <div className="space-y-6 xl:col-span-2">
            <Card>
              <CardHeader title={t('events.sections.general')} />
              <CardBody className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <TextField label={t('events.fields.title')} required value={form.title} onChange={(e) => set('title', e.target.value)} error={err('title')} />
                </div>
                <SelectField
                  label={t('events.fields.category')}
                  value={form.category}
                  onChange={(e) => set('category', e.target.value as EventCategory)}
                  options={CATEGORIES.map((c) => ({ value: c, label: t(`common:domain.eventCategories.${c}`) }))}
                />
                <TextField label={t('events.fields.city')} required value={form.city} onChange={(e) => set('city', e.target.value)} error={err('city')} />
                <div className="sm:col-span-2">
                  <TextField label={t('events.fields.venue')} required value={form.venue} onChange={(e) => set('venue', e.target.value)} error={err('venue')} />
                </div>
                <div className="sm:col-span-2">
                  <TextArea label={t('events.fields.description')} required rows={5} value={form.description} onChange={(e) => set('description', e.target.value)} error={err('description')} />
                </div>
              </CardBody>
            </Card>

            <Card>
              <CardHeader title={t('events.sections.visuals')} subtitle={t('events.sections.visualsHint')} />
              <CardBody>
                <MediaGallery value={form.media} onChange={(media) => set('media', media)} disabled={!canEdit} allowVideo={false} />
                {err('media') && <p className="mt-2 text-sm text-red-600">{err('media')}</p>}
              </CardBody>
            </Card>

            <Card>
              <CardHeader
                title={t('events.sections.tickets')}
                action={
                  <Button size="sm" variant="outline" icon={faPlus} onClick={() => set('ticketTypes', [...form.ticketTypes, newTicketType()])} disabled={!canEdit}>
                    {t('events.addTicketType')}
                  </Button>
                }
              />
              <CardBody className="space-y-4">
                <Checkbox
                  label={t('events.fields.free')}
                  description={t('events.fields.freeHint')}
                  checked={form.isFree}
                  onChange={(e) => set('isFree', e.target.checked)}
                />
                {err('tickets') && <p className="text-sm text-red-600">{err('tickets')}</p>}
                <ul className="space-y-3">
                  {form.ticketTypes.map((tt, i) => {
                    const te: Partial<ReturnType<typeof ticketError>> = showErrors ? ticketError(tt) : {}
                    return (
                      <li key={tt.id} className="rounded-2xl bg-surface p-4">
                        <div className="mb-3 flex items-center justify-between">
                          <p className="text-sm font-semibold text-navy-700">{t('events.ticketType', { index: i + 1 })}</p>
                          <IconButton
                            icon={faTrashCan}
                            label={t('events.removeTicketType', { name: tt.name || i + 1 })}
                            disabled={!canEdit || tt.sold > 0 || form.ticketTypes.length === 1}
                            title={tt.sold > 0 ? t('events.cannotRemoveSold') : undefined}
                            onClick={() => set('ticketTypes', form.ticketTypes.filter((x) => x.id !== tt.id))}
                            className="size-8 hover:text-red-600"
                          />
                        </div>
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                          <TextField label={t('events.fields.ticketName')} required value={tt.name} onChange={(e) => setTicket(tt.id, { name: e.target.value })} error={te.name} />
                          <TextField
                            label={t('events.fields.ticketPrice')}
                            type="number"
                            inputMode="numeric"
                            min={0}
                            step={500}
                            value={form.isFree ? 0 : tt.price || ''}
                            disabled={form.isFree}
                            onChange={(e) => setTicket(tt.id, { price: Number(e.target.value) })}
                            error={te.price}
                          />
                          <TextField
                            label={t('events.fields.ticketCapacity')}
                            type="number"
                            inputMode="numeric"
                            min={Math.max(1, tt.sold)}
                            value={tt.capacity || ''}
                            onChange={(e) => setTicket(tt.id, { capacity: Number(e.target.value) })}
                            hint={tt.sold > 0 ? t('events.alreadySold', { count: tt.sold }) : undefined}
                            error={te.capacity}
                          />
                        </div>
                      </li>
                    )
                  })}
                </ul>
              </CardBody>
            </Card>
          </div>

          <div className="space-y-6">
            <Card>
              <CardHeader title={t('events.sections.dates')} />
              <CardBody className="grid gap-5">
                <TextField
                  label={t('events.fields.startAt')}
                  type="datetime-local"
                  required
                  value={toDateTimeInput(form.startAt)}
                  onChange={(e) => set('startAt', fromInput(e.target.value))}
                  error={err('startAt')}
                />
                <TextField
                  label={t('events.fields.endAt')}
                  type="datetime-local"
                  required
                  value={toDateTimeInput(form.endAt)}
                  onChange={(e) => set('endAt', fromInput(e.target.value))}
                  error={err('endAt')}
                />
                <TextField
                  label={t('events.fields.salesEndAt')}
                  type="datetime-local"
                  required
                  value={toDateTimeInput(form.salesEndAt)}
                  onChange={(e) => set('salesEndAt', fromInput(e.target.value))}
                  hint={t('events.fields.salesEndAtHint')}
                  error={err('salesEndAt')}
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
        <p className="text-sm text-navy-600">{t('events.submitConfirm')}</p>
      </ConfirmDialog>
    </>
  )
}
