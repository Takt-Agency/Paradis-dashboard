import { useQuery } from '@tanstack/react-query'
import { format, parseISO } from 'date-fns'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { SelectField, TextArea, TextField } from '@/components/forms/inputs'
import { Field } from '@/components/forms/Field'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { EmptyState } from '@/components/ui/EmptyState'
import { Skeleton } from '@/components/ui/Skeleton'
import type { Booking } from '@/domain/types'
import { cn } from '@/lib/cn'
import { formatAmount } from '@/lib/format'
import { ADMIN_QK, useAdminMutation } from '../../hooks'
import {
  CANCEL_MOTIVES,
  cancelBooking,
  defaultRefund,
  fetchRehousingOptions,
  modifyBooking,
  nightsOf,
  rehouseBooking,
  repriceBooking,
  type CancelMotive,
} from '../../services/bookings'
import { AdminModal, NumberInput } from '../Dialogs'
import { Thumb } from '../Thumb'

type Props = { booking: Booking; onClose: () => void }

const toDay = (iso: string) => format(parseISO(iso), 'yyyy-MM-dd')
/** Remplace le jour d'une date ISO en conservant l'heure (arrivée 14 h, départ 11 h) */
function withDay(iso: string, day: string) {
  const d = parseISO(iso)
  const [y, m, dd] = day.split('-').map(Number)
  d.setFullYear(y, m - 1, dd)
  return d.toISOString()
}

function Footer({ onClose, onConfirm, label, loading, disabled, danger }: { onClose: () => void; onConfirm: () => void; label: string; loading: boolean; disabled: boolean; danger?: boolean }) {
  const { t } = useTranslation()
  return (
    <>
      <Button variant="outline" onClick={onClose} disabled={loading}>
        {t('actions.cancel')}
      </Button>
      <Button variant={danger ? 'danger' : 'primary'} onClick={onConfirm} loading={loading} disabled={disabled}>
        {label}
      </Button>
    </>
  )
}

const AuditNotice = () => {
  const { t } = useTranslation('admin')
  return <p className="text-xs text-navy-400">{t('common.auditNotice')}</p>
}

/** Modification exceptionnelle : dates / voyageurs + motif, nouveau montant affiché */
export function ModifyBookingDialog({ booking, onClose }: Props) {
  const { t } = useTranslation('admin')
  const [checkIn, setCheckIn] = useState(toDay(booking.checkIn))
  const [checkOut, setCheckOut] = useState(toDay(booking.checkOut))
  const [guests, setGuests] = useState(String(booking.guests))
  const [reason, setReason] = useState('')
  const mutation = useAdminMutation(modifyBooking, { success: t('bookings.modify.done'), onSuccess: onClose })

  const nextIn = withDay(booking.checkIn, checkIn)
  const nextOut = withDay(booking.checkOut, checkOut)
  const datesValid = Boolean(checkIn && checkOut) && checkOut > checkIn
  const guestCount = Number(guests)
  const price = datesValid ? repriceBooking(booking, nextIn, nextOut) : null
  const valid = datesValid && guestCount >= 1 && reason.trim().length > 0

  return (
    <AdminModal
      open
      onClose={onClose}
      title={t('bookings.modify.title')}
      description={t('bookings.modify.description')}
      footer={
        <Footer
          onClose={onClose}
          label={t('bookings.modify.confirm')}
          loading={mutation.isPending}
          disabled={!valid}
          onConfirm={() => mutation.mutate({ id: booking.id, checkIn: nextIn, checkOut: nextOut, guests: guestCount, reason: reason.trim() })}
        />
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <TextField label={t('bookings.detail.checkIn')} type="date" value={checkIn} onChange={(e) => setCheckIn(e.target.value)} required />
          <TextField
            label={t('bookings.detail.checkOut')}
            type="date"
            value={checkOut}
            min={checkIn}
            onChange={(e) => setCheckOut(e.target.value)}
            required
            error={checkIn && checkOut && !datesValid ? t('bookings.modify.datesInvalid') : undefined}
          />
          <TextField label={t('bookings.detail.guests')} type="number" min={1} value={guests} onChange={(e) => setGuests(e.target.value)} required />
        </div>
        {price && (
          <Alert tone="info" title={t('bookings.modify.newTotal', { amount: formatAmount(price.total) })}>
            {t('bookings.modify.previousTotal', { amount: formatAmount(booking.total), nights: nightsOf({ checkIn: nextIn, checkOut: nextOut }) })}
          </Alert>
        )}
        <TextArea label={t('common.reason')} required rows={3} value={reason} placeholder={t('common.reasonPlaceholder')} onChange={(e) => setReason(e.target.value)} />
        <AuditNotice />
      </div>
    </AdminModal>
  )
}

/** Annulation exceptionnelle (force majeure, fraude, partenaire bloqué) : remboursement éditable, aucune pénalité partenaire */
export function CancelBookingDialog({ booking, onClose }: Props) {
  const { t } = useTranslation('admin')
  const [motive, setMotive] = useState<CancelMotive | ''>('')
  const [details, setDetails] = useState('')
  const [refund, setRefund] = useState('0')
  const mutation = useAdminMutation(cancelBooking, { success: t('bookings.cancel.done'), onSuccess: onClose })

  const paid = booking.paymentStatus !== 'pending' && booking.paymentStatus !== 'failed'
  const amount = Math.max(0, Math.min(Number(refund) || 0, booking.total))
  const valid = Boolean(motive) && (motive !== 'other' || details.trim().length > 0) && Number(refund) <= booking.total

  const chooseMotive = (value: string) => {
    const m = value as CancelMotive | ''
    setMotive(m)
    if (m) setRefund(String(defaultRefund(booking, m)))
  }

  const reason = [motive ? t(`bookings.cancel.motives.${motive}`) : '', details.trim()].filter(Boolean).join(' — ')

  return (
    <AdminModal
      open
      onClose={onClose}
      title={t('bookings.cancel.title')}
      description={t('bookings.cancel.description', { reference: booking.reference })}
      footer={
        <Footer
          danger
          onClose={onClose}
          label={t('bookings.cancel.confirm')}
          loading={mutation.isPending}
          disabled={!valid}
          onConfirm={() => motive && mutation.mutate({ id: booking.id, motive, reason, refundAmount: amount })}
        />
      }
    >
      <div className="space-y-4">
        <SelectField
          label={t('common.reason')}
          required
          value={motive}
          onChange={(e) => chooseMotive(e.target.value)}
          placeholder={t('common.choose')}
          options={CANCEL_MOTIVES.map((m) => ({ value: m, label: t(`bookings.cancel.motives.${m}`) }))}
        />
        <TextArea
          label={t('common.reasonDetails')}
          required={motive === 'other'}
          rows={3}
          value={details}
          placeholder={t('common.reasonPlaceholder')}
          onChange={(e) => setDetails(e.target.value)}
        />
        {paid ? (
          <Field label={t('bookings.cancel.refundAmount')} hint={t('bookings.cancel.refundHint', { total: formatAmount(booking.total), stay: formatAmount(booking.stayAmount) })}>
            {(a11y) => <NumberInput {...a11y} min={0} max={booking.total} step={500} value={refund} onChange={(e) => setRefund(e.target.value)} />}
          </Field>
        ) : (
          <Alert tone="info">{t('bookings.cancel.notPaid')}</Alert>
        )}
        <Alert tone="warning" title={t('bookings.cancel.effectTitle')}>
          <ul className="list-disc space-y-1 pl-4">
            <li>{t('bookings.cancel.effectStatus')}</li>
            {paid && <li>{t('bookings.cancel.effectRefund', { amount: formatAmount(amount) })}</li>}
            <li>{t('bookings.cancel.effectNoPenalty')}</li>
            <li>{t('bookings.cancel.effectNotify')}</li>
          </ul>
        </Alert>
        <AuditNotice />
      </div>
    </AdminModal>
  )
}

/** Relogement : établissements équivalents disponibles (même ville, capacité suffisante) */
export function RehouseDialog({ booking, onClose }: Props) {
  const { t } = useTranslation('admin')
  const [target, setTarget] = useState('')
  const [reason, setReason] = useState('')
  const options = useQuery({ queryKey: [ADMIN_QK, 'bookings', booking.id, 'rehousing'], queryFn: () => fetchRehousingOptions(booking.id) })
  const mutation = useAdminMutation(rehouseBooking, { success: t('bookings.rehouse.done'), onSuccess: onClose })
  const perNight = booking.stayAmount / nightsOf(booking)

  return (
    <AdminModal
      open
      size="lg"
      onClose={onClose}
      title={t('bookings.rehouse.title')}
      description={t('bookings.rehouse.description', { city: booking.establishmentCity, guests: booking.guests })}
      footer={
        <Footer
          onClose={onClose}
          label={t('bookings.rehouse.confirm')}
          loading={mutation.isPending}
          disabled={!target || !reason.trim()}
          onConfirm={() => mutation.mutate({ id: booking.id, establishmentId: target, reason: reason.trim() })}
        />
      }
    >
      <div className="space-y-4">
        {options.isPending ? (
          <Skeleton className="h-32 w-full" />
        ) : !options.data?.length ? (
          <EmptyState title={t('bookings.rehouse.none')} className="py-6" />
        ) : (
          <fieldset className="space-y-2">
            <legend className="sr-only">{t('bookings.rehouse.title')}</legend>
            {options.data.map((e) => {
              const diff = e.pricePerNight - perNight
              return (
                <label
                  key={e.id}
                  className={cn(
                    'flex cursor-pointer items-center gap-3 rounded-2xl p-3 ring-1 ring-navy-100 transition-colors hover:bg-mist-blue/60',
                    target === e.id && 'bg-mist-blue ring-2 ring-turquoise-500',
                  )}
                >
                  <input type="radio" name="rehouse" value={e.id} checked={target === e.id} onChange={() => setTarget(e.id)} className="accent-navy-700" />
                  <Thumb src={e.coverUrl} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold text-navy-700">{e.name}</span>
                    <span className="block text-xs text-navy-400">
                      {t(`common:domain.categories.${e.category}`)} · {e.city} · {t('bookings.rehouse.capacity', { count: e.capacity })}
                    </span>
                  </span>
                  <span className="text-right text-sm">
                    <span className="block font-semibold text-navy-700">{t('bookings.rehouse.perNight', { amount: formatAmount(e.pricePerNight) })}</span>
                    <span className={cn('block text-xs', diff > 0 ? 'text-amber-600' : 'text-emerald-600')}>
                      {diff === 0 ? t('bookings.rehouse.samePrice') : t(diff > 0 ? 'bookings.rehouse.more' : 'bookings.rehouse.less', { amount: formatAmount(Math.abs(diff)) })}
                    </span>
                  </span>
                </label>
              )
            })}
          </fieldset>
        )}
        <p className="text-sm text-navy-400">{t('bookings.rehouse.priceNote')}</p>
        <TextArea label={t('common.reason')} required rows={3} value={reason} placeholder={t('common.reasonPlaceholder')} onChange={(e) => setReason(e.target.value)} />
        <AuditNotice />
      </div>
    </AdminModal>
  )
}
