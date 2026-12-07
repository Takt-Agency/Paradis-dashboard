import { faFloppyDisk, faRotateLeft, faUserPen } from '@fortawesome/free-solid-svg-icons'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useCurrentUser } from '@/auth/AuthProvider'
import type { AccessLevel, AdminModule } from '@/auth/permissions'
import { SelectField } from '@/components/forms/inputs'
import { Alert } from '@/components/ui/Alert'
import { Avatar } from '@/components/ui/Avatar'
import { Badge, StatusBadge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardHeader } from '@/components/ui/Card'
import { DataTable, type Column } from '@/components/ui/DataTable'
import { PageHeader } from '@/components/ui/PageHeader'
import { QueryState } from '@/components/ui/QueryState'
import type { AdminRole, AuthUser } from '@/domain/types'
import { cn } from '@/lib/cn'
import { ReasonDialog } from '../components/Dialogs'
import { ADMIN_QK, useAdminMutation, useCan, useDialog } from '../hooks'
import { assignAdminRole, fetchAdmins, fetchRoleMatrix, saveRoleMatrix } from '../services/roles'
import type { RoleMatrix } from '../types'

const ADMIN_ROLES: AdminRole[] = ['superAdmin', 'admin', 'manager', 'support', 'realEstate', 'finance']
const MODULES: AdminModule[] = [
  'dashboard', 'users', 'partners', 'partnerUnblock', 'catalog', 'bookings', 'penalties', 'rentals',
  'claims', 'assistant', 'payments', 'referential', 'notifications', 'roles', 'audit',
]
const LEVELS: AccessLevel[] = ['view', 'manage', 'validate']

/** Bascule d'un niveau : gérer / valider impliquent consulter ; retirer consulter retire tout */
function toggleLevel(levels: AccessLevel[], level: AccessLevel): AccessLevel[] {
  const has = levels.includes(level)
  if (level === 'view') return has ? [] : ['view']
  const next = has ? levels.filter((l) => l !== level) : [...new Set<AccessLevel>(['view', ...levels, level])]
  return LEVELS.filter((l) => next.includes(l))
}

// Rôles et permissions (CDC §16.6) : matrice modules × rôles, administrateurs et attribution des rôles
export function RolesPage() {
  const { t } = useTranslation('admin')
  const can = useCan()
  const canManage = can('roles', 'manage')
  const matrixQuery = useQuery({ queryKey: [ADMIN_QK, 'roles', 'matrix'], queryFn: fetchRoleMatrix })
  const [draft, setDraft] = useState<RoleMatrix | null>(null)

  const save = useAdminMutation((matrix: RoleMatrix, actor) => saveRoleMatrix(matrix, actor), {
    success: t('roles.saved'),
    onSuccess: () => setDraft(null),
  })

  return (
    <>
      <PageHeader
        title={t('roles.title')}
        subtitle={t('roles.subtitle')}
        actions={
          canManage &&
          draft && (
            <>
              <Button variant="outline" icon={faRotateLeft} onClick={() => setDraft(null)} disabled={save.isPending}>
                {t('common:actions.cancel')}
              </Button>
              <Button icon={faFloppyDisk} loading={save.isPending} onClick={() => save.mutate(draft)}>
                {t('common:actions.save')}
              </Button>
            </>
          )
        }
      />

      <Alert tone="warning" title={t('roles.warningTitle')} className="mb-6">
        {t('roles.warningBody')}
      </Alert>

      <Card className="mb-8">
        <CardHeader title={t('roles.matrixTitle')} subtitle={t('roles.matrixSubtitle')} />
        <div className="flex flex-wrap gap-x-5 gap-y-1 px-5 pt-3 text-xs text-navy-400 sm:px-6">
          {LEVELS.map((l) => (
            <span key={l} className="inline-flex items-center gap-1.5">
              <LevelChip level={l} active />
              {t(`roles.levels.${l}`)}
            </span>
          ))}
        </div>
        <QueryState query={matrixQuery}>
          {(matrix) => {
            const current = draft ?? matrix
            const toggle = (role: AdminRole, module: AdminModule, level: AccessLevel) => {
              const next = structuredClone(current)
              next[role][module] = toggleLevel(next[role][module], level)
              setDraft(next)
            }
            return (
              <div className="mt-3 overflow-x-auto">
                <table className="w-full min-w-[56rem] text-sm">
                  <thead>
                    <tr className="border-b border-navy-100 text-xs tracking-wide text-navy-400 uppercase">
                      <th scope="col" className="sticky left-0 bg-white px-5 py-3 text-left font-semibold">
                        {t('roles.module')}
                      </th>
                      {ADMIN_ROLES.map((r) => (
                        <th key={r} scope="col" className="px-3 py-3 text-center font-semibold normal-case">
                          {t(`common:roles.adminRoles.${r}`)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {MODULES.map((m) => (
                      <tr key={m} className="border-b border-navy-50 last:border-0">
                        <th scope="row" className="sticky left-0 bg-white px-5 py-3 text-left font-medium">
                          <span className="block text-navy-700">{t(`roles.modules.${m}`)}</span>
                          <span className="block text-xs font-normal text-navy-400">{t(`roles.moduleHints.${m}`)}</span>
                        </th>
                        {ADMIN_ROLES.map((r) => (
                          <td key={r} className="px-3 py-3">
                            <div className="flex justify-center gap-1">
                              {LEVELS.map((l) => {
                                const active = current[r][m].includes(l)
                                const label = t('roles.cellLabel', {
                                  level: t(`roles.levels.${l}`),
                                  module: t(`roles.modules.${m}`),
                                  role: t(`common:roles.adminRoles.${r}`),
                                })
                                return canManage ? (
                                  <button key={l} type="button" aria-pressed={active} aria-label={label} title={label} onClick={() => toggle(r, m, l)}>
                                    <LevelChip level={l} active={active} interactive />
                                  </button>
                                ) : (
                                  <span key={l} title={label}>
                                    <LevelChip level={l} active={active} />
                                    <span className="sr-only">{active ? label : ''}</span>
                                  </span>
                                )
                              })}
                            </div>
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          }}
        </QueryState>
      </Card>

      <AdminsCard />
    </>
  )
}

const CHIP_TONES: Record<AccessLevel, string> = {
  view: 'bg-sky-100 text-sky-700',
  manage: 'bg-navy-700 text-white',
  validate: 'bg-brand-500 text-white',
}

/** Pastille C / G / V d'un niveau d'accès */
function LevelChip({ level, active, interactive }: { level: AccessLevel; active: boolean; interactive?: boolean }) {
  const { t } = useTranslation('admin')
  return (
    <span
      aria-hidden
      className={cn(
        'grid size-7 place-items-center rounded-lg text-[0.6875rem] font-bold transition-colors',
        active ? CHIP_TONES[level] : 'bg-navy-50 text-navy-200',
        interactive && 'hover:ring-2 hover:ring-turquoise-500',
      )}
    >
      {t(`roles.levelsShort.${level}`)}
    </span>
  )
}

/** Liste des administrateurs et attribution d'un rôle */
function AdminsCard() {
  const { t } = useTranslation('admin')
  const me = useCurrentUser()
  const can = useCan()
  const query = useQuery({ queryKey: [ADMIN_QK, 'roles', 'admins'], queryFn: fetchAdmins })
  const dialog = useDialog<AuthUser>()
  const [role, setRole] = useState<AdminRole>('support')
  const assign = useAdminMutation(assignAdminRole, { success: t('roles.assigned'), onSuccess: dialog.close })

  const openAssign = (u: AuthUser) => {
    setRole(u.adminRole ?? 'support')
    dialog.open(u)
  }

  const columns: Column<AuthUser>[] = [
    {
      key: 'name',
      header: t('common.name'),
      sortValue: (u) => u.lastName,
      cell: (u) => (
        <div className="flex items-center gap-3">
          <Avatar name={`${u.firstName} ${u.lastName}`} src={u.avatarUrl} className="size-9" />
          <div className="min-w-0">
            <p className="truncate font-semibold text-navy-700">
              {u.firstName} {u.lastName}
              {u.id === me.id && <span className="ml-2 text-xs font-normal text-navy-400">{t('roles.you')}</span>}
            </p>
            <p className="truncate text-xs text-navy-400">{u.email}</p>
          </div>
        </div>
      ),
    },
    {
      key: 'role',
      header: t('roles.role'),
      sortValue: (u) => u.adminRole ?? '',
      cell: (u) => (u.adminRole ? <Badge tone="brand">{t(`common:roles.adminRoles.${u.adminRole}`)}</Badge> : t('common.none')),
    },
    { key: 'status', header: t('common.status'), hideBelow: 'sm', cell: (u) => <StatusBadge family="account" status={u.status} /> },
    {
      key: 'actions',
      header: t('common.actions'),
      align: 'right',
      cell: (u) =>
        can('roles', 'manage') && u.id !== me.id ? (
          <Button size="sm" variant="outline" icon={faUserPen} onClick={() => openAssign(u)}>
            {t('roles.assign')}
          </Button>
        ) : null,
    },
  ]

  const target = dialog.value
  return (
    <Card>
      <CardHeader title={t('roles.adminsTitle')} subtitle={t('roles.adminsSubtitle')} />
      <div className="mt-4">
        <QueryState query={query}>{(admins) => <DataTable rows={admins} columns={columns} rowKey={(u) => u.id} pageSize={0} />}</QueryState>
      </div>
      <ReasonDialog
        open={dialog.isOpen}
        onClose={dialog.close}
        title={t('roles.assignTitle', { name: target ? `${target.firstName} ${target.lastName}` : '' })}
        confirmLabel={t('roles.assign')}
        required={false}
        loading={assign.isPending}
        disabled={!target || target.adminRole === role}
        onConfirm={(reason) => target && assign.mutate({ userId: target.id, role, reason })}
        extra={
          <SelectField
            label={t('roles.newRole')}
            value={role}
            onChange={(e) => setRole(e.target.value as AdminRole)}
            options={ADMIN_ROLES.map((r) => ({ value: r, label: t(`common:roles.adminRoles.${r}`) }))}
          />
        }
      >
        {t('roles.assignBody')}
      </ReasonDialog>
    </Card>
  )
}
