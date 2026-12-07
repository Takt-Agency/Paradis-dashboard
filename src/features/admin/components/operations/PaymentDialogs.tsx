import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Field } from '@/components/forms/Field'
import { Alert } from '@/components/ui/Alert'
import { DescriptionList } from '@/components/ui/DescriptionList'
import { formatAmount, formatDateTime } from '@/lib/format'
import { useActor, useAdminMutation } from '../../hooks'
import { approvePayout, REQUIRED_APPROVALS, refundPayment, retryPayout, type PaymentRow, type PayoutRow } from '../../services/payments'
import { AdminConfirm, NumberInput, ReasonDialog } from '../Dialogs'

/** Validation d'un décaissement soumis à la double validation */
export function ApprovePayoutDialog({ payout, onClose }: { payout: PayoutRow; onClose: () => void }) {
  const { t } = useTranslation('admin')
  const actor = useActor()
  const mutation = useAdminMutation((id: string, a) => approvePayout(id, a), {
    success: (p) => (p.status === 'processing' ? t('payments.approve.doneFinal') : t('payments.approve.doneFirst')),
    onSuccess: onClose,
  })
  const already = payout.approvals.some((a) => a.actorId === actor.id)
  const next = payout.approvals.length + 1

  return (
    <AdminConfirm
      open
      onClose={onClose}
      onConfirm={() => mutation.mutate(payout.id)}
      title={t('payments.approve.title')}
      confirmLabel={t('payments.approve.confirm', { step: next, total: REQUIRED_APPROVALS })}
      loading={mutation.isPending}
      disabled={already}
    >
      <div className="space-y-4">
        <DescriptionList
          columns={2}
          items={[
            { label: t('payments.columns.beneficiary'), value: payout.beneficiaryName },
            { label: t('payments.columns.net'), value: formatAmount(payout.net) },
            { label: t('payments.columns.object'), value: payout.objectLabel },
            { label: t('common.reference'), value: payout.reference },
          ]}
        />
        {payout.approvals.length > 0 && (
          <ul className="space-y-1 text-sm text-navy-500">
            {payout.approvals.map((a) => (
              <li key={a.actorId}>{t('payments.approve.approvedBy', { name: a.actorName, date: formatDateTime(a.at) })}</li>
            ))}
          </ul>
        )}
        {already ? (
          <Alert tone="warning">{t('errors.alreadyApproved')}</Alert>
        ) : (
          <Alert tone="info">{next >= REQUIRED_APPROVALS ? t('payments.approve.effectFinal') : t('payments.approve.effectFirst')}</Alert>
        )}
        <p className="text-xs text-navy-400">{t('common.auditNotice')}</p>
      </div>
    </AdminConfirm>
  )
}

/** Relance d'un décaissement échoué */
export function RetryPayoutDialog({ payout, onClose }: { payout: PayoutRow; onClose: () => void }) {
  const { t } = useTranslation('admin')
  const mutation = useAdminMutation((id: string, a) => retryPayout(id, a), { success: t('payments.retry.done'), onSuccess: onClose })
  return (
    <AdminConfirm
      open
      onClose={onClose}
      onConfirm={() => mutation.mutate(payout.id)}
      title={t('payments.retry.title')}
      confirmLabel={t('payments.retry.confirm')}
      loading={mutation.isPending}
    >
      <p className="text-sm text-navy-500">{t('payments.retry.body', { amount: formatAmount(payout.net), name: payout.beneficiaryName })}</p>
    </AdminConfirm>
  )
}

/** Remboursement total ou partiel d'un encaissement, avec motif */
export function RefundPaymentDialog({ payment, onClose }: { payment: PaymentRow; onClose: () => void }) {
  const { t } = useTranslation('admin')
  const remaining = payment.amount - payment.refunded
  const [amount, setAmount] = useState(String(remaining))
  const value = Number(amount)
  const invalid = !(value > 0 && value <= remaining)
  const mutation = useAdminMutation(refundPayment, { success: t('payments.refund.done'), onSuccess: onClose })

  return (
    <ReasonDialog
      open
      onClose={onClose}
      onConfirm={(reason) => mutation.mutate({ id: payment.id, amount: value, reason })}
      title={t('payments.refund.title')}
      confirmLabel={t('payments.refund.confirm')}
      tone="danger"
      loading={mutation.isPending}
      disabled={invalid}
      extra={
        <Field
          label={t('payments.refund.amount')}
          required
          hint={t('payments.refund.hint', { remaining: formatAmount(remaining), paid: formatAmount(payment.amount) })}
          error={amount && invalid ? t('payments.refund.invalid') : undefined}
        >
          {(a11y) => <NumberInput {...a11y} min={1} max={remaining} value={amount} onChange={(e) => setAmount(e.target.value)} />}
        </Field>
      }
    >
      {t('payments.refund.body', { payer: payment.payerName, object: payment.objectLabel })}
    </ReasonDialog>
  )
}
