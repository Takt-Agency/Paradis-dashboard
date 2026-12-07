import { faClockRotateLeft, faKey } from '@fortawesome/free-solid-svg-icons'
import { useQuery } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { useCurrentUser } from '@/auth/AuthProvider'
import { TextField } from '@/components/forms/inputs'
import { Avatar } from '@/components/ui/Avatar'
import { Badge, StatusBadge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { DescriptionList } from '@/components/ui/DescriptionList'
import { EmptyState } from '@/components/ui/EmptyState'
import { PageHeader } from '@/components/ui/PageHeader'
import { Skeleton } from '@/components/ui/Skeleton'
import { formatDate, formatDateTime } from '@/lib/format'
import { ADMIN_QK, useAdminMutation, useCan } from '../hooks'
import { ADMIN_PATHS } from '../nav'
import { fetchAuditLogs } from '../services/audit'
import { changePassword } from '../services/profile'

const EMPTY = { current: '', next: '', confirm: '' }

// Profil de l'administrateur : informations, rôle (lecture seule), mot de passe, dernières actions
export function ProfilePage() {
  const { t } = useTranslation('admin')
  const user = useCurrentUser()
  const can = useCan()
  const name = `${user.firstName} ${user.lastName}`

  return (
    <>
      <PageHeader title={t('profile.title')} subtitle={t('profile.subtitle')} />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <Card>
            <CardBody>
              <div className="flex flex-wrap items-center gap-4">
                <Avatar name={name} src={user.avatarUrl} className="size-16 text-lg" />
                <div className="min-w-0">
                  <p className="font-display text-xl font-bold text-navy-700">{name}</p>
                  <p className="text-sm text-navy-400">{user.email}</p>
                </div>
                {user.adminRole && (
                  <Badge tone="brand" className="sm:ml-auto">
                    {t(`common:roles.adminRoles.${user.adminRole}`)}
                  </Badge>
                )}
              </div>
              <DescriptionList
                className="mt-6"
                items={[
                  { label: t('common.email'), value: user.email },
                  { label: t('common.phone'), value: user.phone ?? t('common.none') },
                  { label: t('profile.language'), value: t(`profile.languages.${user.language}`) },
                  { label: t('common.status'), value: <StatusBadge family="account" status={user.status} /> },
                  { label: t('profile.role'), value: user.adminRole ? t(`common:roles.adminRoles.${user.adminRole}`) : t('common.none') },
                  { label: t('profile.memberSince'), value: formatDate(user.createdAt) },
                ]}
              />
              <p className="mt-5 text-xs text-navy-400">
                {t('profile.roleReadOnly')}
                {can('roles') && (
                  <>
                    {' '}
                    <Link to={ADMIN_PATHS.roles} className="font-semibold text-navy-600 hover:underline">
                      {t('profile.manageRoles')}
                    </Link>
                  </>
                )}
              </p>
            </CardBody>
          </Card>
          <PasswordCard />
        </div>
        <RecentActions userId={user.id} />
      </div>
    </>
  )
}

function PasswordCard() {
  const { t } = useTranslation('admin')
  const [form, setForm] = useState(EMPTY)
  const [submitted, setSubmitted] = useState(false)
  const mutation = useAdminMutation((v: { current: string; next: string }, actor) => changePassword(v, actor), {
    success: t('profile.password.saved'),
    onSuccess: () => {
      setForm(EMPTY)
      setSubmitted(false)
    },
  })

  const errors = {
    current: !form.current ? t('profile.password.errors.currentRequired') : undefined,
    next: form.next.length < 8 ? t('profile.password.errors.tooShort') : form.next === form.current ? t('profile.password.errors.same') : undefined,
    confirm: form.confirm !== form.next ? t('profile.password.errors.mismatch') : undefined,
  }
  const valid = !errors.current && !errors.next && !errors.confirm

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    setSubmitted(true)
    if (valid) mutation.mutate({ current: form.current, next: form.next })
  }
  const set = (key: keyof typeof EMPTY) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value }))

  return (
    <Card>
      <CardHeader title={t('profile.password.title')} subtitle={t('profile.password.subtitle')} />
      <CardBody>
        <form onSubmit={onSubmit} noValidate className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <div className="sm:col-span-2 sm:max-w-[calc(50%-0.625rem)]">
            <TextField
              label={t('profile.password.current')}
              type="password"
              autoComplete="current-password"
              required
              value={form.current}
              onChange={set('current')}
              error={submitted ? errors.current : undefined}
            />
          </div>
          <TextField
            label={t('profile.password.new')}
            type="password"
            autoComplete="new-password"
            required
            hint={t('profile.password.hint')}
            value={form.next}
            onChange={set('next')}
            error={submitted ? errors.next : undefined}
          />
          <TextField
            label={t('profile.password.confirm')}
            type="password"
            autoComplete="new-password"
            required
            value={form.confirm}
            onChange={set('confirm')}
            error={submitted ? errors.confirm : undefined}
          />
          <div className="sm:col-span-2">
            <Button type="submit" icon={faKey} loading={mutation.isPending}>
              {t('profile.password.submit')}
            </Button>
          </div>
        </form>
      </CardBody>
    </Card>
  )
}

function RecentActions({ userId }: { userId: string }) {
  const { t } = useTranslation('admin')
  const can = useCan()
  const query = useQuery({ queryKey: [ADMIN_QK, 'audit'], queryFn: fetchAuditLogs })
  const mine = query.data?.filter((e) => e.actorId === userId).slice(0, 10)

  return (
    <Card className="self-start">
      <CardHeader
        title={t('profile.recentTitle')}
        action={
          can('audit') ? (
            <Link to={`${ADMIN_PATHS.audit}?actor=${userId}`} className="text-sm font-semibold text-navy-400 hover:text-navy-700">
              {t('common:actions.seeAll')}
            </Link>
          ) : undefined
        }
      />
      <CardBody>
        {query.isPending ? (
          <Skeleton className="h-32 w-full" />
        ) : !mine?.length ? (
          <EmptyState icon={faClockRotateLeft} title={t('profile.recentEmpty')} className="py-6" />
        ) : (
          <ul className="divide-y divide-navy-50">
            {mine.map((e) => (
              <li key={e.id} className="py-3 first:pt-0 last:pb-0">
                <p className="text-sm font-semibold text-navy-700">{t(`auditActions.${e.action}`)}</p>
                <p className="truncate text-sm text-navy-500">{e.objectLabel}</p>
                <p className="text-xs text-navy-400">{formatDateTime(e.at)}</p>
              </li>
            ))}
          </ul>
        )}
      </CardBody>
    </Card>
  )
}
