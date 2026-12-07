import { faClock, faCoins, faFloppyDisk, faGaugeHigh, faRotateLeft, faWallet } from '@fortawesome/free-solid-svg-icons'
import type { IconDefinition } from '@fortawesome/fontawesome-svg-core'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useQuery } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { TextField } from '@/components/forms/inputs'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { Card, CardBody } from '@/components/ui/Card'
import { PageHeader } from '@/components/ui/PageHeader'
import { QueryState } from '@/components/ui/QueryState'
import { formatAmount, formatNumber } from '@/lib/format'
import { ADMIN_QK, useAdminMutation, useCan } from '../hooks'
import { DEFAULT_SETTINGS } from '../mocks'
import { fetchSettings, saveSettings } from '../services/settings'
import type { PlatformSettings } from '../types'

type Key = keyof PlatformSettings
type Unit = 'hours' | 'percent' | 'count' | 'months' | 'amount' | 'minutes'
type Form = Record<Key, string>

const UNITS: Record<Key, Unit> = {
  clientFreeChangeHours: 'hours',
  cancellationLimitHours: 'hours',
  claimFirstResponseHours: 'hours',
  clientLatePenaltyRate: 'percent',
  partnerPenaltyRate: 'percent',
  partnerCancellationTolerance: 'count',
  partnerCancellationWindowMonths: 'months',
  serviceFeeStayRate: 'percent',
  serviceFeeTicketRate: 'percent',
  serviceFeeRentRate: 'percent',
  payoutApprovalThreshold: 'amount',
  pendingPaymentExpiryMinutes: 'minutes',
}

const SECTIONS: { key: string; icon: IconDefinition; fields: Key[] }[] = [
  { key: 'delays', icon: faClock, fields: ['clientFreeChangeHours', 'cancellationLimitHours', 'claimFirstResponseHours'] },
  { key: 'penalties', icon: faGaugeHigh, fields: ['clientLatePenaltyRate', 'partnerPenaltyRate', 'partnerCancellationTolerance', 'partnerCancellationWindowMonths'] },
  { key: 'fees', icon: faCoins, fields: ['serviceFeeStayRate', 'serviceFeeTicketRate', 'serviceFeeRentRate'] },
  { key: 'payments', icon: faWallet, fields: ['payoutApprovalThreshold', 'pendingPaymentExpiryMinutes'] },
]

const KEYS = Object.keys(UNITS) as Key[]

// Taux stockés en ratio (0.05), saisis en % (5)
const toForm = (s: PlatformSettings): Form =>
  Object.fromEntries(KEYS.map((k) => [k, String(UNITS[k] === 'percent' ? Math.round(s[k] * 10000) / 100 : s[k])])) as Form
const fromForm = (f: Form): PlatformSettings =>
  Object.fromEntries(KEYS.map((k) => [k, UNITS[k] === 'percent' ? Number(f[k]) / 100 : Number(f[k])])) as PlatformSettings

function validate(f: Form): Partial<Record<Key, string>> {
  const errors: Partial<Record<Key, string>> = {}
  KEYS.forEach((k) => {
    const v = Number(f[k])
    if (f[k].trim() === '' || Number.isNaN(v) || v < 0) errors[k] = 'invalid'
    else if (UNITS[k] === 'percent' && v > 100) errors[k] = 'percentMax'
    else if (['count', 'months', 'hours', 'minutes'].includes(UNITS[k]) && !Number.isInteger(v)) errors[k] = 'integer'
  })
  if (!errors.cancellationLimitHours && !errors.clientFreeChangeHours && Number(f.cancellationLimitHours) >= Number(f.clientFreeChangeHours))
    errors.cancellationLimitHours = 'limitOrder'
  return errors
}

// Paramètres de la plateforme (CDC §10, §17) — valeurs par défaut : domain/rules.ts
export function SettingsPage() {
  const { t } = useTranslation('admin')
  const query = useQuery({ queryKey: [ADMIN_QK, 'settings'], queryFn: fetchSettings })
  return (
    <>
      <PageHeader title={t('settings.title')} subtitle={t('settings.subtitle')} />
      <QueryState query={query}>{(settings) => <SettingsForm initial={settings} />}</QueryState>
    </>
  )
}

function SettingsForm({ initial }: { initial: PlatformSettings }) {
  const { t } = useTranslation('admin')
  const can = useCan()
  const readOnly = !can('roles', 'manage')
  const [form, setForm] = useState<Form>(() => toForm(initial))
  const [submitted, setSubmitted] = useState(false)
  const errors = validate(form)
  const hasErrors = Object.keys(errors).length > 0
  const dirty = JSON.stringify(fromForm(form)) !== JSON.stringify(fromForm(toForm(initial)))

  const save = useAdminMutation((values: PlatformSettings, actor) => saveSettings(values, actor), {
    success: t('settings.saved'),
    onSuccess: (saved) => {
      setForm(toForm(saved))
      setSubmitted(false)
    },
  })

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    setSubmitted(true)
    if (!hasErrors) save.mutate(fromForm(form))
  }

  const preview = fromForm(form)
  const unitHint = (k: Key) => t(`settings.units.${UNITS[k]}`)

  return (
    <form onSubmit={onSubmit} noValidate>
      <Alert tone="info" className="mb-6">
        {t('settings.demoNotice')}
      </Alert>
      {readOnly && (
        <Alert tone="warning" className="mb-6">
          {t('common:states.readOnly')}
        </Alert>
      )}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {SECTIONS.map((section) => (
          <Card key={section.key}>
            <CardBody>
              <h2 className="flex items-center gap-2 font-display text-lg font-bold text-navy-700">
                <FontAwesomeIcon icon={section.icon} className="text-base text-brand-500" />
                {t(`settings.sections.${section.key}.title`)}
              </h2>
              <p className="mt-1 text-sm text-navy-400">{t(`settings.sections.${section.key}.subtitle`)}</p>
              <div className="mt-5 grid gap-5 sm:grid-cols-2">
                {section.fields.map((k) => (
                  <TextField
                    key={k}
                    label={t(`settings.fields.${k}.label`)}
                    hint={`${t(`settings.fields.${k}.hint`)} (${unitHint(k)})`}
                    error={submitted && errors[k] ? t(`settings.errors.${errors[k]}`) : undefined}
                    type="number"
                    inputMode="decimal"
                    min={0}
                    step={UNITS[k] === 'percent' ? 0.1 : UNITS[k] === 'amount' ? 1000 : 1}
                    value={form[k]}
                    disabled={readOnly}
                    onChange={(e) => setForm((f) => ({ ...f, [k]: e.target.value }))}
                  />
                ))}
              </div>
            </CardBody>
          </Card>
        ))}
      </div>

      {/* Résumé lisible des règles en vigueur */}
      <Card className="mt-6">
        <CardBody>
          <h2 className="font-display text-lg font-bold text-navy-700">{t('settings.summaryTitle')}</h2>
          <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm text-navy-500">
            <li>{t('settings.summary.client', { free: preview.clientFreeChangeHours, limit: preview.cancellationLimitHours, rate: formatNumber(preview.clientLatePenaltyRate * 100) })}</li>
            <li>{t('settings.summary.partner', { tolerance: preview.partnerCancellationTolerance, months: preview.partnerCancellationWindowMonths, next: preview.partnerCancellationTolerance + 1 })}</li>
            <li>{t('settings.summary.approval', { amount: formatAmount(preview.payoutApprovalThreshold) })}</li>
            <li>{t('settings.summary.expiry', { minutes: preview.pendingPaymentExpiryMinutes })}</li>
          </ul>
        </CardBody>
      </Card>

      {!readOnly && (
        <div className="sticky bottom-0 z-10 mt-6 -mx-4 flex flex-col-reverse gap-2 border-t border-navy-100 bg-white/95 px-4 py-4 backdrop-blur sm:mx-0 sm:flex-row sm:justify-end sm:rounded-3xl sm:border sm:px-5 sm:shadow-card">
          <Button variant="ghost" icon={faRotateLeft} onClick={() => setForm(toForm(DEFAULT_SETTINGS))} disabled={save.isPending}>
            {t('settings.restoreDefaults')}
          </Button>
          <Button variant="outline" onClick={() => setForm(toForm(initial))} disabled={!dirty || save.isPending}>
            {t('common:actions.cancel')}
          </Button>
          <Button type="submit" icon={faFloppyDisk} loading={save.isPending} disabled={!dirty}>
            {t('common:actions.save')}
          </Button>
        </div>
      )}
    </form>
  )
}
