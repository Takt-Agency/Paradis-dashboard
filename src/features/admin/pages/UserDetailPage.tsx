import { faHandshake, faKey, faUserCheck, faUserSlash } from '@fortawesome/free-solid-svg-icons'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router-dom'
import { useCurrentUser } from '@/auth/AuthProvider'
import { Alert } from '@/components/ui/Alert'
import { Avatar } from '@/components/ui/Avatar'
import { StatusBadge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { DataTable, type Column } from '@/components/ui/DataTable'
import { DescriptionList } from '@/components/ui/DescriptionList'
import { EmptyState } from '@/components/ui/EmptyState'
import { PageHeader } from '@/components/ui/PageHeader'
import { QueryState } from '@/components/ui/QueryState'
import { Skeleton } from '@/components/ui/Skeleton'
import type { Booking, Claim } from '@/domain/types'
import { formatAmount, formatDate, formatDateRange } from '@/lib/format'
import { NotFoundPage } from '@/pages/NotFoundPage'
import { AuditTrail } from '../components/AuditTrail'
import { AdminConfirm, ReasonDialog } from '../components/Dialogs'
import { ActivityBadges, RoleBadges } from '../components/partners/badges'
import { TextCell } from '../components/Thumb'
import { ADMIN_QK, useAdminMutation, useCan, useDialog } from '../hooks'
import { ADMIN_PATHS } from '../nav'
import { fetchUser, resetUserPassword, setUserStatus, type UserDetail } from '../services/users'

// Fiche utilisateur : informations, réservations, réclamations, activation, mot de passe
export function UserDetailPage() {
  const { id = '' } = useParams()
  const query = useQuery({ queryKey: [ADMIN_QK, 'users', id], queryFn: () => fetchUser(id) })
  return (
    <QueryState query={query} skeleton={<Skeleton className="h-96 w-full" />}>
      {(data) => (data ? <UserDetailView data={data} /> : <NotFoundPage inline />)}
    </QueryState>
  )
}

function UserDetailView({ data }: { data: UserDetail }) {
  const { t } = useTranslation('admin')
  const can = useCan()
  const me = useCurrentUser()
  const { user } = data
  const name = `${user.firstName} ${user.lastName}`
  const statusDialog = useDialog<'active' | 'disabled'>()
  const resetDialog = useDialog()

  const statusMutation = useAdminMutation(setUserStatus, {
    success: (_, v) => t(v.status === 'active' ? 'users.enabled' : 'users.disabled'),
    onSuccess: statusDialog.close,
  })
  const resetMutation = useAdminMutation((_: void, actor) => resetUserPassword(user.id, actor), {
    success: () => t('users.resetDone', { email: user.email }),
    onSuccess: resetDialog.close,
  })

  const canManage = can('users', 'manage')
  const isSelf = me.id === user.id
  const isBlocked = user.status === 'blocked'

  const bookingColumns: Column<Booking>[] = [
    { key: 'ref', header: t('common.reference'), sortValue: (b) => b.reference, cell: (b) => <TextCell title={b.reference} subtitle={b.establishmentName} /> },
    { key: 'dates', header: t('users.columns.dates'), sortValue: (b) => b.checkIn, hideBelow: 'sm', cell: (b) => formatDateRange(b.checkIn, b.checkOut) },
    { key: 'total', header: t('common:domain.total'), align: 'right', sortValue: (b) => b.total, cell: (b) => formatAmount(b.total) },
    { key: 'status', header: t('common.status'), cell: (b) => <StatusBadge family="booking" status={b.status} /> },
  ]

  const claimColumns: Column<Claim>[] = [
    { key: 'number', header: t('common.reference'), sortValue: (c) => c.number, cell: (c) => <TextCell title={c.number} subtitle={c.subject} /> },
    { key: 'category', header: t('users.columns.category'), hideBelow: 'sm', cell: (c) => t(`common:domain.claimCategories.${c.category}`) },
    { key: 'createdAt', header: t('common.createdAt'), sortValue: (c) => c.createdAt, hideBelow: 'md', cell: (c) => formatDate(c.createdAt) },
    { key: 'status', header: t('common.status'), cell: (c) => <StatusBadge family="claim" status={c.status} /> },
  ]

  return (
    <>
      <PageHeader
        title={name}
        breadcrumb={[{ label: t('users.title'), to: ADMIN_PATHS.users }, { label: name }]}
        subtitle={<StatusBadge family="account" status={user.status} />}
        actions={
          canManage && (
            <>
              <Button variant="outline" icon={faKey} onClick={() => resetDialog.open(true)}>
                {t('users.actions.resetPassword')}
              </Button>
              {!isSelf && !isBlocked && user.status === 'disabled' && (
                <Button icon={faUserCheck} onClick={() => statusDialog.open('active')}>
                  {t('users.actions.enable')}
                </Button>
              )}
              {!isSelf && !isBlocked && user.status !== 'disabled' && (
                <Button variant="danger" icon={faUserSlash} onClick={() => statusDialog.open('disabled')}>
                  {t('users.actions.disable')}
                </Button>
              )}
            </>
          )
        }
      />

      {isBlocked && (
        <Alert
          tone="danger"
          className="mb-6"
          title={t('users.blockedHint')}
          action={
            <Button size="sm" variant="outline" to={ADMIN_PATHS.partner(user.id)}>
              {t('users.openPartner')}
            </Button>
          }
        />
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader title={t('users.info')} />
            <CardBody>
              <div className="mb-6 flex items-center gap-4">
                <Avatar name={name} src={user.avatarUrl} className="size-14 text-base" />
                <div className="min-w-0">
                  <p className="font-display text-lg font-bold text-navy-700">{name}</p>
                  <RoleBadges user={user} />
                </div>
              </div>
              <DescriptionList
                items={[
                  { label: t('common.email'), value: user.email },
                  { label: t('common.phone'), value: user.phone ?? t('common.none') },
                  { label: t('users.language'), value: t(`users.languages.${user.language}`) },
                  { label: t('users.columns.createdAt'), value: formatDate(user.createdAt) },
                  ...(user.adminRole ? [{ label: t('users.adminRole'), value: t(`common:roles.adminRoles.${user.adminRole}`) }] : []),
                  { label: t('users.id'), value: <span className="font-mono text-sm">{user.id}</span> },
                ]}
              />
            </CardBody>
          </Card>

          <Card>
            <CardHeader title={t('users.bookings')} subtitle={t('users.count', { count: data.bookings.length })} />
            <div className="mt-4">
              <DataTable
                rows={data.bookings}
                columns={bookingColumns}
                rowKey={(b) => b.id}
                rowHref={can('bookings') ? (b) => ADMIN_PATHS.booking(b.id) : undefined}
                pageSize={5}
                empty={<EmptyState title={t('users.noBookings')} className="py-8" />}
              />
            </div>
          </Card>

          <Card>
            <CardHeader title={t('users.claims')} subtitle={t('users.count', { count: data.claims.length })} />
            <div className="mt-4">
              <DataTable
                rows={data.claims}
                columns={claimColumns}
                rowKey={(c) => c.id}
                rowHref={can('claims') ? (c) => ADMIN_PATHS.claim(c.id) : undefined}
                pageSize={5}
                empty={<EmptyState title={t('users.noClaims')} className="py-8" />}
              />
            </div>
          </Card>
        </div>

        <div className="space-y-6">
          {user.partner && (
            <Card>
              <CardHeader title={t('users.partnerProfile')} />
              <CardBody className="space-y-4">
                <p className="font-semibold text-navy-700">{user.partner.companyName}</p>
                <ActivityBadges activities={user.partner.activities} />
                {can('partners') && (
                  <Button variant="outline" size="sm" icon={faHandshake} to={ADMIN_PATHS.partner(user.id)}>
                    {t('users.openPartner')}
                  </Button>
                )}
              </CardBody>
            </Card>
          )}
          <AuditTrail objectId={user.id} />
        </div>
      </div>

      <ReasonDialog
        open={statusDialog.isOpen}
        onClose={statusDialog.close}
        onConfirm={(reason) => statusDialog.value && statusMutation.mutate({ id: user.id, status: statusDialog.value, reason })}
        title={t(statusDialog.value === 'active' ? 'users.dialogs.enableTitle' : 'users.dialogs.disableTitle', { name })}
        confirmLabel={t(statusDialog.value === 'active' ? 'users.actions.enable' : 'users.actions.disable')}
        tone={statusDialog.value === 'active' ? 'primary' : 'danger'}
        loading={statusMutation.isPending}
      >
        {t(statusDialog.value === 'active' ? 'users.dialogs.enableBody' : 'users.dialogs.disableBody', { name })}
      </ReasonDialog>

      <AdminConfirm
        open={resetDialog.isOpen}
        onClose={resetDialog.close}
        onConfirm={() => resetMutation.mutate()}
        title={t('users.dialogs.resetTitle')}
        confirmLabel={t('users.actions.resetPassword')}
        loading={resetMutation.isPending}
      >
        <p className="text-sm text-navy-500">{t('users.dialogs.resetBody', { email: user.email })}</p>
      </AdminConfirm>
    </>
  )
}
