import type { IconDefinition } from '@fortawesome/fontawesome-svg-core'
import { faBuilding, faCoins, faFloppyDisk, faHeadset, faHouse, faImages, faLifeRing, faLock, faRotateLeft, faTicket, faWallet } from '@fortawesome/free-solid-svg-icons'
import { faCalendarCheck } from '@fortawesome/free-regular-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useQuery } from '@tanstack/react-query'
import { useCallback, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useCurrentUser } from '@/auth/AuthProvider'
import { TextField } from '@/components/forms/inputs'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { Card, CardBody } from '@/components/ui/Card'
import { PageHeader } from '@/components/ui/PageHeader'
import { QueryState } from '@/components/ui/QueryState'
import { formatAmount } from '@/lib/format'
import { AmountField, useAmountLabel } from '../components/settings/AmountField'
import { BoolField, EnumField, ListField, NumberField, NumberListField, ValidityContext } from '../components/settings/fields'
import { SupportHoursField } from '../components/settings/SupportHoursField'
import { TiersField } from '../components/settings/TiersField'
import { ADMIN_QK, useAdminMutation, useCan } from '../hooks'
import {
  changedGroups,
  cloneSettings,
  DEFAULT_API_SETTINGS,
  fetchSettings,
  saveSettings,
  sortTiers,
  type Settings,
  type SettingsGroup,
  type SettingsResponse,
} from '../services/settings'

// Paramètres de la plateforme (CDC §6, §10, §17) : chaque section édite directement un ou deux groupes de l'API.
// Les règles financières (moneyGroups) ne sont modifiables que par un super-administrateur.

type SectionKey = 'fees' | 'booking' | 'partners' | 'tickets' | 'payouts' | 'claims' | 'support' | 'rentals' | 'media'

const SECTIONS: { key: SectionKey; icon: IconDefinition; groups: SettingsGroup[] }[] = [
  { key: 'fees', icon: faCoins, groups: ['fees', 'booking'] },
  { key: 'booking', icon: faCalendarCheck, groups: ['booking'] },
  { key: 'partners', icon: faBuilding, groups: ['partners'] },
  { key: 'tickets', icon: faTicket, groups: ['tickets'] },
  { key: 'payouts', icon: faWallet, groups: ['payments', 'payouts'] },
  { key: 'claims', icon: faLifeRing, groups: ['claims'] },
  { key: 'support', icon: faHeadset, groups: ['support'] },
  { key: 'rentals', icon: faHouse, groups: ['rentals'] },
  { key: 'media', icon: faImages, groups: ['media'] },
]

const MB = 1024 * 1024

export function SettingsPage() {
  const { t } = useTranslation('admin')
  const query = useQuery({ queryKey: [ADMIN_QK, 'settings'], queryFn: fetchSettings })
  return (
    <>
      <PageHeader title={t('settings.title')} subtitle={t('settings.subtitle')} />
      <QueryState query={query}>{(data) => <SettingsForm initial={data} />}</QueryState>
    </>
  )
}

function SettingsForm({ initial }: { initial: SettingsResponse }) {
  const { t } = useTranslation('admin')
  const can = useCan()
  const user = useCurrentUser()
  const readOnly = !can('referential', 'manage')
  const superAdmin = user.adminRole === 'superAdmin'
  const moneyGroups = initial.moneyGroups
  const [form, setForm] = useState<Settings>(() => cloneSettings(initial.settings))
  const [reason, setReason] = useState('')
  const [invalid, setInvalid] = useState<Set<string>>(() => new Set())
  const reportValidity = useCallback((id: string, isInvalid: boolean) => {
    setInvalid((prev) => {
      if (prev.has(id) === isInvalid) return prev
      const next = new Set(prev)
      if (isInvalid) next.add(id)
      else next.delete(id)
      return next
    })
  }, [])

  const changed = useMemo(() => changedGroups(form, initial.settings), [form, initial.settings])
  const changedKeys = Object.keys(changed) as SettingsGroup[]
  const dirty = changedKeys.length > 0
  const structuralErrors = form.booking.clientCancellationTiers.length === 0 || form.support.days.length === 0 || form.support.open >= form.support.close
  const canSave = dirty && invalid.size === 0 && !structuralErrors
  const isMoney = (g: SettingsGroup) => moneyGroups.includes(g)
  const canEditGroup = (g: SettingsGroup) => !readOnly && (superAdmin || !isMoney(g))

  const save = useAdminMutation((input: { settings: Partial<Settings>; reason?: string }, actor) => saveSettings(input, actor), {
    success: t('settings.saved'),
    onSuccess: (saved) => {
      setForm(cloneSettings(saved.settings))
      setReason('')
    },
  })

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (canSave) save.mutate({ settings: changed, reason: reason.trim() || undefined })
  }

  const setGroup = <G extends SettingsGroup>(g: G, patch: Partial<Settings[G]>) => setForm((f) => ({ ...f, [g]: { ...f[g], ...patch } }))

  /** Valeurs par défaut, limitées aux groupes que l'administrateur peut modifier */
  const restoreDefaults = () =>
    setForm((f) => {
      const next = cloneSettings(f)
      for (const g of Object.keys(DEFAULT_API_SETTINGS) as SettingsGroup[]) {
        if (canEditGroup(g)) (next as Record<string, unknown>)[g] = cloneSettings(DEFAULT_API_SETTINGS)[g]
      }
      return next
    })

  const groupLabel = (g: SettingsGroup) => t(`settings.groups.${g}`)

  return (
    <ValidityContext.Provider value={reportValidity}>
      <form onSubmit={onSubmit} noValidate>
        <div className="mb-6 space-y-3">
          <Alert tone="info">{t('settings.demoNotice')}</Alert>
          {readOnly && <Alert tone="warning">{t('common:states.readOnly')}</Alert>}
          {!readOnly && !superAdmin && <Alert tone="warning">{t('settings.moneyNotice', { groups: moneyGroups.map(groupLabel).join(', ') })}</Alert>}
        </div>

        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          {SECTIONS.map((section) => {
            const money = section.groups.some(isMoney)
            const disabled = section.groups.some((g) => !canEditGroup(g))
            return (
              <Card key={section.key} className={section.key === 'booking' || section.key === 'claims' || section.key === 'support' ? 'xl:col-span-2' : undefined}>
                <CardBody>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h2 className="flex items-center gap-2 font-display text-lg font-bold text-navy-700">
                        <FontAwesomeIcon icon={section.icon} className="text-base text-brand-500" />
                        {t(`settings.sections.${section.key}.title`)}
                      </h2>
                      <p className="mt-1 text-sm text-navy-400">{t(`settings.sections.${section.key}.subtitle`)}</p>
                    </div>
                    {money && (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800 ring-1 ring-amber-200 ring-inset" title={t('settings.moneyLocked')}>
                        <FontAwesomeIcon icon={faLock} className="text-[0.65rem]" />
                        {t('settings.moneyBadge')}
                      </span>
                    )}
                  </div>
                  <div className="mt-5">
                    <Section section={section.key} form={form} setGroup={setGroup} disabled={disabled} />
                  </div>
                </CardBody>
              </Card>
            )
          })}
        </div>

        <Summary form={form} />

        {!readOnly && (
          <div className="sticky bottom-0 z-10 mt-6 -mx-4 border-t border-navy-100 bg-white/95 px-4 py-4 backdrop-blur sm:mx-0 sm:rounded-3xl sm:border sm:px-5 sm:shadow-card">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-end">
              <div className="min-w-0 flex-1">
                <TextField
                  label={t('settings.reason')}
                  hint={dirty ? t('settings.changedGroups', { groups: changedKeys.map(groupLabel).join(', ') }) : t('settings.reasonHint')}
                  value={reason}
                  maxLength={500}
                  placeholder={t('common.reasonPlaceholder')}
                  onChange={(e) => setReason(e.target.value)}
                />
              </div>
              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <Button variant="ghost" icon={faRotateLeft} onClick={restoreDefaults} disabled={save.isPending}>
                  {t('settings.restoreDefaults')}
                </Button>
                <Button variant="outline" onClick={() => setForm(cloneSettings(initial.settings))} disabled={!dirty || save.isPending}>
                  {t('common:actions.cancel')}
                </Button>
                <Button type="submit" icon={faFloppyDisk} loading={save.isPending} disabled={!canSave}>
                  {t('common:actions.save')}
                </Button>
              </div>
            </div>
            {dirty && invalid.size > 0 && <p className="mt-2 text-sm text-red-600">{t('settings.errors.fixFirst')}</p>}
          </div>
        )}
      </form>
    </ValidityContext.Provider>
  )
}

type SectionProps = {
  section: SectionKey
  form: Settings
  setGroup: <G extends SettingsGroup>(g: G, patch: Partial<Settings[G]>) => void
  disabled: boolean
}

function Section({ section, form, setGroup, disabled }: SectionProps) {
  const { t } = useTranslation('admin')
  const f = (key: string) => t(`settings.fields.${key}.label`)
  const h = (key: string) => t(`settings.fields.${key}.hint`, { defaultValue: '' }) || undefined
  const u = (unit: string) => t(`settings.units.${unit}`)

  switch (section) {
    case 'fees':
      return (
        <div className="grid gap-4">
          <AmountField label={f('fees.stay')} hint={h('fees.stay')} value={form.fees.stay} disabled={disabled} onChange={(stay) => setGroup('fees', { stay })} types={['percentOfStay', 'percentOfTotal', 'fixed', 'none']} />
          <AmountField label={f('fees.ticket')} hint={h('fees.ticket')} value={form.fees.ticket} disabled={disabled} onChange={(ticket) => setGroup('fees', { ticket })} types={['percentOfStay', 'percentOfTotal', 'fixed', 'none']} />
          <AmountField label={f('fees.rent')} hint={h('fees.rent')} value={form.fees.rent} disabled={disabled} onChange={(rent) => setGroup('fees', { rent })} types={['percentOfStay', 'percentOfTotal', 'fixed', 'none']} />
          <AmountField label={f('booking.partnerPenalty')} hint={h('booking.partnerPenalty')} value={form.booking.partnerPenalty} disabled={disabled} onChange={(partnerPenalty) => setGroup('booking', { partnerPenalty })} />
        </div>
      )
    case 'booking':
      return (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <NumberField label={f('booking.clientChangeUntilHours')} hint={h('booking.clientChangeUntilHours')} unit={u('hours')} value={form.booking.clientChangeUntilHours} integer disabled={disabled} onChange={(clientChangeUntilHours) => setGroup('booking', { clientChangeUntilHours })} />
            <NumberField label={f('booking.partnerCancelUntilHours')} hint={h('booking.partnerCancelUntilHours')} unit={u('hours')} value={form.booking.partnerCancelUntilHours} integer disabled={disabled} onChange={(partnerCancelUntilHours) => setGroup('booking', { partnerCancelUntilHours })} />
          </div>
          <TiersField value={form.booking.clientCancellationTiers} disabled={disabled} onChange={(clientCancellationTiers) => setGroup('booking', { clientCancellationTiers })} />
          <div className="grid gap-3 sm:grid-cols-2">
            <BoolField label={f('booking.clientRefundServiceFee')} hint={h('booking.clientRefundServiceFee')} value={form.booking.clientRefundServiceFee} disabled={disabled} onChange={(clientRefundServiceFee) => setGroup('booking', { clientRefundServiceFee })} />
            <BoolField label={f('booking.partnerCancelRefundsServiceFee')} hint={h('booking.partnerCancelRefundsServiceFee')} value={form.booking.partnerCancelRefundsServiceFee} disabled={disabled} onChange={(partnerCancelRefundsServiceFee) => setGroup('booking', { partnerCancelRefundsServiceFee })} />
          </div>
        </div>
      )
    case 'partners':
      return (
        <div className="grid gap-4 sm:grid-cols-2">
          <NumberField label={f('partners.cancellationTolerance')} hint={h('partners.cancellationTolerance')} unit={u('count')} value={form.partners.cancellationTolerance} integer max={100} disabled={disabled} onChange={(cancellationTolerance) => setGroup('partners', { cancellationTolerance })} />
          <NumberField label={f('partners.cancellationWindowMonths')} hint={h('partners.cancellationWindowMonths')} unit={u('months')} value={form.partners.cancellationWindowMonths} integer min={1} max={60} disabled={disabled} onChange={(cancellationWindowMonths) => setGroup('partners', { cancellationWindowMonths })} />
          <EnumField
            label={f('partners.toleranceAction')}
            hint={h('partners.toleranceAction')}
            value={form.partners.toleranceAction}
            disabled={disabled}
            options={[
              { value: 'block', label: t('settings.toleranceActions.block') },
              { value: 'warn', label: t('settings.toleranceActions.warn') },
            ]}
            onChange={(toleranceAction) => setGroup('partners', { toleranceAction })}
          />
          <BoolField label={f('partners.countEventCancellations')} hint={h('partners.countEventCancellations')} value={form.partners.countEventCancellations} disabled={disabled} onChange={(countEventCancellations) => setGroup('partners', { countEventCancellations })} />
        </div>
      )
    case 'tickets':
      return (
        <div className="grid gap-4">
          <BoolField label={f('tickets.clientCanCancel')} hint={h('tickets.clientCanCancel')} value={form.tickets.clientCancelUntilHours !== null} disabled={disabled} onChange={(on) => setGroup('tickets', { clientCancelUntilHours: on ? 72 : null })} />
          {form.tickets.clientCancelUntilHours !== null && (
            <NumberField label={f('tickets.clientCancelUntilHours')} hint={h('tickets.clientCancelUntilHours')} unit={u('hours')} value={form.tickets.clientCancelUntilHours} integer disabled={disabled} onChange={(clientCancelUntilHours) => setGroup('tickets', { clientCancelUntilHours })} />
          )}
          <BoolField label={f('tickets.clientRefundServiceFee')} hint={h('tickets.clientRefundServiceFee')} value={form.tickets.clientRefundServiceFee} disabled={disabled} onChange={(clientRefundServiceFee) => setGroup('tickets', { clientRefundServiceFee })} />
        </div>
      )
    case 'payouts':
      return (
        <div className="grid gap-4 sm:grid-cols-2">
          <NumberField label={f('payouts.approvalThreshold')} hint={h('payouts.approvalThreshold')} unit={u('amount')} value={form.payouts.approvalThreshold} integer step={100_000} disabled={disabled} onChange={(approvalThreshold) => setGroup('payouts', { approvalThreshold })} />
          <NumberField label={f('payments.pendingExpiryMinutes')} hint={h('payments.pendingExpiryMinutes')} unit={u('minutes')} value={form.payments.pendingExpiryMinutes} integer min={5} max={24 * 60} disabled={disabled} onChange={(pendingExpiryMinutes) => setGroup('payments', { pendingExpiryMinutes })} />
          <NumberField label={f('payouts.delayHoursAfterArrival')} hint={h('payouts.delayHoursAfterArrival')} unit={u('hours')} value={form.payouts.delayHoursAfterArrival} integer disabled={disabled} onChange={(delayHoursAfterArrival) => setGroup('payouts', { delayHoursAfterArrival })} />
          <NumberField label={f('payouts.delayHoursAfterEvent')} hint={h('payouts.delayHoursAfterEvent')} unit={u('hours')} value={form.payouts.delayHoursAfterEvent} integer disabled={disabled} onChange={(delayHoursAfterEvent) => setGroup('payouts', { delayHoursAfterEvent })} />
          <NumberField label={f('payouts.delayHoursAfterRent')} hint={h('payouts.delayHoursAfterRent')} unit={u('hours')} value={form.payouts.delayHoursAfterRent} integer disabled={disabled} onChange={(delayHoursAfterRent) => setGroup('payouts', { delayHoursAfterRent })} />
        </div>
      )
    case 'claims': {
      const a = form.claims.attachments
      const setA = (patch: Partial<typeof a>) => setGroup('claims', { attachments: { ...a, ...patch } })
      return (
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <NumberField label={f('claims.firstResponseHours')} hint={h('claims.firstResponseHours')} unit={u('hours')} value={form.claims.firstResponseHours} integer disabled={disabled} onChange={(firstResponseHours) => setGroup('claims', { firstResponseHours })} />
            <BoolField label={f('claims.businessHoursOnly')} hint={h('claims.businessHoursOnly')} value={form.claims.businessHoursOnly} disabled={disabled} onChange={(businessHoursOnly) => setGroup('claims', { businessHoursOnly })} />
          </div>
          <Group title={t('settings.fields.claims.attachments.label')}>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <ListField label={f('claims.attachments.photoTypes')} hint={h('claims.attachments.photoTypes')} value={a.photoTypes} minItems={1} disabled={disabled} onChange={(photoTypes) => setA({ photoTypes })} />
              <NumberField label={f('claims.attachments.photoMaxBytes')} unit={u('mb')} value={a.photoMaxBytes} scale={MB} min={MB} disabled={disabled} onChange={(photoMaxBytes) => setA({ photoMaxBytes: Math.round(photoMaxBytes) })} />
              <NumberField label={f('claims.attachments.maxPerMessage')} hint={h('claims.attachments.maxPerMessage')} unit={u('count')} value={a.maxPerMessage} integer min={1} max={20} disabled={disabled} onChange={(maxPerMessage) => setA({ maxPerMessage })} />
              <ListField label={f('claims.attachments.videoTypes')} hint={h('claims.attachments.videoTypes')} value={a.videoTypes} disabled={disabled} onChange={(videoTypes) => setA({ videoTypes })} />
              <NumberField label={f('claims.attachments.videoMaxBytes')} unit={u('mb')} value={a.videoMaxBytes} scale={MB} min={MB} disabled={disabled} onChange={(videoMaxBytes) => setA({ videoMaxBytes: Math.round(videoMaxBytes) })} />
              <NumberField label={f('claims.attachments.videoMaxSeconds')} unit={u('seconds')} value={a.videoMaxSeconds} integer min={1} disabled={disabled} onChange={(videoMaxSeconds) => setA({ videoMaxSeconds })} />
              <ListField label={f('claims.attachments.documentTypes')} hint={h('claims.attachments.documentTypes')} value={a.documentTypes} minItems={1} disabled={disabled} onChange={(documentTypes) => setA({ documentTypes })} />
              <NumberField label={f('claims.attachments.documentMaxBytes')} unit={u('mb')} value={a.documentMaxBytes} scale={MB} min={MB} disabled={disabled} onChange={(documentMaxBytes) => setA({ documentMaxBytes: Math.round(documentMaxBytes) })} />
            </div>
          </Group>
        </div>
      )
    }
    case 'support':
      return <SupportHoursField value={form.support} disabled={disabled} onChange={(support) => setGroup('support', support)} />
    case 'rentals':
      return (
        <div className="grid gap-4 sm:grid-cols-2">
          <NumberField label={f('rentals.signatureCodeMinutes')} hint={h('rentals.signatureCodeMinutes')} unit={u('minutes')} value={form.rentals.signatureCodeMinutes} integer min={1} max={120} disabled={disabled} onChange={(signatureCodeMinutes) => setGroup('rentals', { signatureCodeMinutes })} />
          <NumberField label={f('rentals.signatureCodeAttempts')} hint={h('rentals.signatureCodeAttempts')} unit={u('count')} value={form.rentals.signatureCodeAttempts} integer min={1} max={20} disabled={disabled} onChange={(signatureCodeAttempts) => setGroup('rentals', { signatureCodeAttempts })} />
          <NumberField label={f('rentals.reminderDaysBefore')} hint={h('rentals.reminderDaysBefore')} unit={u('days')} value={form.rentals.reminderDaysBefore} integer max={60} disabled={disabled} onChange={(reminderDaysBefore) => setGroup('rentals', { reminderDaysBefore })} />
          <NumberListField label={f('rentals.reminderDaysAfter')} hint={h('rentals.reminderDaysAfter')} value={form.rentals.reminderDaysAfter} max={5} disabled={disabled} onChange={(reminderDaysAfter) => setGroup('rentals', { reminderDaysAfter })} />
          <BoolField label={f('rentals.reminderOnDueDate')} hint={h('rentals.reminderOnDueDate')} value={form.rentals.reminderOnDueDate} disabled={disabled} onChange={(reminderOnDueDate) => setGroup('rentals', { reminderOnDueDate })} />
        </div>
      )
    case 'media': {
      const m = form.media
      return (
        <div className="grid gap-4 sm:grid-cols-2">
          <ListField label={f('media.photoTypes')} hint={h('media.photoTypes')} value={m.photoTypes} minItems={1} disabled={disabled} onChange={(photoTypes) => setGroup('media', { photoTypes })} />
          <NumberField label={f('media.photoMaxBytes')} unit={u('mb')} value={m.photoMaxBytes} scale={MB} min={MB} disabled={disabled} onChange={(photoMaxBytes) => setGroup('media', { photoMaxBytes: Math.round(photoMaxBytes) })} />
          <NumberField label={f('media.photoMinWidth')} unit={u('px')} value={m.photoMinWidth} integer min={1} disabled={disabled} onChange={(photoMinWidth) => setGroup('media', { photoMinWidth })} />
          <NumberField label={f('media.photoMinHeight')} unit={u('px')} value={m.photoMinHeight} integer min={1} disabled={disabled} onChange={(photoMinHeight) => setGroup('media', { photoMinHeight })} />
          <ListField label={f('media.videoTypes')} hint={h('media.videoTypes')} value={m.videoTypes} disabled={disabled} onChange={(videoTypes) => setGroup('media', { videoTypes })} />
          <NumberField label={f('media.videoMaxBytes')} unit={u('mb')} value={m.videoMaxBytes} scale={MB} min={MB} disabled={disabled} onChange={(videoMaxBytes) => setGroup('media', { videoMaxBytes: Math.round(videoMaxBytes) })} />
          <ListField label={f('media.documentTypes')} hint={h('media.documentTypes')} value={m.documentTypes} minItems={1} disabled={disabled} onChange={(documentTypes) => setGroup('media', { documentTypes })} />
          <NumberField label={f('media.documentMaxBytes')} unit={u('mb')} value={m.documentMaxBytes} scale={MB} min={MB} disabled={disabled} onChange={(documentMaxBytes) => setGroup('media', { documentMaxBytes: Math.round(documentMaxBytes) })} />
          <NumberField label={f('media.minPhotosToSubmit')} hint={h('media.minPhotosToSubmit')} unit={u('count')} value={m.minPhotosToSubmit} integer max={50} disabled={disabled} onChange={(minPhotosToSubmit) => setGroup('media', { minPhotosToSubmit })} />
        </div>
      )
    }
  }
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="rounded-2xl p-4 ring-1 ring-navy-100/70 ring-inset">
      <p className="mb-3 text-sm font-semibold text-navy-700">{title}</p>
      {children}
    </div>
  )
}

/** Résumé lisible des règles en vigueur */
function Summary({ form }: { form: Settings }) {
  const { t } = useTranslation('admin')
  const amountLabel = useAmountLabel()
  const tiers = sortTiers(form.booking.clientCancellationTiers)
  const lastTier = tiers.at(-1)
  return (
    <Card className="mt-6">
      <CardBody>
        <h2 className="font-display text-lg font-bold text-navy-700">{t('settings.summaryTitle')}</h2>
        <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm text-navy-500">
          <li>{t('settings.summary.change', { hours: form.booking.clientChangeUntilHours })}</li>
          {tiers.map((tier) => (
            <li key={tier.hoursBefore}>
              {tier.penalty.type === 'none' ? t('settings.summary.tierFree', { hours: tier.hoursBefore }) : t('settings.summary.tierPenalty', { hours: tier.hoursBefore, penalty: amountLabel(tier.penalty) })}
            </li>
          ))}
          {lastTier && <li>{t('settings.summary.locked', { hours: lastTier.hoursBefore })}</li>}
          <li>{t('settings.summary.partner', { hours: form.booking.partnerCancelUntilHours, penalty: amountLabel(form.booking.partnerPenalty), tolerance: form.partners.cancellationTolerance, months: form.partners.cancellationWindowMonths })}</li>
          <li>{t('settings.summary.fees', { stay: amountLabel(form.fees.stay), ticket: amountLabel(form.fees.ticket), rent: amountLabel(form.fees.rent) })}</li>
          <li>{t('settings.summary.approval', { amount: formatAmount(form.payouts.approvalThreshold) })}</li>
          <li>{t('settings.summary.expiry', { minutes: form.payments.pendingExpiryMinutes })}</li>
          <li>{t('settings.summary.support', { open: form.support.open, close: form.support.close, days: form.support.days.map((d) => t(`settings.weekdaysShort.${d}`)).join(', ') })}</li>
        </ul>
      </CardBody>
    </Card>
  )
}
