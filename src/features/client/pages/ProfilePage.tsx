import { faEye, faEyeSlash } from '@fortawesome/free-regular-svg-icons'
import { faGlobe, faLock, faMobileScreenButton, faUser } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useAuth, useCurrentUser } from '@/auth/AuthProvider'
import { SelectField, TextField } from '@/components/forms/inputs'
import { Button } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { PageHeader } from '@/components/ui/PageHeader'
import { Skeleton } from '@/components/ui/Skeleton'
import { useToast } from '@/components/ui/Toast'
import type { Language } from '@/domain/types'
import { LANGUAGES } from '@/i18n'
import { cn } from '@/lib/cn'
import type { MobileMoneyOperator, RefundMethod } from '../mocks'
import { clientKeys } from '../services/keys'
import { errorCode } from '../services/notify'
import { changePassword, fetchRefundMethod, updateProfile, updateRefundMethod } from '../services/profile'

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const digits = (s: string) => s.replace(/\D/g, '')
const validPhone = (s: string) => /^(229)?(01)?\d{8}$/.test(digits(s))
const OPERATORS: MobileMoneyOperator[] = ['mtn', 'moov', 'celtiis']

// Profil du client (CDC §13.2) : informations, langue, remboursement, mot de passe
export function ProfilePage() {
  const { t } = useTranslation('client')
  return (
    <>
      <PageHeader title={t('profile.title')} subtitle={t('profile.subtitle')} />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <PersonalInfo />
        <div className="space-y-6">
          <LanguagePreference />
          <RefundMethodCard />
        </div>
        <PasswordCard />
      </div>
    </>
  )
}

function Section({ icon, title, subtitle, children, className }: { icon: typeof faUser; title: string; subtitle?: string; children: ReactNode; className?: string }) {
  return (
    <Card className={className}>
      <CardHeader
        title={
          <span className="flex items-center gap-3">
            <span className="grid size-9 place-items-center rounded-xl bg-navy-50 text-sm text-navy-600">
              <FontAwesomeIcon icon={icon} />
            </span>
            {title}
          </span>
        }
        subtitle={subtitle}
      />
      <CardBody>{children}</CardBody>
    </Card>
  )
}

function PersonalInfo() {
  const { t } = useTranslation('client')
  const user = useCurrentUser()
  const { setUser } = useAuth()
  const toast = useToast()
  const [form, setForm] = useState({ firstName: user.firstName, lastName: user.lastName, email: user.email, phone: user.phone ?? '' })
  const [errors, setErrors] = useState<Partial<Record<keyof typeof form, string>>>({})
  const save = useMutation({
    mutationFn: () => updateProfile(user.id, { ...form, firstName: form.firstName.trim(), lastName: form.lastName.trim(), phone: form.phone.trim() || undefined }),
    onSuccess: (updated) => {
      setUser(updated)
      toast.success(t('common:states.saved'))
    },
    onError: (e) => {
      if (errorCode(e) === 'emailTaken') setErrors({ email: t('profile.errors.emailTaken') })
      else toast.error(t('errors.generic'))
    },
  })

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const errs: typeof errors = {}
    if (!form.firstName.trim()) errs.firstName = t('profile.errors.required')
    if (!form.lastName.trim()) errs.lastName = t('profile.errors.required')
    if (!EMAIL.test(form.email.trim())) errs.email = t('profile.errors.email')
    if (form.phone.trim() && !validPhone(form.phone)) errs.phone = t('payment.errors.phone')
    setErrors(errs)
    if (Object.keys(errs).length === 0) save.mutate()
  }
  const field = (key: keyof typeof form) => ({ value: form[key], onChange: (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value })), error: errors[key] })

  return (
    <Section icon={faUser} title={t('profile.personal.title')} subtitle={t('profile.personal.subtitle')} className="xl:row-span-2">
      <form onSubmit={submit} noValidate className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <TextField label={t('profile.personal.firstName')} autoComplete="given-name" required {...field('firstName')} />
          <TextField label={t('profile.personal.lastName')} autoComplete="family-name" required {...field('lastName')} />
        </div>
        <TextField label={t('profile.personal.email')} type="email" autoComplete="email" required {...field('email')} />
        <TextField label={t('profile.personal.phone')} type="tel" inputMode="tel" autoComplete="tel" placeholder="+229 01 97 00 00 00" {...field('phone')} />
        <div className="flex justify-end pt-2">
          <Button type="submit" loading={save.isPending} className="max-sm:w-full">
            {t('common:actions.save')}
          </Button>
        </div>
      </form>
    </Section>
  )
}

function LanguagePreference() {
  const { t } = useTranslation('client')
  const user = useCurrentUser()
  const { setUser } = useAuth()
  const toast = useToast()
  const save = useMutation({
    mutationFn: (language: Language) => updateProfile(user.id, { language }),
    // setUser applique aussi la langue à l'interface (AuthProvider)
    onSuccess: (updated) => {
      setUser(updated)
      toast.success(t('profile.language.saved'))
    },
    onError: () => toast.error(t('errors.generic')),
  })
  return (
    <Section icon={faGlobe} title={t('profile.language.title')} subtitle={t('profile.language.subtitle')}>
      <fieldset disabled={save.isPending}>
        <legend className="sr-only">{t('profile.language.title')}</legend>
        <div className="grid grid-cols-2 gap-2">
          {LANGUAGES.map((lng) => {
            const active = (save.variables ?? user.language) === lng
            return (
              <label
                key={lng}
                className={cn(
                  'flex cursor-pointer items-center justify-center gap-2 rounded-xl p-3 text-sm font-semibold ring-1 ring-inset transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-turquoise-500',
                  active ? 'bg-navy-700 text-white ring-navy-700' : 'bg-white text-navy-700 ring-navy-100 hover:bg-navy-50',
                )}
              >
                <input type="radio" name="language" value={lng} checked={active} onChange={() => save.mutate(lng)} className="sr-only" />
                {t(`profile.language.options.${lng}`)}
              </label>
            )
          })}
        </div>
      </fieldset>
    </Section>
  )
}

function RefundMethodCard() {
  const { t } = useTranslation('client')
  const user = useCurrentUser()
  const query = useQuery({ queryKey: clientKeys.profile(user.id), queryFn: () => fetchRefundMethod(user.id) })
  return (
    <Section icon={faMobileScreenButton} title={t('profile.refund.title')} subtitle={t('profile.refund.subtitle')}>
      {query.isPending ? <Skeleton className="h-32 w-full" /> : <RefundForm initial={query.data ?? null} />}
    </Section>
  )
}

function RefundForm({ initial }: { initial: RefundMethod | null }) {
  const { t } = useTranslation('client')
  const user = useCurrentUser()
  const toast = useToast()
  const queryClient = useQueryClient()
  const [operator, setOperator] = useState<MobileMoneyOperator>(initial?.operator ?? 'mtn')
  const [number, setNumber] = useState(initial?.number ?? user.phone ?? '')
  const [error, setError] = useState<string>()
  const save = useMutation({
    mutationFn: () => updateRefundMethod(user.id, { operator, number: number.trim() }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: clientKeys.profile(user.id) })
      toast.success(t('profile.refund.saved'))
    },
    onError: () => toast.error(t('errors.generic')),
  })
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!validPhone(number)) return setError(t('payment.errors.phone'))
    setError(undefined)
    save.mutate()
  }
  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-[10rem_1fr]">
        <SelectField
          label={t('profile.refund.operator')}
          value={operator}
          onChange={(e) => setOperator(e.target.value as MobileMoneyOperator)}
          options={OPERATORS.map((o) => ({ value: o, label: t(`profile.refund.operators.${o}`) }))}
        />
        <TextField label={t('profile.refund.number')} type="tel" inputMode="tel" value={number} onChange={(e) => setNumber(e.target.value)} error={error} required />
      </div>
      <p className="text-xs text-navy-400">{t('profile.refund.hint')}</p>
      <div className="flex justify-end">
        <Button type="submit" variant="secondary" loading={save.isPending} className="max-sm:w-full">
          {t('common:actions.save')}
        </Button>
      </div>
    </form>
  )
}

function PasswordCard() {
  const { t } = useTranslation('client')
  const toast = useToast()
  const empty = { current: '', next: '', confirm: '' }
  const [form, setForm] = useState(empty)
  const [errors, setErrors] = useState<Partial<typeof empty>>({})
  const [visible, setVisible] = useState(false)
  const save = useMutation({
    mutationFn: () => changePassword({ current: form.current, next: form.next }),
    onSuccess: () => {
      setForm(empty)
      toast.success(t('profile.password.saved'))
    },
    onError: (e) => {
      if (errorCode(e) === 'wrongPassword') setErrors({ current: t('profile.password.errors.wrong') })
      else toast.error(t('errors.generic'))
    },
  })
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const errs: Partial<typeof empty> = {}
    if (!form.current) errs.current = t('profile.password.errors.currentRequired')
    if (form.next.length < 8) errs.next = t('profile.password.errors.tooShort', { min: 8 })
    else if (form.next === form.current) errs.next = t('profile.password.errors.same')
    if (form.confirm !== form.next) errs.confirm = t('profile.password.errors.mismatch')
    setErrors(errs)
    if (Object.keys(errs).length === 0) save.mutate()
  }
  const toggle = (
    <button type="button" onClick={() => setVisible((v) => !v)} className="text-xs font-semibold text-turquoise-600 hover:underline" aria-pressed={visible}>
      <FontAwesomeIcon icon={visible ? faEyeSlash : faEye} className="mr-1" />
      {t(visible ? 'profile.password.hide' : 'profile.password.show')}
    </button>
  )
  const type = visible ? 'text' : 'password'
  const field = (key: keyof typeof empty) => ({ value: form[key], onChange: (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value })), error: errors[key] })

  return (
    <Section icon={faLock} title={t('profile.password.title')} subtitle={t('profile.password.subtitle')}>
      <form onSubmit={submit} noValidate className="space-y-4">
        <TextField label={t('profile.password.current')} type={type} autoComplete="current-password" labelAction={toggle} required {...field('current')} />
        <TextField label={t('profile.password.next')} type={type} autoComplete="new-password" hint={t('profile.password.hint', { min: 8 })} required {...field('next')} />
        <TextField label={t('profile.password.confirm')} type={type} autoComplete="new-password" required {...field('confirm')} />
        <div className="flex justify-end">
          <Button type="submit" variant="secondary" loading={save.isPending} className="max-sm:w-full">
            {t('profile.password.submit')}
          </Button>
        </div>
      </form>
    </Section>
  )
}
