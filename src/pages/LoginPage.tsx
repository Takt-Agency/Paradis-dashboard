import { faEnvelope } from '@fortawesome/free-regular-svg-icons'
import { faArrowRight, faEye, faEyeSlash } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useMutation } from '@tanstack/react-query'
import { useEffect, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import logo from '@/assets/brand/logo-horizontal-color.png'
import { useAuth } from '@/auth/AuthProvider'
import { login, loginAsDemo, loginErrorCode } from '@/auth/authService'
import { LanguageSwitcher } from '@/components/layout/LanguageSwitcher'
import { Alert } from '@/components/ui/Alert'
import { Avatar } from '@/components/ui/Avatar'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { TextField } from '@/components/forms/inputs'
import type { AuthUser } from '@/domain/types'
import { SITE_URL, USE_MOCKS } from '@/lib/env'
import { defaultSpace, safeRedirect } from '@/lib/routes'
import { DEMO_PASSWORD, users } from '@/mocks/db'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
// Comptes de démo proposés (un par profil type)
const DEMO_IDS = ['u-client', 'u-partner', 'u-partner-pending', 'u-partner-blocked', 'u-admin', 'u-support', 'u-finance', 'u-realestate']

// Connexion commune aux trois espaces ; redirige vers la page demandée ou l'espace par défaut
export function LoginPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const { user, setUser } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({})

  useEffect(() => {
    document.title = `${t('auth.submit')} · Paradis Direct`
  }, [t])

  const onSuccess = (u: AuthUser) => {
    setUser(u)
    navigate(safeRedirect(params.get('redirection')) ?? defaultSpace(u), { replace: true })
  }
  const mutation = useMutation({ mutationFn: login, onSuccess })
  const demo = useMutation({ mutationFn: loginAsDemo, onSuccess })

  if (user) return <Navigate to={safeRedirect(params.get('redirection')) ?? defaultSpace(user)} replace />

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    const next: typeof errors = {}
    if (!email.trim()) next.email = t('auth.errors.emailRequired')
    else if (!EMAIL_PATTERN.test(email.trim())) next.email = t('auth.errors.emailInvalid')
    if (!password) next.password = t('auth.errors.passwordRequired')
    setErrors(next)
    if (Object.keys(next).length === 0) mutation.mutate({ email, password })
  }

  return (
    <div className="grid min-h-dvh lg:grid-cols-[1fr_minmax(0,36rem)]">
      <div className="relative hidden overflow-hidden bg-navy-700 lg:block">
        <img src="/demo/ganvie.webp" alt="" className="absolute inset-0 size-full object-cover opacity-50" />
        <div className="absolute inset-0 bg-gradient-to-t from-navy-900/90 via-navy-800/40 to-transparent" />
        <div className="absolute inset-x-12 bottom-12 text-white">
          <p className="text-sm font-semibold tracking-[0.14em] text-brand-300 uppercase">Paradis Direct</p>
          <p className="mt-3 max-w-lg font-display text-4xl leading-tight font-bold">{t('auth.subtitle')}</p>
        </div>
      </div>

      <div className="flex flex-col bg-white px-6 py-8 sm:px-12">
        <div className="flex items-center justify-between">
          <a href={SITE_URL}>
            <img src={logo} alt="Paradis Direct" className="h-9 w-auto" />
          </a>
          <LanguageSwitcher />
        </div>

        <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-10">
          <h1 className="font-display text-3xl font-bold text-navy-700">{t('auth.title')}</h1>
          <p className="mt-2 text-navy-400">{t('auth.subtitle')}</p>

          <form onSubmit={onSubmit} noValidate className="mt-8 space-y-5">
            {mutation.isError && <Alert tone="danger" title={t(`auth.errors.${loginErrorCode(mutation.error)}`)} />}
            <TextField
              label={t('auth.email')}
              type="email"
              autoComplete="email"
              placeholder={t('auth.emailPlaceholder')}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              error={errors.email}
            />
            <div className="relative">
              <TextField
                label={t('auth.password')}
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                error={errors.password}
                className="pr-12"
                labelAction={
                  <a href={`${SITE_URL}/mot-de-passe-oublie`} className="text-sm font-semibold text-turquoise-600 hover:underline">
                    {t('auth.forgotPassword')}
                  </a>
                }
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={t(showPassword ? 'auth.hidePassword' : 'auth.showPassword')}
                aria-pressed={showPassword}
                className="absolute top-8 right-1.5 grid size-9 place-items-center rounded-lg text-navy-400 hover:text-navy-700"
              >
                <FontAwesomeIcon icon={showPassword ? faEyeSlash : faEye} />
              </button>
            </div>
            <Button type="submit" size="lg" className="w-full" loading={mutation.isPending} iconRight={faArrowRight}>
              {mutation.isPending ? t('auth.submitting') : t('auth.submit')}
            </Button>
          </form>

          <p className="mt-6 text-center text-sm text-navy-400">
            {t('auth.noAccount')}{' '}
            <a href={`${SITE_URL}/inscription`} className="font-semibold text-navy-700 hover:underline">
              {t('auth.register')}
            </a>
          </p>

          {USE_MOCKS && (
            <section className="mt-10 rounded-2xl bg-surface p-4">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-navy-700">
                <FontAwesomeIcon icon={faEnvelope} className="text-navy-400" />
                {t('auth.demoTitle')}
              </h2>
              <p className="mt-1 text-xs text-navy-400">{t('auth.demoHint', { password: DEMO_PASSWORD })}</p>
              <ul className="mt-3 grid gap-1.5 sm:grid-cols-2">
                {DEMO_IDS.map((id) => users.find((u) => u.id === id)!).map((u) => (
                  <li key={u.id}>
                    <button
                      type="button"
                      onClick={() => demo.mutate(u.id)}
                      disabled={demo.isPending}
                      className="flex w-full items-center gap-2.5 rounded-xl bg-white p-2.5 text-left ring-1 ring-navy-100 hover:ring-navy-300 disabled:opacity-60"
                    >
                      <Avatar name={`${u.firstName} ${u.lastName}`} className="size-8 text-xs" />
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-semibold text-navy-700">
                          {u.adminRole ? t(`roles.adminRoles.${u.adminRole}`) : t(`roles.${u.roles[0]}`)}
                        </span>
                        <span className="block truncate text-xs text-navy-400">{u.email}</span>
                      </span>
                      {u.status !== 'active' && (
                        <Badge tone={u.status === 'blocked' ? 'danger' : 'warning'} dot={false} className="ml-auto px-2 py-0.5 text-[0.625rem]">
                          {t(`status.account.${u.status}`)}
                        </Badge>
                      )}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
    </div>
  )
}
