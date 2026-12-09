import { faBan, faClockRotateLeft } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router-dom'
import { Alert } from '@/components/ui/Alert'
import { StatusBadge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { DescriptionList } from '@/components/ui/DescriptionList'
import { PageHeader } from '@/components/ui/PageHeader'
import { Skeleton } from '@/components/ui/Skeleton'
import { RULES } from '@/domain/rules'
import type { Booking } from '@/domain/types'
import { formatAmount, formatDate, formatDateRange, formatDateTime, hoursUntil } from '@/lib/format'
import { AccessHint } from '../components/AccessHint'
import { CancelBookingDialog } from '../components/CancelBookingDialog'
import { CancellationMeter } from '../components/CancellationMeter'
import { NotFoundCard } from '../components/NotFoundCard'
import { usePartnerAccess } from '../hooks/usePartnerAccess'
import { PARTNER_PATHS } from '../nav'
import { fetchBooking } from '../services/bookings'

// Détail d'une réservation reçue et annulation par le partenaire (CDC §10.4, §15.2)
export function BookingDetailPage() {
  const { t } = useTranslation('partner')
  const { id = '' } = useParams()
  const { user, readOnly, canEdit, editHint } = usePartnerAccess()
  const [cancelOpen, setCancelOpen] = useState(false)
  const query = useQuery({ queryKey: ['partner', 'booking', user.id, id], queryFn: () => fetchBooking(user.id, id) })
  const crumbs = [{ label: t('bookings.title'), to: PARTNER_PATHS.bookings }]

  if (query.isPending) return <Skeleton className="h-96 w-full" />
  const b = query.data
  if (!b) {
    return (
      <>
        <PageHeader title={t('bookings.title')} breadcrumb={crumbs} />
        <NotFoundCard backTo={PARTNER_PATHS.bookings} />
      </>
    )
  }

  // Délai propre à la réservation (règles copiées à sa création), sinon règle par défaut du CDC
  const cancelHours = b.policy?.partnerCancelUntilHours ?? RULES.cancellationLimitHours
  const hours = hoursUntil(b.checkIn)
  const cancellable = (b.status === 'confirmed' || b.status === 'modified') && hours > cancelHours
  const nights = Math.max(1, Math.round((new Date(b.checkOut).getTime() - new Date(b.checkIn).getTime()) / 86_400_000))

  return (
    <>
      <PageHeader
        title={t('bookings.detail.title', { reference: b.reference })}
        breadcrumb={[...crumbs, { label: b.reference }]}
        subtitle={<StatusBadge family="booking" status={b.status} />}
      />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <Card>
            <CardHeader title={t('bookings.detail.stay')} />
            <CardBody>
              <DescriptionList
                items={[
                  { label: t('bookings.detail.client'), value: <>{b.clientName}<span className="block text-sm font-normal text-navy-400">{b.clientEmail}</span></> },
                  { label: t('bookings.detail.establishment'), value: `${b.establishmentName} · ${b.establishmentCity}` },
                  { label: t('bookings.detail.dates'), value: <>{formatDateRange(b.checkIn, b.checkOut)}<span className="block text-sm font-normal text-navy-400">{t('bookings.detail.nights', { count: nights })}</span></> },
                  { label: t('bookings.detail.arrivalDeparture'), value: `${formatDateTime(b.checkIn)} → ${formatDateTime(b.checkOut)}` },
                  { label: t('bookings.detail.guests'), value: t('common:domain.guests', { count: b.guests }) },
                  { label: t('bookings.detail.roomType'), value: b.roomType },
                  { label: t('bookings.detail.createdAt'), value: formatDateTime(b.createdAt) },
                  { label: t('bookings.detail.payment'), value: <StatusBadge family="payment" status={b.paymentStatus} /> },
                ]}
              />
            </CardBody>
          </Card>

          <Card>
            <CardHeader title={t('bookings.detail.amounts')} />
            <CardBody>
              <dl className="space-y-3 text-sm">
                <AmountRow label={t('common:domain.stayAmount')} value={formatAmount(b.stayAmount)} />
                <AmountRow label={t('common:domain.serviceFee')} value={formatAmount(b.serviceFee)} hint={t('bookings.detail.serviceFeeHint')} />
                <AmountRow label={t('common:domain.total')} value={formatAmount(b.total)} strong />
                {b.refund && <AmountRow label={t('bookings.detail.refund')} value={<>{formatAmount(b.refund.amount)} <StatusBadge family="payout" status={b.refund.status} /></>} />}
              </dl>
            </CardBody>
          </Card>

          {b.cancellation && (
            <Card>
              <CardHeader title={t('bookings.detail.cancellation')} />
              <CardBody>
                <DescriptionList
                  items={[
                    { label: t('bookings.detail.cancelledBy'), value: t(`bookings.detail.by.${b.cancellation.by}`) },
                    { label: t('bookings.detail.cancelledAt'), value: formatDateTime(b.cancellation.at) },
                    ...(b.cancellation.reason ? [{ label: t('bookings.detail.reason'), value: b.cancellation.reason }] : []),
                    ...(b.cancellation.refundAmount !== undefined ? [{ label: t('bookings.detail.refund'), value: formatAmount(b.cancellation.refundAmount) }] : []),
                    ...(b.cancellation.by === 'partner' ? [{ label: t('bookings.cancel.penalty'), value: formatAmount(b.cancellation.penalty) }] : []),
                    ...(b.status === 'refunding' || b.status === 'refunded' ? [{ label: t('bookings.detail.refundState'), value: t(`common:status.booking.${b.status}`) }] : []),
                  ]}
                />
              </CardBody>
            </Card>
          )}

          <Card>
            <CardHeader title={t('bookings.detail.history')} subtitle={t('bookings.detail.historyHint')} />
            <CardBody>
              <History booking={b} />
            </CardBody>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader title={t('bookings.detail.actions')} />
            <CardBody className="space-y-4">
              {cancellable ? (
                <>
                  <p className="text-sm text-navy-500">{t('bookings.detail.cancelPossible', { hours: cancelHours })}</p>
                  <Button variant="danger" icon={faBan} className="w-full" onClick={() => setCancelOpen(true)} disabled={!canEdit}>
                    {t('bookings.cancel.button')}
                  </Button>
                  <AccessHint>{editHint}</AccessHint>
                </>
              ) : (
                <Alert tone="info">
                  {b.status === 'confirmed' || b.status === 'modified'
                    ? t('bookings.detail.cancelTooLate', { hours: cancelHours, remaining: Math.max(0, hours) })
                    : t('bookings.detail.cancelUnavailable')}
                </Alert>
              )}
            </CardBody>
          </Card>
          <Card>
            <CardHeader title={t('dashboard.cancellations.title')} subtitle={t('dashboard.cancellations.subtitle')} />
            <CardBody>
              <CancellationMeter count={user.partner?.cancellationCount ?? 0} tolerance={user.partner?.cancellationTolerance ?? 3} blocked={readOnly} />
            </CardBody>
          </Card>
        </div>
      </div>
      {cancellable && <CancelBookingDialog booking={b} open={cancelOpen} onClose={() => setCancelOpen(false)} />}
    </>
  )
}

function AmountRow({ label, value, hint, strong }: { label: string; value: React.ReactNode; hint?: string; strong?: boolean }) {
  return (
    <div className={strong ? 'flex justify-between gap-3 border-t border-navy-50 pt-3 font-semibold text-navy-700' : 'flex justify-between gap-3'}>
      <dt className={strong ? undefined : 'text-navy-500'}>
        {label}
        {hint && <span className="block text-xs font-normal text-navy-400">{hint}</span>}
      </dt>
      <dd className="text-right font-semibold text-navy-700">{value}</dd>
    </div>
  )
}

// Historique : versions précédentes de la réservation (modifications du client), puis l'état actuel
function History({ booking: b }: { booking: Booking }) {
  const { t } = useTranslation('partner')
  const entries = [
    ...b.versions.map((v, i) => ({ key: `v-${i}`, at: v.at, checkIn: v.checkIn, checkOut: v.checkOut, guests: v.guests, total: v.total, note: v.note, current: false })),
    { key: 'current', at: b.createdAt, checkIn: b.checkIn, checkOut: b.checkOut, guests: b.guests, total: b.total, note: undefined, current: true },
  ]
  if (b.versions.length === 0) return <p className="text-sm text-navy-400">{t('bookings.detail.noHistory')}</p>
  return (
    <ol className="relative space-y-5 border-l-2 border-navy-100 pl-5">
      {entries.map((e, i) => (
        <li key={e.key} className="relative">
          <span className={`absolute top-1 -left-[1.6875rem] grid size-4 place-items-center rounded-full ring-4 ring-white ${e.current ? 'bg-brand-500' : 'bg-navy-300'}`} />
          <p className="text-xs font-semibold tracking-wide text-navy-400 uppercase">
            {e.current ? t('bookings.detail.currentVersion') : t('bookings.detail.version', { index: i + 1 })}
            {!e.current && ` · ${t('bookings.detail.replacedOn', { date: formatDate(e.at) })}`}
          </p>
          <p className="mt-1 text-sm font-semibold text-navy-700">
            <FontAwesomeIcon icon={faClockRotateLeft} className="mr-1.5 text-xs text-navy-300" />
            {formatDateRange(e.checkIn, e.checkOut)} · {t('common:domain.guests', { count: e.guests })} · {formatAmount(e.total)}
          </p>
          {e.note && <p className="mt-0.5 text-sm text-navy-500">{e.note}</p>}
        </li>
      ))}
    </ol>
  )
}
