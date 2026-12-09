import { faCircleCheck, faFileSignature } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useState, type FormEvent, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Checkbox, TextField } from '@/components/forms/inputs'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { DescriptionList } from '@/components/ui/DescriptionList'
import { Modal } from '@/components/ui/Modal'
import { USE_MOCKS } from '@/lib/env'
import { errorCode, errorMessage } from '../lib/errors'
import { DEMO_SIGNATURE_CODE } from '../mocks'

type Props = {
  open: boolean
  title: string
  description?: ReactNode
  /** Récapitulatif relu avant de demander le code */
  items: { label: string; value: ReactNode }[]
  onClose: () => void
  onRequestCode: () => Promise<unknown>
  onSign: (code: string) => Promise<unknown>
}

// Signature électronique par code à usage unique (même parcours que la signature d'un bail côté client — CDC §12.4) :
// relecture → envoi du code (SMS / e-mail) → saisie des 6 chiffres → confirmation.
export function SignatureCodeModal({ open, title, description, items, onClose, onRequestCode, onSign }: Props) {
  return (
    <Modal open={open} onClose={onClose} title={title} description={description}>
      {open && <SignatureFlow items={items} onClose={onClose} onRequestCode={onRequestCode} onSign={onSign} />}
    </Modal>
  )
}

function SignatureFlow({ items, onClose, onRequestCode, onSign }: Pick<Props, 'items' | 'onClose' | 'onRequestCode' | 'onSign'>) {
  const { t } = useTranslation('partner')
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
    } catch (err) {
      setError(errorMessage(t, err))
    } finally {
      setBusy(false)
    }
  }

  const sign = async (e: FormEvent) => {
    e.preventDefault()
    if (!/^\d{6}$/.test(code)) return setError(t('leases.signature.errors.format'))
    setBusy(true)
    setError(undefined)
    try {
      await onSign(code)
      setStep('done')
    } catch (err) {
      setError(errorCode(err) === 'invalidCode' ? t('leases.signature.errors.invalid') : errorMessage(t, err))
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
        <p className="mt-4 font-display text-lg font-bold text-navy-700">{t('leases.signature.doneTitle')}</p>
        <p className="mt-1 text-sm text-navy-500">{t('leases.signature.doneBody')}</p>
        <Button className="mt-6" onClick={onClose}>
          {t('common:actions.close')}
        </Button>
      </div>
    )
  }

  if (step === 'code') {
    return (
      <form onSubmit={sign} noValidate className="space-y-4">
        <p className="text-sm text-navy-500">{t('leases.signature.codeSent')}</p>
        <TextField
          label={t('leases.signature.code')}
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          className="text-center font-display text-2xl tracking-[0.5em]"
          error={error}
          hint={USE_MOCKS ? t('leases.signature.demoHint', { code: DEMO_SIGNATURE_CODE }) : undefined}
          autoFocus
          required
        />
        <div className="flex flex-col-reverse gap-2 border-t border-navy-50 pt-4 sm:flex-row sm:justify-between">
          <Button variant="ghost" onClick={sendCode} disabled={busy}>
            {t('leases.signature.resend')}
          </Button>
          <Button type="submit" icon={faFileSignature} loading={busy} disabled={code.length !== 6}>
            {t('leases.signature.sign')}
          </Button>
        </div>
      </form>
    )
  }

  return (
    <div className="space-y-5">
      <DescriptionList items={items} />
      <Checkbox checked={accepted} onChange={(e) => setAccepted(e.target.checked)} label={t('leases.signature.accept')} description={t('leases.signature.acceptHint')} />
      {error && <Alert tone="danger" title={error} />}
      <div className="flex flex-col-reverse gap-2 border-t border-navy-50 pt-4 sm:flex-row sm:justify-end">
        <Button variant="outline" onClick={onClose}>
          {t('common:actions.cancel')}
        </Button>
        <Button onClick={sendCode} disabled={!accepted} loading={busy}>
          {t('leases.signature.sendCode')}
        </Button>
      </div>
    </div>
  )
}
