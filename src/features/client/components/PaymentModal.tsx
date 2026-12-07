import { faCreditCard } from '@fortawesome/free-regular-svg-icons'
import { faCircleCheck, faLock, faMobileScreenButton } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { TextField } from '@/components/forms/inputs'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'
import { Spinner } from '@/components/ui/Spinner'
import type { PaymentMethod } from '@/domain/types'
import { cn } from '@/lib/cn'
import { formatAmount } from '@/lib/format'
import { USE_MOCKS } from '@/lib/env'
import type { PaymentDetails } from '../services/rentals'
import { AmountRows, type AmountRow } from './AmountRows'

type Props = {
  open: boolean
  /** Doit être stable (useCallback) : la modale partagée relance son effet de focus quand il change */
  onClose: () => void
  title: string
  description?: string
  rows: AmountRow[]
  total: number
  defaultPhone?: string
  onPay: (details: PaymentDetails) => Promise<unknown>
}

// Paiement FlexPay (simulé en démo) : Mobile Money ou carte bancaire
export function PaymentModal({ open, onClose, title, description, ...flow }: Props) {
  return (
    <Modal open={open} onClose={onClose} title={title} description={description}>
      <PaymentFlow {...flow} onClose={onClose} />
    </Modal>
  )
}

const digits = (s: string) => s.replace(/\D/g, '')
// Numéros béninois : 8 chiffres, ou 10 chiffres commençant par 01 ; indicatif +229 facultatif
const validPhone = (s: string) => /^(229)?(01)?\d{8}$/.test(digits(s))

function PaymentFlow({ rows, total, defaultPhone = '', onPay, onClose }: Omit<Props, 'open' | 'title' | 'description'>) {
  const { t } = useTranslation('client')
  const [method, setMethod] = useState<PaymentMethod>('mobileMoney')
  const [phone, setPhone] = useState(defaultPhone)
  const [card, setCard] = useState({ number: '', expiry: '', cvc: '', name: '' })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [step, setStep] = useState<'form' | 'processing' | 'success'>('form')
  const [failed, setFailed] = useState(false)

  const validate = () => {
    const e: Record<string, string> = {}
    if (method === 'mobileMoney') {
      if (!validPhone(phone)) e.phone = t('payment.errors.phone')
    } else {
      if (digits(card.number).length !== 16) e.number = t('payment.errors.cardNumber')
      const m = /^(\d{2})\s*\/\s*(\d{2})$/.exec(card.expiry)
      const now = new Date()
      const expired = m && (2000 + Number(m[2]) < now.getFullYear() || (2000 + Number(m[2]) === now.getFullYear() && Number(m[1]) < now.getMonth() + 1))
      if (!m || Number(m[1]) < 1 || Number(m[1]) > 12 || expired) e.expiry = t('payment.errors.expiry')
      if (!/^\d{3}$/.test(card.cvc)) e.cvc = t('payment.errors.cvc')
      if (!card.name.trim()) e.name = t('payment.errors.cardName')
    }
    setErrors(e)
    return Object.keys(e).length === 0
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!validate()) return
    setFailed(false)
    setStep('processing')
    try {
      await onPay(method === 'mobileMoney' ? { method, phone: phone.trim() } : { method, cardLast4: digits(card.number).slice(-4) })
      setStep('success')
    } catch {
      setFailed(true)
      setStep('form')
    }
  }

  if (step === 'processing') {
    return (
      <div role="status" className="flex flex-col items-center py-8 text-center">
        <Spinner className="text-3xl text-brand-500" />
        <p className="mt-4 font-semibold text-navy-700">{t(method === 'mobileMoney' ? 'payment.processingMobile' : 'payment.processingCard')}</p>
        <p className="mt-1 text-sm text-navy-400">{t('payment.processingHint')}</p>
      </div>
    )
  }

  if (step === 'success') {
    return (
      <div role="status" className="flex flex-col items-center py-6 text-center">
        <span className="grid size-14 place-items-center rounded-full bg-emerald-50 text-2xl text-emerald-600">
          <FontAwesomeIcon icon={faCircleCheck} />
        </span>
        <p className="mt-4 font-display text-lg font-bold text-navy-700">{t('payment.successTitle')}</p>
        <p className="mt-1 text-sm text-navy-500">{t('payment.successBody', { amount: formatAmount(total) })}</p>
        <Button className="mt-6" onClick={onClose}>
          {t('common:actions.close')}
        </Button>
      </div>
    )
  }

  const methods = [
    { key: 'mobileMoney' as const, icon: faMobileScreenButton },
    { key: 'card' as const, icon: faCreditCard },
  ]

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      <AmountRows rows={[...rows, { label: t('common:domain.total'), amount: total, strong: true }]} className="rounded-2xl bg-surface p-4" />

      {failed && <Alert tone="danger" title={t('payment.failed')} />}

      <fieldset>
        <legend className="mb-2 text-sm font-semibold text-navy-700">{t('payment.method')}</legend>
        <div className="grid grid-cols-2 gap-2">
          {methods.map((m) => (
            <label
              key={m.key}
              className={cn(
                'flex cursor-pointer items-center gap-3 rounded-xl p-3 text-sm font-semibold ring-1 ring-inset transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-turquoise-500',
                method === m.key ? 'bg-navy-700 text-white ring-navy-700' : 'bg-white text-navy-700 ring-navy-100 hover:bg-navy-50',
              )}
            >
              <input type="radio" name="method" value={m.key} checked={method === m.key} onChange={() => setMethod(m.key)} className="sr-only" />
              <FontAwesomeIcon icon={m.icon} />
              {t(`common:domain.paymentMethods.${m.key}`)}
            </label>
          ))}
        </div>
      </fieldset>

      {method === 'mobileMoney' ? (
        <TextField
          label={t('payment.phone')}
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder="+229 01 97 00 00 00"
          hint={t('payment.phoneHint')}
          error={errors.phone}
          required
        />
      ) : (
        <div className="grid grid-cols-2 gap-3">
          <div className="col-span-2">
            <TextField
              label={t('payment.cardNumber')}
              inputMode="numeric"
              autoComplete="cc-number"
              value={card.number}
              onChange={(e) => setCard({ ...card, number: e.target.value.replace(/[^\d ]/g, '').slice(0, 19) })}
              placeholder="4242 4242 4242 4242"
              error={errors.number}
              required
            />
          </div>
          <TextField
            label={t('payment.expiry')}
            inputMode="numeric"
            autoComplete="cc-exp"
            placeholder={t('payment.expiryPlaceholder')}
            value={card.expiry}
            onChange={(e) => setCard({ ...card, expiry: e.target.value.slice(0, 5) })}
            error={errors.expiry}
            required
          />
          <TextField
            label={t('payment.cvc')}
            inputMode="numeric"
            autoComplete="cc-csc"
            placeholder="123"
            value={card.cvc}
            onChange={(e) => setCard({ ...card, cvc: digits(e.target.value).slice(0, 3) })}
            error={errors.cvc}
            required
          />
          <div className="col-span-2">
            <TextField
              label={t('payment.cardName')}
              autoComplete="cc-name"
              value={card.name}
              onChange={(e) => setCard({ ...card, name: e.target.value })}
              error={errors.name}
              required
            />
          </div>
        </div>
      )}

      {USE_MOCKS && <p className="text-xs text-navy-400">{t('payment.demoHint')}</p>}

      <div className="flex flex-col-reverse gap-2 border-t border-navy-50 pt-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="flex items-center gap-2 text-xs text-navy-400">
          <FontAwesomeIcon icon={faLock} />
          {t('payment.secured')}
        </p>
        <Button type="submit" size="lg" className="w-full sm:w-auto">
          {t('payment.pay', { amount: formatAmount(total) })}
        </Button>
      </div>
    </form>
  )
}
