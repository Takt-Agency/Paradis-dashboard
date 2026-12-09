import { faCalendarXmark, faCreditCard, faPenToSquare } from '@fortawesome/free-regular-svg-icons'
import { faClockRotateLeft, faFilePdf, faLifeRing, faLocationDot, faReceipt } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router-dom'
import { useCurrentUser } from '@/auth/AuthProvider'
import { TextArea } from '@/components/forms/inputs'
import { Alert } from '@/components/ui/Alert'
import { StatusBadge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { DescriptionList } from '@/components/ui/DescriptionList'
import { PageHeader } from '@/components/ui/PageHeader'
import { QueryState } from '@/components/ui/QueryState'
import { Skeleton } from '@/components/ui/Skeleton'
import { useToast } from '@/components/ui/Toast'
import type { Booking } from '@/domain/types'
import { cn } from '@/lib/cn'
import { USE_MOCKS } from '@/lib/env'
import { formatAmount, formatDate, formatDateRange, formatDateTime } from '@/lib/format'
import { AmountRows } from '../components/AmountRows'
import { bookingPolicy, bookingWindow, penaltyAmount as penaltyAmountOf, penaltyLabel } from '../components/bookingPolicy'
import { Countdown } from '../components/Countdown'
import { Cover } from '../components/Cover'
import { PaymentModal } from '../components/PaymentModal'
import { nightsBetween } from '../lib/booking'
import { downloadFile } from '../lib/download'
import { useNow } from '../lib/useNow'
import { CLIENT_PATHS } from '../nav'
import { cancelBooking, downloadBookingPdf, fetchBooking, hasConfirmation, hasReceipt, payBooking, quoteBookingCancel } from '../services/bookings'
import type { PaymentDetails } from '../services/rentals'
import { clientKeys, notificationsKey } from '../services/keys'
import { errorCode } from '../services/notify'
import { fetchRefundMethod } from '../services/profile'

// Détail d'une réservation (CDC §13.3) : prix, paiement, conditions d'annulation, versions, actions selon les règles propres à la réservation (policy / deadlines)
export function BookingDetailPage() {
  const { id = '' } = useParams()
  const user = useCurrentUser()
  const query = useQuery({ queryKey: clientKeys.booking(user.id, id), queryFn: () => fetchBooking(user.id, id), retry: false })

  return (
    <QueryState
      query={query}
      skeleton={
        <>
          <Skeleton className="mb-6 h-16 w-72" />
          <Skeleton className="h-96 w-full rounded-2xl" />
        </>
      }
    >
      {(b) => <BookingDetail booking={b} />}
    </QueryState>
  )
}

function BookingDetail({ booking: b }: { booking: Booking }) {
  const { t } = useTranslation('client')
  const user = useCurrentUser()
  const toast = useToast()
  const queryClient = useQueryClient()
  const now = useNow(30_000)
  const win = bookingWindow(b, now)
  const nights = nightsBetween(b.checkIn, b.checkOut)
  const [cancelOpen, setCancelOpen] = useState(false)
  const [payOpen, setPayOpen] = useState(false)
  const closeCancel = useCallback(() => setCancelOpen(false), [])
  const closePay = useCallback(() => setPayOpen(false), [])

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: clientKeys.all(user.id) })
    void queryClient.invalidateQueries({ queryKey: notificationsKey(user.id) })
  }
  // Documents PDF générés par le back-end (409 invalidState tant que la réservation n'est pas payée) ; fichiers texte en démo
  const [downloading, setDownloading] = useState<'confirmation' | 'receipt' | null>(null)
  const downloadPdf = async (kind: 'confirmation' | 'receipt') => {
    setDownloading(kind)
    try {
      await downloadBookingPdf(b, kind)
    } catch (error) {
      toast.error(errorCode(error) === 'invalidState' ? t('documents.notAvailable') : t('errors.generic'))
    } finally {
      setDownloading(null)
    }
  }

  const downloadConfirmation = () => {
    if (!USE_MOCKS) return void downloadPdf('confirmation')
    downloadFile(
      `confirmation-${b.reference}.txt`,
      [
        t('documents.confirmationTitle'),
        '',
        `${t('bookingDetail.reference')} : ${b.reference}`,
        `${t('bookingDetail.establishment')} : ${b.establishmentName} — ${b.establishmentCity}`,
        `${t('bookingDetail.checkIn')} : ${formatDateTime(b.checkIn)}`,
        `${t('bookingDetail.checkOut')} : ${formatDateTime(b.checkOut)}`,
        `${t('bookingDetail.guests')} : ${b.guests}`,
        `${t('bookingDetail.roomType')} : ${b.roomType}`,
        `${t('common:domain.total')} : ${formatAmount(b.total)}`,
        '',
        t('documents.demoNotice'),
      ].join('\n'),
    )
    toast.success(t('documents.downloaded'))
  }
  const downloadReceipt = () => {
    if (!USE_MOCKS) return void downloadPdf('receipt')
    downloadFile(
      `recu-${b.reference}.txt`,
      [
        t('documents.receiptTitle'),
        '',
        `${t('bookingDetail.reference')} : ${b.reference}`,
        `${t('common:domain.stayAmount')} : ${formatAmount(b.stayAmount)}`,
        `${t('common:domain.serviceFee')} : ${formatAmount(b.serviceFee)}`,
        `${t('common:domain.total')} : ${formatAmount(b.total)}`,
        `${t('bookingDetail.payment')} : ${t(`common:status.payment.${b.paymentStatus}`)}`,
        '',
        t('documents.demoNotice'),
      ].join('\n'),
    )
    toast.success(t('documents.downloaded'))
  }

  const pay = useMutation({
    mutationFn: (details: PaymentDetails) => payBooking(user.id, b.id, details),
    onSuccess: () => {
      refresh()
      toast.success(t('bookingDetail.paidToast'))
    },
  })

  // Versions : la version actuelle d'abord, puis les précédentes de la plus récente à la plus ancienne
  const history = [...b.versions].reverse()

  return (
    <>
      <PageHeader
        title={b.establishmentName}
        subtitle={
          <span className="flex flex-wrap items-center gap-2">
            <span>{b.reference}</span>
            <StatusBadge family="booking" status={b.status} />
          </span>
        }
        breadcrumb={[{ label: t('nav.bookings'), to: CLIENT_PATHS.bookings }, { label: b.reference }]}
        actions={
          <>
            {hasConfirmation(b) && (
              <Button variant="outline" size="sm" icon={faFilePdf} onClick={downloadConfirmation} loading={downloading === 'confirmation'} title={t('documents.pdf')}>
                {t('bookingDetail.downloadConfirmation')}
              </Button>
            )}
            {hasReceipt(b) && (
              <Button variant="outline" size="sm" icon={faReceipt} onClick={downloadReceipt} loading={downloading === 'receipt'} title={t('documents.pdf')}>
                {t('bookingDetail.downloadReceipt')}
              </Button>
            )}
          </>
        }
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card className="overflow-hidden">
            <Cover src={b.coverUrl} alt={b.establishmentName} className="h-48 w-full sm:h-64" />
            <CardBody>
              <p className="mb-5 flex items-center gap-2 text-sm text-navy-400">
                <FontAwesomeIcon icon={faLocationDot} />
                {b.establishmentCity}
              </p>
              <DescriptionList
                items={[
                  { label: t('bookingDetail.checkIn'), value: formatDateTime(b.checkIn) },
                  { label: t('bookingDetail.checkOut'), value: formatDateTime(b.checkOut) },
                  { label: t('bookingDetail.nights'), value: t('common.nights', { count: nights }) },
                  { label: t('bookingDetail.guests'), value: t('common:domain.guests', { count: b.guests }) },
                  { label: t('bookingDetail.roomType'), value: b.roomType },
                  { label: t('bookingDetail.bookedOn'), value: formatDate(b.createdAt) },
                ]}
              />
            </CardBody>
          </Card>

          {b.cancellation && (
            <Alert tone="warning" title={t(`bookingDetail.cancelledBy.${b.cancellation.by}`, { date: formatDateTime(b.cancellation.at) })}>
              {b.cancellation.reason && <p>{t('bookingDetail.cancelReason', { reason: b.cancellation.reason })}</p>}
              {b.cancellation.by === 'client' && b.cancellation.penalty > 0 && <p>{t('bookingDetail.cancelPenalty', { amount: formatAmount(b.cancellation.penalty) })}</p>}
              {b.cancellation.refundAmount !== undefined && <p>{t('bookingDetail.cancelRefund', { amount: formatAmount(b.cancellation.refundAmount) })}</p>}
              {(b.status === 'refunding' || b.status === 'refunded') && <p>{t(`bookingDetail.refundState.${b.status}`)}</p>}
            </Alert>
          )}

          <CancellationPolicy booking={b} now={now} />

          <Card>
            <CardHeader title={t('bookingDetail.history.title')} subtitle={t('bookingDetail.history.subtitle')} />
            <CardBody className="pt-4">
              <ol className="relative space-y-4 border-l-2 border-navy-100 pl-5">
                <li className="relative">
                  <span aria-hidden className="absolute top-1.5 -left-[1.6rem] size-3 rounded-full bg-brand-500 ring-4 ring-white" />
                  <p className="text-sm font-semibold text-navy-700">{t('bookingDetail.history.current')}</p>
                  <p className="text-sm text-navy-500">
                    {formatDateRange(b.checkIn, b.checkOut)} · {t('common:domain.guests', { count: b.guests })} · {formatAmount(b.total)}
                  </p>
                </li>
                {history.map((v, i) => (
                  <li key={`${v.at}-${i}`} className="relative">
                    <span aria-hidden className="absolute top-1.5 -left-[1.6rem] size-3 rounded-full bg-navy-200 ring-4 ring-white" />
                    <p className="text-sm font-semibold text-navy-600">{t('bookingDetail.history.replaced', { date: formatDateTime(v.at) })}</p>
                    <p className="text-sm text-navy-500">
                      {formatDateRange(v.checkIn, v.checkOut)} · {t('common:domain.guests', { count: v.guests })} · {formatAmount(v.total)}
                    </p>
                    {v.note && <p className="mt-0.5 text-sm text-navy-400 italic">{v.note}</p>}
                  </li>
                ))}
                <li className="relative">
                  <span aria-hidden className="absolute top-1.5 -left-[1.6rem] size-3 rounded-full bg-navy-200 ring-4 ring-white" />
                  <p className="text-sm text-navy-400">{t('bookingDetail.history.created', { date: formatDateTime(b.createdAt) })}</p>
                </li>
              </ol>
            </CardBody>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader title={t('bookingDetail.price')} />
            <CardBody className="space-y-4 pt-4">
              <AmountRows
                rows={[
                  { label: t('bookingDetail.stayLine', { count: nights, price: formatAmount(Math.round(b.stayAmount / nights)) }), amount: b.stayAmount },
                  { label: t('common:domain.serviceFee'), amount: b.serviceFee },
                  { label: t('common:domain.total'), amount: b.total, strong: true },
                ]}
              />
              <div className="flex items-center justify-between gap-3 border-t border-navy-50 pt-4 text-sm">
                <span className="text-navy-500">{t('bookingDetail.payment')}</span>
                <StatusBadge family="payment" status={b.paymentStatus} />
              </div>
              {b.refund && (
                <div className="rounded-xl bg-emerald-50 p-3 text-sm">
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-semibold text-emerald-800">{t('bookingDetail.refund')}</span>
                    <StatusBadge family="payout" status={b.refund.status} />
                  </div>
                  <p className="mt-1 font-display text-lg font-bold text-emerald-700">{formatAmount(b.refund.amount)}</p>
                </div>
              )}
              {b.paymentStatus === 'pending' && b.status === 'pending' && (
                <Button icon={faCreditCard} className="w-full" onClick={() => setPayOpen(true)}>
                  {t('bookingDetail.payNow')}
                </Button>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title={t('bookingDetail.actions.title')} />
            <CardBody className="space-y-4 pt-4">
              {win.active && (
                <>
                  <ul className="space-y-2 text-sm">
                    <li className={cn('rounded-xl p-3', win.canChange ? 'bg-mist-blue' : 'bg-navy-50 text-navy-400')}>
                      <p className={win.canChange ? 'text-navy-500' : undefined}>
                        {win.canChange ? t('bookingDetail.actions.changeUntil', { date: formatDateTime(win.deadlines.changeUntil) }) : t('bookingDetail.actions.changeClosed', { date: formatDateTime(win.deadlines.changeUntil) })}
                      </p>
                      {win.canChange && (
                        <p className="mt-1 font-semibold text-navy-700">
                          <Countdown target={win.deadlines.changeUntil} now={now} />
                        </p>
                      )}
                    </li>
                    {win.tier && (
                      <li className={cn('rounded-xl p-3', win.tier.penalty.type === 'none' ? 'bg-emerald-50 text-emerald-900' : 'bg-amber-50 text-amber-900')}>
                        <p>
                          {win.tier.penalty.type === 'none'
                            ? t('bookingDetail.actions.freeCancelUntil', { date: formatDateTime(win.tier.until) })
                            : t('bookingDetail.actions.penaltyCancelUntil', { penalty: penaltyLabel(t, win.tier.penalty), date: formatDateTime(win.tier.until) })}
                        </p>
                        {win.tier.penalty.type !== 'none' && <p className="mt-1 text-xs opacity-80">{t('bookingDetail.actions.penaltyEstimate', { amount: formatAmount(win.penalty) })}</p>}
                        <p className="mt-1 text-xs opacity-80">
                          <Countdown target={win.tier.until} now={now} className="font-semibold" /> {t('bookingDetail.actions.beforeNextTier')}
                        </p>
                      </li>
                    )}
                  </ul>
                  {win.locked ? (
                    <Alert tone="info" title={t('bookingDetail.actions.lockedTitle')}>
                      {t('bookingDetail.actions.lockedSince', { date: formatDateTime(win.deadlines.lockedFrom) })}
                    </Alert>
                  ) : (
                    <div className="grid gap-2">
                      {win.canChange && (
                        <Button to={CLIENT_PATHS.bookingChange(b.id)} icon={faPenToSquare}>
                          {t('bookingDetail.actions.change')}
                        </Button>
                      )}
                      <Button variant={win.penalty > 0 ? 'danger' : 'outline'} icon={faCalendarXmark} onClick={() => setCancelOpen(true)} className={win.penalty > 0 ? undefined : 'text-red-600'}>
                        {win.penalty > 0 ? t('bookingDetail.actions.cancelWithPenalty') : t('bookingDetail.actions.cancel')}
                      </Button>
                    </div>
                  )}
                </>
              )}
              {!win.active && <p className="text-sm text-navy-500">{t('bookingDetail.actions.none')}</p>}
              <Button to={`${CLIENT_PATHS.newClaim}?reservation=${b.id}`} variant={win.locked && win.active ? 'secondary' : 'ghost'} icon={faLifeRing} className="w-full">
                {t('bookingDetail.actions.claim')}
              </Button>
            </CardBody>
          </Card>
        </div>
      </div>

      <CancelDialog booking={b} open={cancelOpen} onClose={closeCancel} onDone={refresh} />
      <PaymentModal
        open={payOpen}
        onClose={closePay}
        title={t('bookingDetail.payTitle')}
        description={`${b.reference} · ${b.establishmentName}`}
        rows={[
          { label: t('common:domain.stayAmount'), amount: b.stayAmount },
          { label: t('common:domain.serviceFee'), amount: b.serviceFee },
        ]}
        total={b.total}
        defaultPhone={user.phone}
        onPay={(details) => pay.mutateAsync(details)}
      />
    </>
  )
}

/** Conditions d'annulation de cette réservation : dates limites issues de ses propres règles (policy / deadlines) */
function CancellationPolicy({ booking: b, now }: { booking: Booking; now: Date }) {
  const { t } = useTranslation('client')
  const win = bookingWindow(b, now)
  const policy = bookingPolicy(b)
  const steps = [
    {
      key: 'change',
      title: t('policy.change', { date: formatDateTime(win.deadlines.changeUntil) }),
      body: t('policy.changeBody'),
      current: win.active && win.canChange,
      color: 'text-turquoise-500',
    },
    ...win.deadlines.tiers.map((tier) => ({
      key: `tier-${tier.hoursBefore}`,
      title:
        tier.penalty.type === 'none'
          ? t('policy.tierFree', { date: formatDateTime(tier.until) })
          : t('policy.tierPenalty', { penalty: penaltyLabel(t, tier.penalty), date: formatDateTime(tier.until) }),
      body: tier.penalty.type === 'none' ? t('policy.tierFreeBody') : t('policy.tierPenaltyBody', { amount: formatAmount(win.penalty && win.tier === tier ? win.penalty : penaltyAmountOf(tier.penalty, b)) }),
      current: win.active && win.tier === tier,
      color: tier.penalty.type === 'none' ? 'text-emerald-500' : 'text-amber-500',
    })),
    { key: 'locked', title: t('policy.lockedFrom', { date: formatDateTime(win.deadlines.lockedFrom) }), body: t('policy.lockedBody2'), current: win.active && win.locked, color: 'text-red-500' },
  ]
  return (
    <Card>
      <CardHeader title={t('policy.title')} subtitle={t('policy.subtitle')} />
      <CardBody className="pt-4">
        <ol className="space-y-3">
          {steps.map((s) => (
            <li key={s.key} aria-current={s.current ? 'step' : undefined} className={cn('flex gap-3 rounded-xl p-3 ring-1 ring-inset', s.current ? 'bg-mist-blue ring-turquoise-500' : 'ring-navy-100/70')}>
              <FontAwesomeIcon icon={faClockRotateLeft} className={cn('mt-1 shrink-0', s.color)} />
              <div className="text-sm">
                <p className="font-semibold text-navy-700">
                  {s.title}
                  {s.current && <span className="ml-2 rounded-full bg-turquoise-500 px-2 py-0.5 text-[0.6875rem] font-bold text-white">{t('policy.now')}</span>}
                </p>
                <p className="mt-0.5 text-navy-500">{s.body}</p>
              </div>
            </li>
          ))}
        </ol>
        <p className="mt-4 text-xs text-navy-400">{policy.clientRefundServiceFee ? t('policy.serviceFeeRefunded') : t('policy.serviceFeeNote')}</p>
      </CardBody>
    </Card>
  )
}

/** Confirmation d'annulation : effet chiffré affiché avant de valider (CDC §10.1) */
function CancelDialog({ booking: b, open, onClose, onDone }: { booking: Booking; open: boolean; onClose: () => void; onDone: () => void }) {
  const { t } = useTranslation('client')
  const user = useCurrentUser()
  const toast = useToast()
  const [reason, setReason] = useState('')
  const quote = useQuery({ queryKey: [...clientKeys.booking(user.id, b.id), 'cancel-quote'], queryFn: () => quoteBookingCancel(user.id, b.id), enabled: open, staleTime: 0 })
  const refundMethod = useQuery({ queryKey: clientKeys.profile(user.id), queryFn: () => fetchRefundMethod(user.id), enabled: open })
  const cancel = useMutation({
    mutationFn: () => cancelBooking(user.id, b.id, reason.trim()),
    onSuccess: (updated) => {
      onClose()
      onDone()
      toast.success(t('cancel.done', { amount: formatAmount(updated.refund?.amount ?? 0) }))
    },
    onError: () => toast.error(t('errors.generic')),
  })
  const q = quote.data

  return (
    <ConfirmDialog
      open={open}
      onClose={onClose}
      onConfirm={() => cancel.mutate()}
      title={t('cancel.title')}
      confirmLabel={t('cancel.confirm')}
      tone="danger"
      loading={cancel.isPending}
      disabled={!q}
    >
      <div className="space-y-4">
        <p className="text-sm text-navy-500">{t('cancel.intro', { reference: b.reference, name: b.establishmentName })}</p>
        {!q ? (
          <Skeleton className="h-32 w-full" />
        ) : (
          <AmountRows
            className="rounded-2xl bg-surface p-4"
            rows={[
              { label: t('cancel.paid'), amount: b.total },
              ...(q.penalty > 0 ? [{ label: t('cancel.penaltyTier', { penalty: q.tier ? penaltyLabel(t, q.tier.penalty) : formatAmount(q.penalty) }), amount: q.penalty, sign: '−' as const, tone: 'danger' as const }] : []),
              ...(q.refundServiceFee ? [] : [{ label: t('cancel.serviceFee'), amount: q.serviceFee, sign: '−' as const, tone: 'muted' as const }]),
              { label: t('cancel.refund'), amount: q.refund, strong: true, tone: 'success' as const },
            ]}
          />
        )}
        <p className="text-xs text-navy-400">
          {refundMethod.data
            ? t('cancel.refundTo', { method: t(`profile.refund.operators.${refundMethod.data.operator}`), number: refundMethod.data.number })
            : t('cancel.refundToOriginal')}
        </p>
        <TextArea label={t('cancel.reason')} value={reason} onChange={(e) => setReason(e.target.value)} rows={3} maxLength={500} placeholder={t('cancel.reasonPlaceholder')} />
      </div>
    </ConfirmDialog>
  )
}
