import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { TextArea, TextField } from '@/components/forms/inputs'
import { Alert } from '@/components/ui/Alert'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { useToast } from '@/components/ui/Toast'
import { formatDate } from '@/lib/format'
import { usePartnerAccess } from '../../hooks/usePartnerAccess'
import { dayKey, toDateInput } from '../../lib/dates'
import { errorCode, errorFields, errorMessage } from '../../lib/errors'
import { terminateLease } from '../../services/rentals'
import type { LeaseWithSchedule } from '../../types'

// Préavis de résiliation d'un bail actif (POST /partner/leases/:id/terminate {effectiveDate, reason})
export function TerminationModal({ lease, open, onClose }: { lease: LeaseWithSchedule; open: boolean; onClose: () => void }) {
  const { t } = useTranslation('partner')
  const toast = useToast()
  const queryClient = useQueryClient()
  const { user } = usePartnerAccess()
  const [effectiveDate, setEffectiveDate] = useState(() => dayKey(new Date()))
  const [reason, setReason] = useState('')
  const [apiError, setApiError] = useState<string>()
  const min = Math.max(Date.parse(toDateInput(lease.startDate)), Date.now())
  const minDate = dayKey(new Date(min))
  const maxDate = toDateInput(lease.endDate)
  const dateError = !effectiveDate ? t('form.required') : effectiveDate < toDateInput(lease.startDate) ? t('leases.termination.errors.beforeStart') : effectiveDate > maxDate ? t('leases.termination.errors.afterEnd') : undefined
  const valid = !dateError && reason.trim().length >= 3

  const terminate = useMutation({
    mutationFn: () => terminateLease(user.id, lease.id, { effectiveDate, reason: reason.trim() }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['partner'] })
      toast.success(t('leases.termination.done', { date: formatDate(effectiveDate) }))
      onClose()
    },
    onError: (e) => {
      const fields = errorFields(e)
      if (errorCode(e) === 'validation' && fields.effectiveDate) setApiError(fields.effectiveDate === 'afterEnd' ? t('leases.termination.errors.afterEnd') : t('leases.termination.errors.beforeStart'))
      else toast.error(errorMessage(t, e))
    },
  })

  return (
    <ConfirmDialog
      open={open}
      onClose={onClose}
      onConfirm={() => valid && terminate.mutate()}
      loading={terminate.isPending}
      disabled={!valid}
      tone="danger"
      title={t('leases.termination.title', { number: lease.number })}
      confirmLabel={t('leases.termination.confirm')}
    >
      <div className="space-y-4 text-sm text-navy-600">
        <p>{t('leases.termination.body', { name: lease.tenantName })}</p>
        <TextField
          label={t('leases.termination.effectiveDate')}
          type="date"
          required
          min={minDate}
          max={maxDate}
          value={effectiveDate}
          onChange={(e) => {
            setEffectiveDate(e.target.value)
            setApiError(undefined)
          }}
          error={apiError ?? (effectiveDate ? dateError : undefined)}
          hint={t('leases.termination.effectiveDateHint', { end: formatDate(lease.endDate) })}
        />
        <TextArea label={t('leases.termination.reason')} required rows={3} maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} hint={t('leases.termination.reasonHint')} />
        <Alert tone="warning">{t('leases.termination.irreversible')}</Alert>
      </div>
    </ConfirmDialog>
  )
}
