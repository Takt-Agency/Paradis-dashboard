import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Field } from '@/components/forms/Field'
import { TextArea } from '@/components/forms/inputs'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import type { Claim } from '@/domain/types'
import { cn } from '@/lib/cn'
import { formatAmount } from '@/lib/format'
import { useAdminMutation } from '../../hooks'
import { closeClaim, forwardClaim, refundableFor, resolveClaim, type RefundMode } from '../../services/claims'
import { AdminModal, NumberInput, ReasonDialog } from '../Dialogs'

type Props = { claim: Claim; onClose: () => void }

const MODES: RefundMode[] = ['none', 'full', 'partial']

/** Résolution : réponse au client, geste commercial, remboursement aucun / total / partiel */
export function ResolveClaimDialog({ claim, onClose }: Props) {
  const { t } = useTranslation('admin')
  const refundable = refundableFor(claim)
  const [response, setResponse] = useState('')
  const [gesture, setGesture] = useState('')
  const [mode, setMode] = useState<RefundMode>('none')
  const [amount, setAmount] = useState('')
  const mutation = useAdminMutation(resolveClaim, { success: t('claims.resolve.done'), onSuccess: onClose })

  const value = Number(amount)
  const partialInvalid = mode === 'partial' && !(value > 0 && value <= (refundable?.max ?? 0))
  const refundAmount = mode === 'full' ? (refundable?.max ?? 0) : mode === 'partial' && !partialInvalid ? value : 0
  const valid = response.trim().length > 0 && !partialInvalid

  return (
    <AdminModal
      open
      onClose={onClose}
      title={t('claims.resolve.title')}
      description={t('claims.resolve.description', { number: claim.number })}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={mutation.isPending}>
            {t('common:actions.cancel')}
          </Button>
          <Button
            loading={mutation.isPending}
            disabled={!valid}
            onClick={() => mutation.mutate({ id: claim.id, response, gesture, refundMode: refundable ? mode : 'none', refundAmount: value })}
          >
            {t('claims.resolve.confirm')}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <TextArea label={t('claims.resolve.response')} required rows={4} value={response} onChange={(e) => setResponse(e.target.value)} placeholder={t('claims.resolve.responsePlaceholder')} />
        <TextArea label={t('claims.resolve.gesture')} rows={2} value={gesture} onChange={(e) => setGesture(e.target.value)} placeholder={t('claims.resolve.gesturePlaceholder')} />
        {refundable ? (
          <fieldset>
            <legend className="mb-1.5 text-sm font-semibold text-navy-700">{t('claims.resolve.refund')}</legend>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {MODES.map((m) => (
                <label
                  key={m}
                  className={cn('flex cursor-pointer items-center gap-2 rounded-xl px-3 py-2.5 text-sm ring-1 ring-navy-100', mode === m && 'bg-mist-blue ring-2 ring-turquoise-500')}
                >
                  <input type="radio" name="refund-mode" checked={mode === m} onChange={() => setMode(m)} className="accent-navy-700" />
                  {t(`claims.resolve.modes.${m}`)}
                </label>
              ))}
            </div>
            {mode === 'partial' && (
              <div className="mt-3">
                <Field
                  label={t('claims.resolve.amount')}
                  required
                  hint={t('claims.resolve.max', { amount: formatAmount(refundable.max) })}
                  error={amount && partialInvalid ? t('claims.resolve.amountInvalid') : undefined}
                >
                  {(a11y) => <NumberInput {...a11y} min={1} max={refundable.max} value={amount} onChange={(e) => setAmount(e.target.value)} />}
                </Field>
              </div>
            )}
            {refundAmount > 0 && (
              <Alert tone="warning" className="mt-3">
                {t('claims.resolve.effectRefund', { amount: formatAmount(refundAmount), reference: refundable.reference })}
              </Alert>
            )}
          </fieldset>
        ) : (
          <p className="text-sm text-navy-400">{t('claims.resolve.noRefundable')}</p>
        )}
        <p className="text-xs text-navy-400">{t('common.auditNotice')}</p>
      </div>
    </AdminModal>
  )
}

/** Clôture ou rejet avec motif */
export function CloseClaimDialog({ claim, reject, onClose }: Props & { reject: boolean }) {
  const { t } = useTranslation('admin')
  const mutation = useAdminMutation(closeClaim, { success: t(reject ? 'claims.reject.done' : 'claims.close.done'), onSuccess: onClose })
  const key = reject ? 'reject' : 'close'
  return (
    <ReasonDialog
      open
      onClose={onClose}
      onConfirm={(reason) => mutation.mutate({ id: claim.id, reason, reject })}
      title={t(`claims.${key}.title`)}
      confirmLabel={t(`claims.${key}.confirm`)}
      tone={reject ? 'danger' : 'primary'}
      loading={mutation.isPending}
      reasonLabel={t('claims.close.reasonLabel')}
    >
      {t(`claims.${key}.body`, { number: claim.number })}
    </ReasonDialog>
  )
}

/** Transmission au partenaire concerné, avec un message */
export function ForwardClaimDialog({ claim, onClose }: Props) {
  const { t } = useTranslation('admin')
  const mutation = useAdminMutation(forwardClaim, { success: t('claims.forward.done'), onSuccess: onClose })
  return (
    <ReasonDialog
      open
      onClose={onClose}
      onConfirm={(note) => mutation.mutate({ id: claim.id, note })}
      title={t('claims.forward.title')}
      confirmLabel={t('claims.forward.confirm')}
      loading={mutation.isPending}
      reasonLabel={t('claims.forward.note')}
      placeholder={t('claims.forward.placeholder')}
    >
      {t('claims.forward.body')}
    </ReasonDialog>
  )
}
