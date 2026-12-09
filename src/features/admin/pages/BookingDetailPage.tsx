import { faBan, faHotel, faPen } from '@fortawesome/free-solid-svg-icons'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router-dom'
import { Alert } from '@/components/ui/Alert'
import { Badge, StatusBadge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { DescriptionList } from '@/components/ui/DescriptionList'
import { EmptyState } from '@/components/ui/EmptyState'
import { PageHeader } from '@/components/ui/PageHeader'
import { QueryState } from '@/components/ui/QueryState'
import { Skeleton } from '@/components/ui/Skeleton'
import type { Booking } from '@/domain/types'
import { formatAmount, formatDate, formatDateRange, formatDateTime } from '@/lib/format'
import { NotFoundPage } from '@/pages/NotFoundPage'
import { AuditTrail } from '../components/AuditTrail'
import { CancelBookingDialog, ModifyBookingDialog, RehouseDialog } from '../components/operations/BookingDialogs'
import { BookingDeadlinesCard, BookingDocumentButtons } from '../components/operations/BookingDocuments'
import { Thumb } from '../components/Thumb'
import { ADMIN_QK, useCan, useDialog } from '../hooks'
import { ADMIN_PATHS } from '../nav'
import { ACTIVE_STATUSES, fetchBooking, nightsOf, REHOUSABLE_STATUSES } from '../services/bookings'

const linkClass = 'font-semibold text-navy-700 underline decoration-navy-200 underline-offset-4 hover:decoration-navy-500'

// Fiche d'une réservation : séjour, montants, annulation, historique ; actions exceptionnelles (CDC §16.4)
export function BookingDetailPage() {
  const { id = '' } = useParams()
  const query = useQuery({ queryKey: [ADMIN_QK, 'bookings', id], queryFn: () => fetchBooking(id) })
  return (
    <QueryState query={query} skeleton={<Skeleton className="h-96 w-full" />}>
      {(booking) => (booking ? <BookingDetail booking={booking} /> : <NotFoundPage inline />)}
    </QueryState>
  )
}

function BookingDetail({ booking: b }: { booking: Booking }) {
  const { t } = useTranslation('admin')
  const can = useCan()
  const dialog = useDialog<'modify' | 'cancel' | 'rehouse'>()
  const manage = can('bookings', 'manage')
  const active = ACTIVE_STATUSES.includes(b.status)

  return (
    <>
      <PageHeader
        title={t('bookings.detail.title', { reference: b.reference })}
        subtitle={
          <span className="flex flex-wrap items-center gap-2">
            <StatusBadge family="booking" status={b.status} />
            <StatusBadge family="payment" status={b.paymentStatus} />
            <span>{t('bookings.detail.createdAt', { date: formatDateTime(b.createdAt) })}</span>
          </span>
        }
        breadcrumb={[{ label: t('bookings.title'), to: ADMIN_PATHS.bookings }, { label: b.reference }]}
        actions={
          <>
            <BookingDocumentButtons booking={b} />
            {manage && (
              <>
              {active && (
                <Button variant="outline" size="sm" icon={faPen} onClick={() => dialog.open('modify')}>
                  {t('bookings.actions.modify')}
                </Button>
              )}
              {REHOUSABLE_STATUSES.includes(b.status) && (
                <Button variant="outline" size="sm" icon={faHotel} onClick={() => dialog.open('rehouse')}>
                  {t('bookings.actions.rehouse')}
                </Button>
              )}
              {active && (
                <Button variant="danger" size="sm" icon={faBan} onClick={() => dialog.open('cancel')}>
                  {t('bookings.actions.cancel')}
                </Button>
              )}
              </>
            )}
          </>
        }
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader title={t('bookings.detail.stay')} />
            <CardBody className="space-y-5">
              <div className="flex items-center gap-4">
                <Thumb src={b.coverUrl} className="size-16" />
                <div className="min-w-0">
                  <Link to={ADMIN_PATHS.establishment(b.establishmentId)} className={linkClass}>
                    {b.establishmentName}
                  </Link>
                  <p className="text-sm text-navy-400">
                    {b.establishmentCity} · {b.roomType}
                  </p>
                  <Link to={ADMIN_PATHS.partner(b.partnerId)} className="text-sm text-navy-500 hover:text-navy-700">
                    {t('bookings.detail.seePartner')}
                  </Link>
                </div>
              </div>
              <DescriptionList
                columns={3}
                items={[
                  { label: t('bookings.detail.checkIn'), value: formatDateTime(b.checkIn) },
                  { label: t('bookings.detail.checkOut'), value: formatDateTime(b.checkOut) },
                  { label: t('bookings.detail.nights'), value: t('bookings.nights', { count: nightsOf(b) }) },
                  { label: t('bookings.detail.guests'), value: t('common:domain.guests', { count: b.guests }) },
                  { label: t('bookings.detail.roomType'), value: b.roomType },
                ]}
              />
            </CardBody>
          </Card>

          <Card>
            <CardHeader title={t('bookings.detail.amounts')} />
            <CardBody>
              <DescriptionList
                columns={3}
                items={[
                  { label: t('common:domain.stayAmount'), value: formatAmount(b.stayAmount) },
                  { label: t('common:domain.serviceFee'), value: formatAmount(b.serviceFee) },
                  { label: t('common:domain.total'), value: <span className="font-display text-lg font-bold">{formatAmount(b.total)}</span> },
                  { label: t('bookings.columns.payment'), value: <StatusBadge family="payment" status={b.paymentStatus} /> },
                  {
                    label: t('bookings.detail.refund'),
                    value: b.refund ? (
                      <span className="flex flex-wrap items-center gap-2">
                        {formatAmount(b.refund.amount)} <StatusBadge family="payout" status={b.refund.status} />
                      </span>
                    ) : (
                      t('common.none')
                    ),
                  },
                ]}
              />
            </CardBody>
          </Card>

          {b.cancellation && (
            <Card>
              <CardHeader title={t('bookings.detail.cancellation')} />
              <CardBody className="space-y-4">
                <DescriptionList
                  columns={3}
                  items={[
                    { label: t('bookings.detail.cancelledBy'), value: t(`bookings.origins.${b.cancellation.by}`) },
                    { label: t('common.date'), value: formatDateTime(b.cancellation.at) },
                    { label: t('bookings.detail.penalty'), value: formatAmount(b.cancellation.penalty) },
                  ]}
                />
                {b.cancellation.reason && <p className="text-sm text-navy-600">{b.cancellation.reason}</p>}
                {b.cancellation.forceMajeure && <Badge tone="info">{t('bookings.detail.forceMajeure')}</Badge>}
              </CardBody>
            </Card>
          )}

          <BookingDeadlinesCard booking={b} />

          <Card>
            <CardHeader title={t('bookings.detail.versions')} subtitle={t('bookings.detail.versionsHint')} />
            <CardBody>
              {b.versions.length === 0 ? (
                <EmptyState title={t('bookings.detail.noVersions')} className="py-6" />
              ) : (
                <ol className="space-y-3">
                  {[...b.versions].reverse().map((v, i) => (
                    <li key={`${v.at}-${i}`} className="rounded-2xl bg-surface p-4 text-sm">
                      <p className="font-semibold text-navy-700">
                        {formatDateRange(v.checkIn, v.checkOut)} · {t('common:domain.guests', { count: v.guests })} · {formatAmount(v.total)}
                      </p>
                      <p className="mt-0.5 text-xs text-navy-400">{t('bookings.detail.replacedOn', { date: formatDate(v.at) })}</p>
                      {v.note && <p className="mt-1 text-navy-500">{v.note}</p>}
                    </li>
                  ))}
                </ol>
              )}
            </CardBody>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader title={t('common.client')} />
            <CardBody className="space-y-1 text-sm">
              <Link to={ADMIN_PATHS.user(b.clientId)} className={linkClass}>
                {b.clientName}
              </Link>
              <p className="text-navy-400">{b.clientEmail}</p>
            </CardBody>
          </Card>
          {!manage && <Alert tone="info">{t('common:states.readOnly')}</Alert>}
          <AuditTrail objectId={b.id} />
        </div>
      </div>

      {dialog.value === 'modify' && <ModifyBookingDialog booking={b} onClose={dialog.close} />}
      {dialog.value === 'cancel' && <CancelBookingDialog booking={b} onClose={dialog.close} />}
      {dialog.value === 'rehouse' && <RehouseDialog booking={b} onClose={dialog.close} />}
    </>
  )
}
