import { faArrowRight, faCircleInfo } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { addDays, format, parseISO } from 'date-fns'
import { useCallback, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useParams } from 'react-router-dom'
import { useCurrentUser } from '@/auth/AuthProvider'
import { SelectField, TextField } from '@/components/forms/inputs'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { PageHeader } from '@/components/ui/PageHeader'
import { QueryState } from '@/components/ui/QueryState'
import { Skeleton } from '@/components/ui/Skeleton'
import { useToast } from '@/components/ui/Toast'
import type { Booking } from '@/domain/types'
import { formatAmount, formatDateRange, formatDateTime, hoursUntil } from '@/lib/format'
import { AmountRows } from '../components/AmountRows'
import { bookingPolicy, bookingWindow } from '../components/bookingPolicy'
import { PaymentModal } from '../components/PaymentModal'
import { nightsBetween, toDateInput, withTimeOf } from '../lib/booking'
import { CLIENT_PATHS } from '../nav'
import { changeBooking, fetchBooking, fetchRoomTypeOptions, quoteBookingChange, roomTypesFor, type ChangeInput, type RoomTypeOption } from '../services/bookings'
import type { PaymentDetails } from '../services/rentals'
import { clientKeys, notificationsKey } from '../services/keys'
import { errorCode } from '../services/notify'

// Modification d'une réservation (CDC §10.2) : dates, voyageurs et type de logement, jusqu'au délai propre à la réservation (policy.clientChangeUntilHours)
export function BookingChangePage() {
  const { id = '' } = useParams()
  const user = useCurrentUser()
  const query = useQuery({ queryKey: clientKeys.booking(user.id, id), queryFn: () => fetchBooking(user.id, id), retry: false })
  return (
    <QueryState query={query} skeleton={<Skeleton className="h-96 w-full rounded-2xl" />}>
      {(b) => <ChangeForm booking={b} />}
    </QueryState>
  )
}

function ChangeForm({ booking: b }: { booking: Booking }) {
  const { t } = useTranslation('client')
  const user = useCurrentUser()
  const navigate = useNavigate()
  const toast = useToast()
  const queryClient = useQueryClient()
  const win = bookingWindow(b)
  const changeHours = bookingPolicy(b).clientChangeUntilHours
  const [form, setForm] = useState({ checkIn: toDateInput(b.checkIn), checkOut: toDateInput(b.checkOut), guests: b.guests, roomType: b.roomType, roomTypeId: b.roomTypeId })
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [payOpen, setPayOpen] = useState(false)
  const closeConfirm = useCallback(() => setConfirmOpen(false), [])
  const closePay = useCallback(() => setPayOpen(false), [])

  const header = (
    <PageHeader
      title={t('change.title')}
      subtitle={`${b.establishmentName} · ${b.reference}`}
      breadcrumb={[
        { label: t('nav.bookings'), to: CLIENT_PATHS.bookings },
        { label: b.reference, to: CLIENT_PATHS.booking(b.id) },
        { label: t('change.crumb') },
      ]}
    />
  )

  // Contrôles immédiats ; le reste (capacité, disponibilité) est vérifié par le chiffrage
  const input: ChangeInput = {
    checkIn: form.checkIn ? withTimeOf(form.checkIn, b.checkIn) : '',
    checkOut: form.checkOut ? withTimeOf(form.checkOut, b.checkOut) : '',
    guests: form.guests,
    roomType: form.roomType,
    roomTypeId: form.roomTypeId,
  }
  const errors: { checkIn?: string; checkOut?: string } = {}
  if (!form.checkIn) errors.checkIn = t('change.errors.required')
  else if (hoursUntil(input.checkIn) <= changeHours) errors.checkIn = t('change.errors.arrivalTooSoon', { hours: changeHours })
  if (!form.checkOut) errors.checkOut = t('change.errors.required')
  else if (form.checkIn && input.checkOut <= input.checkIn) errors.checkOut = t('change.errors.invalidDates')
  const valid = !errors.checkIn && !errors.checkOut
  const sameRoom = b.roomTypeId ? form.roomTypeId === b.roomTypeId : form.roomType === b.roomType
  const unchanged = form.checkIn === toDateInput(b.checkIn) && form.checkOut === toDateInput(b.checkOut) && form.guests === b.guests && sameRoom

  // Types de logement de l'établissement, avec disponibilité et prix sur les dates choisies
  const roomTypesQuery = useQuery({
    queryKey: [...clientKeys.booking(user.id, b.id), 'room-types', form.checkIn, form.checkOut, form.guests],
    queryFn: () => fetchRoomTypeOptions(b, { checkIn: input.checkIn, checkOut: input.checkOut, guests: form.guests }),
    enabled: win.canChange && valid,
    placeholderData: keepPreviousData,
    retry: false,
  })
  const roomTypes: RoomTypeOption[] = roomTypesQuery.data ?? roomTypesFor(b)
  const roomValue = (r: RoomTypeOption) => r.id ?? r.name
  const selectedRoom = roomTypes.find((r) => (form.roomTypeId ? r.id === form.roomTypeId : r.name === form.roomType))
  const roomUnavailable = selectedRoom && !sameRoom && (selectedRoom.available === false || selectedRoom.fitsGuests === false)

  const quote = useQuery({
    queryKey: [...clientKeys.booking(user.id, b.id), 'change-quote', input],
    queryFn: () => quoteBookingChange(user.id, b.id, input),
    enabled: win.canChange && valid && !roomUnavailable,
    placeholderData: keepPreviousData,
    retry: false,
  })
  const quoteError = quote.isError ? errorCode(quote.error) : undefined
  const q = valid && !quote.isError ? quote.data : undefined

  const change = useMutation({
    mutationFn: (details?: PaymentDetails) => changeBooking(user.id, b.id, { ...input, method: details?.method, phone: details?.phone }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: clientKeys.all(user.id) })
      void queryClient.invalidateQueries({ queryKey: notificationsKey(user.id) })
      toast.success(t('change.done'))
      navigate(CLIENT_PATHS.booking(b.id))
    },
    onError: (e) => toast.error(t(`change.errors.${errorCode(e)}`, { defaultValue: t('errors.generic'), hours: changeHours })),
  })

  if (!win.canChange) {
    return (
      <>
        {header}
        <Alert
          tone="warning"
          title={t('change.lockedTitle')}
          action={
            <Button to={CLIENT_PATHS.booking(b.id)} variant="outline" size="sm">
              {t('change.backToBooking')}
            </Button>
          }
        >
          {win.active ? t('change.lockedSince', { date: formatDateTime(win.deadlines.changeUntil), hours: changeHours }) : t('change.lockedBody', { hours: changeHours })}
        </Alert>
      </>
    )
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!q || unchanged) return
    if (q.toPay > 0) setPayOpen(true)
    else setConfirmOpen(true)
  }

  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => setForm((f) => ({ ...f, [key]: value }))
  const minDate = toDateInput(addDays(new Date(), Math.ceil(changeHours / 24) + 1).toISOString())

  return (
    <>
      {header}
      <form onSubmit={submit} noValidate className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title={t('change.formTitle')} subtitle={t('change.formSubtitle', { date: formatDateTime(win.deadlines.changeUntil) })} />
          <CardBody className="space-y-5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <TextField label={t('change.checkIn')} type="date" min={minDate} value={form.checkIn} onChange={(e) => set('checkIn', e.target.value)} error={errors.checkIn} required />
              <TextField
                label={t('change.checkOut')}
                type="date"
                min={form.checkIn || minDate}
                value={form.checkOut}
                onChange={(e) => set('checkOut', e.target.value)}
                error={errors.checkOut}
                required
              />
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <SelectField
                label={t('change.guests')}
                value={String(form.guests)}
                onChange={(e) => set('guests', Number(e.target.value))}
                options={Array.from({ length: 12 }, (_, i) => ({ value: String(i + 1), label: t('common:domain.guests', { count: i + 1 }) }))}
                error={quoteError === 'tooManyGuests' ? t('change.errors.tooManyGuests') : undefined}
              />
              <SelectField
                label={t('change.roomType')}
                value={selectedRoom ? roomValue(selectedRoom) : form.roomTypeId ?? form.roomType}
                onChange={(e) => {
                  const r = roomTypes.find((x) => roomValue(x) === e.target.value)
                  if (r) setForm((f) => ({ ...f, roomType: r.name, roomTypeId: r.id }))
                }}
                options={roomTypes.map((r) => ({
                  value: roomValue(r),
                  label:
                    r.available === false && roomValue(r) !== (b.roomTypeId ?? b.roomType)
                      ? t('change.roomUnavailable', { name: r.name })
                      : r.fitsGuests === false
                        ? t('change.roomTooSmall', { name: r.name })
                        : t('change.roomOption', { name: r.name, price: formatAmount(r.pricePerNight) }),
                }))}
                hint={roomTypesQuery.isFetching ? t('change.roomTypesLoading') : t('change.roomTypesHint')}
                error={roomUnavailable ? t('change.errors.roomUnavailable') : undefined}
              />
            </div>
            <p className="flex gap-2 text-sm text-navy-400">
              <FontAwesomeIcon icon={faCircleInfo} className="mt-0.5" />
              {t('change.timesKept', { checkIn: format(parseISO(b.checkIn), 'HH:mm'), checkOut: format(parseISO(b.checkOut), 'HH:mm') })}
            </p>
            {quoteError && quoteError !== 'tooManyGuests' && <Alert tone="danger" title={t(`change.errors.${quoteError}`, { defaultValue: t('errors.generic'), hours: changeHours })} />}
          </CardBody>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader title={t('change.simulation')} />
            <CardBody className="space-y-4 pt-4">
              <div className="rounded-xl bg-surface p-3 text-sm">
                <p className="text-xs font-semibold tracking-wide text-navy-400 uppercase">{t('change.current')}</p>
                <p className="mt-1 text-navy-600">
                  {formatDateRange(b.checkIn, b.checkOut)} · {t('common.nights', { count: nightsBetween(b.checkIn, b.checkOut) })}
                </p>
                <p className="font-semibold text-navy-700">{formatAmount(b.total)}</p>
              </div>
              <FontAwesomeIcon icon={faArrowRight} className="mx-auto block rotate-90 text-navy-300" />
              {!valid ? (
                <p className="text-sm text-navy-400">{t('change.fillForm')}</p>
              ) : !q ? (
                quote.isError ? <p className="text-sm text-navy-400">{t('change.noQuote')}</p> : <Skeleton className="h-36 w-full" />
              ) : (
                <div aria-live="polite" className={quote.isFetching ? 'opacity-60 transition-opacity' : undefined}>
                  <AmountRows
                    rows={[
                      { label: t('bookingDetail.stayLine', { count: q.nights, price: formatAmount(q.pricePerNight) }), amount: q.stayAmount },
                      { label: t('common:domain.serviceFee'), amount: q.serviceFee },
                      { label: t('change.newTotal'), amount: q.total, strong: true },
                    ]}
                  />
                  {unchanged ? (
                    <p className="mt-4 rounded-xl bg-navy-50 px-3 py-2 text-sm text-navy-500">{t('change.unchanged')}</p>
                  ) : q.toPay > 0 ? (
                    <div className="mt-4 rounded-xl bg-brand-50 p-3">
                      <p className="text-sm font-semibold text-brand-700">{t('change.toPay')}</p>
                      <p className="font-display text-xl font-bold text-brand-700">{formatAmount(q.toPay)}</p>
                    </div>
                  ) : q.toRefund > 0 ? (
                    <div className="mt-4 rounded-xl bg-emerald-50 p-3">
                      <p className="text-sm font-semibold text-emerald-800">{t('change.toRefund')}</p>
                      <p className="font-display text-xl font-bold text-emerald-700">{formatAmount(q.toRefund)}</p>
                      <p className="mt-1 text-xs text-emerald-800/80">{t('change.feesKept')}</p>
                    </div>
                  ) : (
                    <p className="mt-4 rounded-xl bg-navy-50 px-3 py-2 text-sm text-navy-500">{t('change.samePrice')}</p>
                  )}
                </div>
              )}
              <Button type="submit" size="lg" className="w-full" disabled={!q || unchanged || quote.isFetching} loading={change.isPending}>
                {q && q.toPay > 0 && !unchanged ? t('change.payAndConfirm', { amount: formatAmount(q.toPay) }) : t('change.confirm')}
              </Button>
              <Button to={CLIENT_PATHS.booking(b.id)} variant="ghost" className="w-full">
                {t('common:actions.cancel')}
              </Button>
            </CardBody>
          </Card>
        </div>
      </form>

      <ConfirmDialog
        open={confirmOpen}
        onClose={closeConfirm}
        onConfirm={() => change.mutate(undefined)}
        title={t('change.confirmTitle')}
        confirmLabel={t('change.confirm')}
        loading={change.isPending}
      >
        {q && (
          <div className="space-y-3 text-sm text-navy-600">
            <p>{t('change.confirmBody', { dates: formatDateRange(input.checkIn, input.checkOut), guests: t('common:domain.guests', { count: input.guests }), roomType: q.roomType ?? input.roomType })}</p>
            {q.toRefund > 0 && <p className="font-semibold text-emerald-700">{t('change.confirmRefund', { amount: formatAmount(q.toRefund) })}</p>}
          </div>
        )}
      </ConfirmDialog>

      {q && (
        <PaymentModal
          open={payOpen}
          onClose={closePay}
          title={t('change.payTitle')}
          description={`${b.reference} · ${formatDateRange(input.checkIn, input.checkOut)}`}
          rows={[
            { label: t('change.stayDifference'), amount: q.stayAmount - b.stayAmount },
            { label: t('change.feeDifference'), amount: q.serviceFee - b.serviceFee },
          ]}
          total={q.toPay}
          defaultPhone={user.phone}
          onPay={(details) => change.mutateAsync(details)}
        />
      )}
    </>
  )
}
