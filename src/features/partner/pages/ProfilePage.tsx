import { faBuildingColumns, faFloppyDisk, faKey, faMobileScreen } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { AUTH_QUERY_KEY } from '@/auth/AuthProvider'
import { SelectField, TextField } from '@/components/forms/inputs'
import { Badge, StatusBadge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { PageHeader } from '@/components/ui/PageHeader'
import { QueryState } from '@/components/ui/QueryState'
import { useToast } from '@/components/ui/Toast'
import { cn } from '@/lib/cn'
import { formatDate } from '@/lib/format'
import { AccessHint } from '../components/AccessHint'
import { usePartnerAccess } from '../hooks/usePartnerAccess'
import { errorMessage } from '../lib/errors'
import { changePassword, fetchProfile, MOBILE_OPERATORS, operatorName, payoutLabel, saveProfile } from '../services/profile'
import type { PartnerProfileDetails, PayoutDetails } from '../types'

// Profil partenaire : raison sociale, coordonnées, activités, reversement FlexPay, mot de passe (CDC §15.5)
export function ProfilePage() {
  const { t } = useTranslation('partner')
  const { user } = usePartnerAccess()
  const query = useQuery({ queryKey: ['partner', 'profile', user.id], queryFn: () => fetchProfile(user.id) })
  return (
    <>
      <PageHeader title={t('profile.title')} subtitle={t('profile.subtitle')} />
      <QueryState query={query}>{(profile) => <ProfileForms profile={profile} />}</QueryState>
    </>
  )
}

function ProfileForms({ profile }: { profile: PartnerProfileDetails }) {
  const { t } = useTranslation('partner')
  const toast = useToast()
  const queryClient = useQueryClient()
  const { user, canEdit, editHint } = usePartnerAccess()
  const [form, setForm] = useState(profile)
  const [showErrors, setShowErrors] = useState(false)
  const set = <K extends keyof PartnerProfileDetails>(key: K, value: PartnerProfileDetails[K]) => setForm((f) => ({ ...f, [key]: value }))

  const payout: PayoutDetails = form.payout ?? { kind: 'mobileMoney', operator: 'mtn', number: '', holder: '' }
  const setPayout = (p: PayoutDetails) => set('payout', p)
  const switchKind = (kind: PayoutDetails['kind']) =>
    setPayout(kind === 'mobileMoney' ? { kind, operator: 'mtn', number: '', holder: payout.holder } : { kind, bank: '', iban: '', holder: payout.holder })

  const errors = {
    companyName: !form.companyName.trim() ? t('form.required') : undefined,
    firstName: !form.firstName.trim() ? t('form.required') : undefined,
    lastName: !form.lastName.trim() ? t('form.required') : undefined,
    phone: form.phone && !/^\+?[\d\s]{8,}$/.test(form.phone) ? t('profile.errors.phone') : undefined,
    payoutHolder: form.payout && !payout.holder.trim() ? t('form.required') : undefined,
    payoutNumber: form.payout?.kind === 'mobileMoney' && !/^\+?[\d\s]{8,}$/.test(form.payout.number) ? t('profile.errors.phone') : undefined,
    payoutBank: form.payout?.kind === 'bank' && !form.payout.bank.trim() ? t('form.required') : undefined,
    payoutIban: form.payout?.kind === 'bank' && form.payout.iban.replace(/\s/g, '').length < 14 ? t('profile.errors.iban') : undefined,
  }
  const valid = Object.values(errors).every((e) => !e)
  const err = (k: keyof typeof errors) => (showErrors ? errors[k] : undefined)

  const save = useMutation({
    mutationFn: () => saveProfile(user.id, form),
    onSuccess: async () => {
      await Promise.all([queryClient.invalidateQueries({ queryKey: ['partner'] }), queryClient.invalidateQueries({ queryKey: AUTH_QUERY_KEY })])
      toast.success(t('common:states.saved'))
    },
    onError: (e) => toast.error(errorMessage(t, e)),
  })

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    setShowErrors(true)
    if (valid) save.mutate()
  }

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
      <form onSubmit={onSubmit} noValidate className="space-y-6 xl:col-span-2">
        <fieldset disabled={!canEdit} className="min-w-0 space-y-6">
          <Card>
            <CardHeader title={t('profile.sections.company')} />
            <CardBody className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <TextField label={t('profile.fields.companyName')} required value={form.companyName} onChange={(e) => set('companyName', e.target.value)} error={err('companyName')} />
              </div>
              <TextField label={t('profile.fields.firstName')} required value={form.firstName} onChange={(e) => set('firstName', e.target.value)} error={err('firstName')} />
              <TextField label={t('profile.fields.lastName')} required value={form.lastName} onChange={(e) => set('lastName', e.target.value)} error={err('lastName')} />
              <TextField label={t('profile.fields.email')} type="email" value={form.email} disabled hint={t('profile.fields.emailHint')} />
              <TextField label={t('profile.fields.phone')} type="tel" value={form.phone} onChange={(e) => set('phone', e.target.value)} error={err('phone')} />
              <TextField label={t('profile.fields.address')} value={form.address} onChange={(e) => set('address', e.target.value)} />
              <TextField label={t('profile.fields.city')} value={form.city} onChange={(e) => set('city', e.target.value)} />
              <TextField label={t('profile.fields.taxId')} value={form.taxId} onChange={(e) => set('taxId', e.target.value)} hint={t('profile.fields.taxIdHint')} />
            </CardBody>
          </Card>

          <Card>
            <CardHeader title={t('profile.sections.payout')} subtitle={t('profile.sections.payoutHint')} />
            <CardBody className="space-y-5">
              <div role="radiogroup" aria-label={t('profile.payout.kind')} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {(['mobileMoney', 'bank'] as const).map((kind) => (
                  <label
                    key={kind}
                    className={cn(
                      'flex cursor-pointer items-center gap-3 rounded-2xl p-4 ring-1 ring-inset transition-colors',
                      form.payout && payout.kind === kind ? 'bg-mist-blue ring-2 ring-navy-700' : 'ring-navy-100 hover:bg-surface',
                    )}
                  >
                    <input type="radio" name="payout-kind" className="sr-only" checked={Boolean(form.payout) && payout.kind === kind} onChange={() => switchKind(kind)} />
                    <span className="grid size-10 place-items-center rounded-xl bg-white text-navy-600 ring-1 ring-navy-100">
                      <FontAwesomeIcon icon={kind === 'mobileMoney' ? faMobileScreen : faBuildingColumns} />
                    </span>
                    <span className="text-sm font-semibold text-navy-700">{t(`profile.payout.kinds.${kind}`)}</span>
                  </label>
                ))}
              </div>
              {form.payout && (
                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                  {payout.kind === 'mobileMoney' ? (
                    <>
                      <SelectField
                        label={t('profile.payout.operator')}
                        value={payout.operator}
                        onChange={(e) => setPayout({ ...payout, operator: e.target.value })}
                        options={MOBILE_OPERATORS.map((o) => ({ value: o, label: operatorName(o) }))}
                      />
                      <TextField label={t('profile.payout.number')} type="tel" required value={payout.number} onChange={(e) => setPayout({ ...payout, number: e.target.value })} error={err('payoutNumber')} />
                    </>
                  ) : (
                    <>
                      <TextField label={t('profile.payout.bank')} required value={payout.bank} onChange={(e) => setPayout({ ...payout, bank: e.target.value })} error={err('payoutBank')} />
                      <TextField label={t('profile.payout.iban')} required value={payout.iban} onChange={(e) => setPayout({ ...payout, iban: e.target.value.toUpperCase() })} error={err('payoutIban')} />
                    </>
                  )}
                  <div className="sm:col-span-2">
                    <TextField label={t('profile.payout.holder')} required value={payout.holder} onChange={(e) => setPayout({ ...payout, holder: e.target.value })} error={err('payoutHolder')} />
                  </div>
                  {valid && <p className="text-sm text-navy-500 sm:col-span-2">{t('profile.payout.preview', { label: payoutLabel(payout) })}</p>}
                </div>
              )}
            </CardBody>
          </Card>
        </fieldset>
        <div className="flex items-center justify-end gap-3">
          <AccessHint>{editHint}</AccessHint>
          <Button type="submit" icon={faFloppyDisk} loading={save.isPending} disabled={!canEdit}>
            {t('common:actions.save')}
          </Button>
        </div>
      </form>

      <div className="space-y-6">
        <Card>
          <CardHeader title={t('profile.sections.account')} />
          <CardBody className="space-y-4 text-sm">
            <div className="flex items-center justify-between gap-3">
              <span className="text-navy-500">{t('profile.status')}</span>
              <StatusBadge family="account" status={user.status} />
            </div>
            <div>
              <p className="mb-2 text-navy-500">{t('profile.activities')}</p>
              <div className="flex flex-wrap gap-2">
                {user.partner?.activities.map((a) => (
                  <Badge key={a} tone="brand" dot={false}>
                    {t(`common:roles.activities.${a}`)}
                  </Badge>
                ))}
              </div>
              <p className="mt-2 text-xs text-navy-400">{t('profile.activitiesHint')}</p>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-navy-500">{t('profile.memberSince')}</span>
              <span className="font-semibold text-navy-700">{formatDate(user.createdAt)}</span>
            </div>
          </CardBody>
        </Card>
        <PasswordCard />
      </div>
    </div>
  )
}

function PasswordCard() {
  const { t } = useTranslation('partner')
  const toast = useToast()
  const [form, setForm] = useState({ current: '', next: '', confirm: '' })
  const [showErrors, setShowErrors] = useState(false)
  const errors = {
    current: !form.current ? t('form.required') : undefined,
    next: form.next.length < 8 ? t('profile.errors.passwordLength') : !/\d/.test(form.next) || !/[a-z]/i.test(form.next) ? t('profile.errors.passwordMix') : undefined,
    confirm: form.confirm !== form.next ? t('profile.errors.passwordMatch') : undefined,
  }
  const valid = Object.values(errors).every((e) => !e)
  const mutation = useMutation({
    mutationFn: () => changePassword({ current: form.current, next: form.next }),
    onSuccess: () => {
      toast.success(t('profile.passwordChanged'))
      setForm({ current: '', next: '', confirm: '' })
      setShowErrors(false)
    },
    onError: (e) => toast.error(errorMessage(t, e)),
  })

  return (
    <Card>
      <CardHeader title={t('profile.sections.password')} />
      <CardBody>
        <form
          noValidate
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault()
            setShowErrors(true)
            if (valid) mutation.mutate()
          }}
        >
          <TextField label={t('profile.password.current')} type="password" autoComplete="current-password" value={form.current} onChange={(e) => setForm({ ...form, current: e.target.value })} error={showErrors ? errors.current : undefined} />
          <TextField
            label={t('profile.password.next')}
            type="password"
            autoComplete="new-password"
            value={form.next}
            onChange={(e) => setForm({ ...form, next: e.target.value })}
            hint={t('profile.password.hint')}
            error={showErrors ? errors.next : undefined}
          />
          <TextField label={t('profile.password.confirm')} type="password" autoComplete="new-password" value={form.confirm} onChange={(e) => setForm({ ...form, confirm: e.target.value })} error={showErrors ? errors.confirm : undefined} />
          <Button type="submit" variant="secondary" icon={faKey} loading={mutation.isPending} className="w-full">
            {t('profile.password.submit')}
          </Button>
        </form>
      </CardBody>
    </Card>
  )
}
