import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { AUTH_QUERY_KEY } from '@/auth/AuthProvider'
import { TextArea } from '@/components/forms/inputs'
import { Alert } from '@/components/ui/Alert'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { useToast } from '@/components/ui/Toast'
import type { Booking } from '@/domain/types'
import { formatAmount } from '@/lib/format'
import { usePartnerAccess } from '../hooks/usePartnerAccess'
import { errorMessage } from '../lib/errors'
import { cancelBooking, partnerCancellationPenalty } from '../services/bookings'

// Annulation par le partenaire : motif obligatoire, pénalité et rappel du compteur (CDC §10.4, §10.5)
export function CancelBookingDialog({ booking, open, onClose }: { booking: Booking; open: boolean; onClose: () => void }) {
  const { t } = useTranslation('partner')
  const toast = useToast()
  const queryClient = useQueryClient()
  const { user } = usePartnerAccess()
  const [reason, setReason] = useState('')
  const count = user.partner?.cancellationCount ?? 0
  const tolerance = user.partner?.cancellationTolerance ?? 3
  const next = count + 1
  const penalty = partnerCancellationPenalty(booking)
  const nth = t('ordinal', { count: next, ordinal: true })

  const mutation = useMutation({
    mutationFn: () => cancelBooking(user.id, booking.id, reason.trim()),
    onSuccess: async (res) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['partner'] }),
        queryClient.invalidateQueries({ queryKey: AUTH_QUERY_KEY }),
        queryClient.invalidateQueries({ queryKey: ['notifications'] }),
      ])
      onClose()
      setReason('')
      if (res.blocked) toast.error(t('bookings.cancel.blockedToast'))
      else toast.success(t('bookings.cancel.done', { count: res.count, tolerance: res.tolerance }))
    },
    onError: (err) => toast.error(errorMessage(t, err)),
  })

  return (
    <ConfirmDialog
      open={open}
      onClose={onClose}
      onConfirm={() => mutation.mutate()}
      title={t('bookings.cancel.title', { reference: booking.reference })}
      confirmLabel={t('bookings.cancel.confirm')}
      tone="danger"
      loading={mutation.isPending}
      disabled={reason.trim().length < 10}
    >
      <div className="space-y-4">
        <dl className="space-y-2 rounded-2xl bg-surface p-4 text-sm">
          <div className="flex justify-between gap-3">
            <dt className="text-navy-500">{t('bookings.cancel.clientRefund')}</dt>
            <dd className="font-semibold text-navy-700">{formatAmount(booking.total)}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-navy-500">{t('bookings.cancel.penalty')}</dt>
            <dd className="font-semibold text-red-700">− {formatAmount(penalty)}</dd>
          </div>
          <p className="text-xs text-navy-400">{t('bookings.cancel.penaltyHint', { fee: formatAmount(booking.serviceFee) })}</p>
        </dl>

        <Alert tone={next > tolerance ? 'danger' : 'warning'}>
          {next > tolerance
            ? t('bookings.cancel.counterBlock', { nth, tolerance })
            : next === tolerance
              ? t('bookings.cancel.counterLast', { nth, tolerance })
              : t('bookings.cancel.counterNext', { nth, tolerance })}
        </Alert>

        <TextArea
          label={t('bookings.cancel.reason')}
          required
          rows={3}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          hint={t('bookings.cancel.reasonHint')}
        />
      </div>
    </ConfirmDialog>
  )
}
