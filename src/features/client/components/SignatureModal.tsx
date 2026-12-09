import { faCircleCheck, faFileSignature } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Checkbox, TextField } from '@/components/forms/inputs'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { DescriptionList } from '@/components/ui/DescriptionList'
import { Modal } from '@/components/ui/Modal'
import type { Lease, LeaseAmendment } from '@/domain/types'
import { USE_MOCKS } from '@/lib/env'
import { formatAmount, formatDate } from '@/lib/format'
import { DEMO_SIGNATURE_CODE } from '../mocks'
import { errorCode } from '../services/notify'

type Props = {
  lease: Lease | null
  /** Avenant à signer (à défaut, c'est le contrat lui-même) */
  amendment?: LeaseAmendment | null
  /** Doit être stable (useCallback) */
  onClose: () => void
  onRequestCode: () => Promise<unknown>
  onSign: (code: string) => Promise<unknown>
}

// Signature électronique d'un contrat ou d'un avenant par code à usage unique (CDC §12.4)
export function SignatureModal({ lease, amendment, onClose, onRequestCode, onSign }: Props) {
  const { t } = useTranslation('client')
  return (
    <Modal open={Boolean(lease)} onClose={onClose} title={amendment ? t('signature.amendmentTitle') : t('signature.title')} description={amendment ? `${amendment.number} · ${lease?.number}` : lease?.number}>
      {lease && <SignatureFlow lease={lease} amendment={amendment} onClose={onClose} onRequestCode={onRequestCode} onSign={onSign} />}
    </Modal>
  )
}

/** Lignes récapitulatives d'un avenant : nature, date d'effet, nouvelles valeurs */
export function amendmentItems(a: LeaseAmendment, t: (key: string, options?: Record<string, unknown>) => string) {
  const items = [
    { label: t('rentals.amendments.kind'), value: t(`rentals.amendments.kinds.${a.kind}`) },
    { label: t('rentals.amendments.effectiveDate'), value: formatDate(a.effectiveDate) },
  ]
  if (a.changes.rent !== undefined) items.push({ label: t('rentals.amendments.newRent'), value: formatAmount(a.changes.rent) })
  if (a.changes.charges !== undefined) items.push({ label: t('rentals.amendments.newCharges'), value: formatAmount(a.changes.charges) })
  if (a.changes.endDate) items.push({ label: t('rentals.amendments.newEndDate'), value: formatDate(a.changes.endDate) })
  return items
}

function SignatureFlow({ lease, amendment, onClose, onRequestCode, onSign }: Props & { lease: Lease }) {
  const { t } = useTranslation('client')
  const [step, setStep] = useState<'review' | 'code' | 'done'>('review')
  const [accepted, setAccepted] = useState(false)
  const [code, setCode] = useState('')
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)

  const sendCode = async () => {
    setBusy(true)
    setError(undefined)
    try {
      await onRequestCode()
      setStep('code')
    } catch {
      setError(t('errors.generic'))
    } finally {
      setBusy(false)
    }
  }

  const sign = async (e: FormEvent) => {
    e.preventDefault()
    if (!/^\d{6}$/.test(code)) return setError(t('signature.errors.format'))
    setBusy(true)
    setError(undefined)
    try {
      await onSign(code)
      setStep('done')
    } catch (err) {
      setError(errorCode(err) === 'invalidCode' ? t('signature.errors.invalid') : t('errors.generic'))
    } finally {
      setBusy(false)
    }
  }

  if (step === 'done') {
    return (
      <div role="status" className="flex flex-col items-center py-6 text-center">
        <span className="grid size-14 place-items-center rounded-full bg-emerald-50 text-2xl text-emerald-600">
          <FontAwesomeIcon icon={faCircleCheck} />
        </span>
        <p className="mt-4 font-display text-lg font-bold text-navy-700">{amendment ? t('signature.amendmentDoneTitle') : t('signature.doneTitle')}</p>
        <p className="mt-1 text-sm text-navy-500">{amendment ? t('signature.amendmentDoneBody') : t('signature.doneBody')}</p>
        <Button className="mt-6" onClick={onClose}>
          {t('common:actions.close')}
        </Button>
      </div>
    )
  }

  if (step === 'code') {
    return (
      <form onSubmit={sign} noValidate className="space-y-4">
        <p className="text-sm text-navy-500">{t('signature.codeSent')}</p>
        <TextField
          label={t('signature.code')}
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          className="text-center font-display text-2xl tracking-[0.5em]"
          error={error}
          hint={USE_MOCKS ? t('signature.demoHint', { code: DEMO_SIGNATURE_CODE }) : undefined}
          autoFocus
          required
        />
        <div className="flex flex-col-reverse gap-2 border-t border-navy-50 pt-4 sm:flex-row sm:justify-between">
          <Button variant="ghost" onClick={sendCode} disabled={busy}>
            {t('signature.resend')}
          </Button>
          <Button type="submit" icon={faFileSignature} loading={busy} disabled={code.length !== 6}>
            {amendment ? t('signature.signAmendment') : t('signature.sign')}
          </Button>
        </div>
      </form>
    )
  }

  return (
    <div className="space-y-5">
      {amendment ? (
        <>
          <p className="text-sm text-navy-600">{amendment.description}</p>
          <DescriptionList items={amendmentItems(amendment, t)} />
        </>
      ) : (
        <DescriptionList
          items={[
            { label: t('rentals.property'), value: lease.listingTitle },
            { label: t('rentals.landlord'), value: lease.landlordName },
            { label: t('rentals.period'), value: `${formatDate(lease.startDate)} – ${formatDate(lease.endDate)}` },
            { label: t('rentals.monthly'), value: formatAmount(lease.rent + lease.charges) },
          ]}
        />
      )}
      <Checkbox checked={accepted} onChange={(e) => setAccepted(e.target.checked)} label={amendment ? t('signature.acceptAmendment') : t('signature.accept')} description={t('signature.acceptHint')} />
      {error && <Alert tone="danger" title={error} />}
      <div className="flex flex-col-reverse gap-2 border-t border-navy-50 pt-4 sm:flex-row sm:justify-end">
        <Button variant="outline" onClick={onClose}>
          {t('common:actions.cancel')}
        </Button>
        <Button onClick={sendCode} disabled={!accepted} loading={busy}>
          {t('signature.sendCode')}
        </Button>
      </div>
    </div>
  )
}
