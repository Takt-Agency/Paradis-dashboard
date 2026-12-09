import { faFileInvoice, faFilePdf } from '@fortawesome/free-solid-svg-icons'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { DescriptionList } from '@/components/ui/DescriptionList'
import { useToast } from '@/components/ui/Toast'
import type { Amount, Booking } from '@/domain/types'
import { httpStatus } from '@/lib/download'
import { formatAmount, formatDateTime, formatPercent } from '@/lib/format'
import { downloadBookingDocument, hasPayment, type BookingDocument } from '../../services/bookings'

// Documents PDF d'une réservation : confirmation et reçu (ce dernier seulement après encaissement)
export function BookingDocumentButtons({ booking: b }: { booking: Booking }) {
  const { t } = useTranslation('admin')
  const toast = useToast()
  const [busy, setBusy] = useState<BookingDocument | null>(null)

  const download = async (kind: BookingDocument) => {
    setBusy(kind)
    try {
      await downloadBookingDocument(b.id, kind)
    } catch (error) {
      const code = (error as { code?: string }).code
      // 409 : document pas encore disponible (réservation non payée, remboursement en cours…)
      if (httpStatus(error) === 409 || code === 'invalidState') toast.error(t(`bookings.documents.unavailable.${kind}`))
      else toast.error(code ? t(`errors.${code}`, { defaultValue: t('common.actionError') }) : t('common.actionError'))
    } finally {
      setBusy(null)
    }
  }

  return (
    <>
      <Button variant="outline" size="sm" icon={faFilePdf} loading={busy === 'confirmation'} onClick={() => download('confirmation')}>
        {t('bookings.documents.confirmation')}
      </Button>
      {hasPayment(b) && (
        <Button variant="outline" size="sm" icon={faFileInvoice} loading={busy === 'receipt'} onClick={() => download('receipt')}>
          {t('bookings.documents.receipt')}
        </Button>
      )}
    </>
  )
}

/** Libellé d'une règle de montant (pénalité d'un palier) */
function amountLabel(a: Amount, t: (key: string, values?: Record<string, unknown>) => string): string {
  switch (a.type) {
    case 'none':
      return t('bookings.deadlines.noPenalty')
    case 'fixed':
      return formatAmount(a.amount)
    case 'serviceFee':
      return t('bookings.deadlines.serviceFee')
    case 'percentOfStay':
      return t('bookings.deadlines.percentOfStay', { percent: formatPercent(a.rate / 10_000) })
    case 'percentOfTotal':
      return t('bookings.deadlines.percentOfTotal', { percent: formatPercent(a.rate / 10_000) })
  }
}

// Dates limites calculées par l'API : modification libre, paliers d'annulation, verrouillage
export function BookingDeadlinesCard({ booking: b }: { booking: Booking }) {
  const { t } = useTranslation('admin')
  const d = b.deadlines
  if (!d) return null
  const now = Date.now()
  const past = (iso: string) => new Date(iso).getTime() < now

  return (
    <Card>
      <CardHeader title={t('bookings.deadlines.title')} subtitle={t('bookings.deadlines.subtitle')} />
      <CardBody className="space-y-4">
        <DescriptionList
          columns={2}
          items={[
            {
              label: t('bookings.deadlines.changeUntil'),
              value: <span className={past(d.changeUntil) ? 'text-navy-400 line-through' : undefined}>{formatDateTime(d.changeUntil)}</span>,
            },
            {
              label: t('bookings.deadlines.lockedFrom'),
              value: <span className={past(d.lockedFrom) ? 'font-semibold text-red-600' : undefined}>{formatDateTime(d.lockedFrom)}</span>,
            },
          ]}
        />
        {d.cancellationTiers.length > 0 && (
          <div>
            <p className="text-xs font-medium tracking-wide text-navy-400 uppercase">{t('bookings.deadlines.tiers')}</p>
            <ol className="mt-2 space-y-1.5 text-sm">
              {d.cancellationTiers.map((tier, i) => (
                <li key={`${tier.until}-${i}`} className={past(tier.until) ? 'text-navy-400' : 'text-navy-700'}>
                  {t('bookings.deadlines.tier', { until: formatDateTime(tier.until), penalty: amountLabel(tier.penalty, t) })}
                </li>
              ))}
            </ol>
          </div>
        )}
      </CardBody>
    </Card>
  )
}
