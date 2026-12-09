import { faCheck, faFloppyDisk, faPen, faPlus, faRotateLeft, faTrashCan, faUserPen } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useCurrentUser } from '@/auth/AuthProvider'
import { ADMIN_MODULES, normalizeLevels, PERMISSION_LEVELS, type AdminModule, type PermissionLevel } from '@/auth/permissions'
import { SelectField } from '@/components/forms/inputs'
import { Alert } from '@/components/ui/Alert'
import { Avatar } from '@/components/ui/Avatar'
import { Badge, StatusBadge } from '@/components/ui/Badge'
import { Button, IconButton } from '@/components/ui/Button'
import { Card, CardHeader } from '@/components/ui/Card'
import { DataTable, type Column } from '@/components/ui/DataTable'
import { PageHeader } from '@/components/ui/PageHeader'
import { QueryState } from '@/components/ui/QueryState'
import type { AdminRoleRecord, AuthUser } from '@/domain/types'
import { cn } from '@/lib/cn'
import { USE_MOCKS } from '@/mocks/mock'
import { AdminConfirm, ReasonDialog } from '../components/Dialogs'
import { pick, useDataLang } from '../components/platform/LangSwitch'
import { RoleFormDialog } from '../components/platform/RoleFormDialog'
import { TextCell } from '../components/Thumb'
import { ADMIN_QK, useAdminMutation, useDialog } from '../hooks'
import { assignAdminRole, deleteRole, fetchAdmins, fetchPermissions, fetchRoles, savePermissionMatrix, type PermissionMatrix } from '../services/roles'

/** Bascule d'un niveau : tout niveau implique « consulter » ; retirer « consulter » retire tout */
function toggleLevel(levels: readonly string[], level: PermissionLevel): PermissionLevel[] {
  const has = levels.includes(level)
  if (level === 'view') return has ? [] : ['view']
  return normalizeLevels(has ? levels.filter((l) => l !== level) : [...levels, level])
}

/** Nom d'un rôle dans la langue courante, avec repli sur les libellés des rôles système */
function useRoleLabel(roles: AdminRoleRecord[] | undefined) {
  const { t } = useTranslation('admin')
  const lang = useDataLang()
  return (key: string) => {
    const role = roles?.find((r) => r.key === key)
    return role ? pick(role.name, lang) : t(`common:roles.adminRoles.${key}`, { defaultValue: key })
  }
}

// Rôles et permissions (CDC §6, §16.6) : rôles système et personnalisés, matrice modules × rôles (cinq niveaux), équipe
export function RolesPage() {
  const { t } = useTranslation('admin')
  const me = useCurrentUser()
  // Seul le super administrateur gère les rôles et la matrice (l'API l'exige aussi)
  const isSuper = me.adminRole === 'superAdmin'
  const lang = useDataLang()
  const permissionsQuery = useQuery({ queryKey: [ADMIN_QK, 'roles', 'permissions'], queryFn: fetchPermissions })
  const rolesQuery = useQuery({ queryKey: [ADMIN_QK, 'roles', 'list'], queryFn: fetchRoles })
  const [draft, setDraft] = useState<PermissionMatrix | null>(null)
  const roleForm = useDialog<AdminRoleRecord | 'new'>()
  const removing = useDialog<AdminRoleRecord>()

  const save = useAdminMutation(savePermissionMatrix, { success: t('roles.saved'), onSuccess: () => setDraft(null) })
  const remove = useAdminMutation((key: string, actor) => deleteRole(key, actor), { success: t('roles.deleted'), onSuccess: removing.close })

  const roles = rolesQuery.data ?? []
  const roleColumns: Column<AdminRoleRecord>[] = [
    {
      key: 'name',
      header: t('roles.role'),
      sortValue: (r) => pick(r.name, lang),
      cell: (r) => <TextCell title={pick(r.name, lang)} subtitle={<span className="font-mono">{r.key}</span>} />,
    },
    { key: 'description', header: t('roles.fields.description'), hideBelow: 'md', className: 'max-w-md', cell: (r) => (r.description ? <span className="line-clamp-2 text-sm text-navy-500">{pick(r.description, lang)}</span> : t('common.none')) },
    {
      key: 'kind',
      header: t('common.status'),
      hideBelow: 'sm',
      sortValue: (r) => Number(r.system),
      cell: (r) => (r.system ? <Badge tone="info">{t('roles.system')}</Badge> : <Badge tone="brand">{t('roles.custom')}</Badge>),
    },
    { key: 'users', header: t('roles.usersCount'), align: 'right', sortValue: (r) => r.usersCount, cell: (r) => r.usersCount },
  ]
  if (isSuper)
    roleColumns.push({
      key: 'actions',
      header: t('common.actions'),
      align: 'right',
      cell: (r) => {
        const blocked = r.system ? t('roles.cannotDeleteSystem') : r.usersCount > 0 ? t('roles.cannotDeleteUsed', { count: r.usersCount }) : undefined
        return (
          <div className="flex justify-end gap-1">
            <IconButton icon={faPen} label={t('roles.editRole')} onClick={() => roleForm.open(r)} />
            <IconButton icon={faTrashCan} label={blocked ?? t('common:actions.delete')} disabled={Boolean(blocked)} onClick={() => removing.open(r)} className="hover:bg-red-50 hover:text-red-600" />
          </div>
        )
      },
    })

  return (
    <>
      <PageHeader
        title={t('roles.title')}
        subtitle={t('roles.subtitle')}
        actions={
          isSuper && (
            <>
              {draft && (
                <>
                  <Button variant="outline" icon={faRotateLeft} onClick={() => setDraft(null)} disabled={save.isPending}>
                    {t('common:actions.cancel')}
                  </Button>
                  <Button icon={faFloppyDisk} loading={save.isPending} onClick={() => save.mutate(draft)}>
                    {t('common:actions.save')}
                  </Button>
                </>
              )}
              {!draft && (
                <Button icon={faPlus} onClick={() => roleForm.open('new')}>
                  {t('roles.createRole')}
                </Button>
              )}
            </>
          )
        }
      />

      {USE_MOCKS && (
        <Alert tone="warning" title={t('roles.warningTitle')} className="mb-6">
          {t('roles.warningBody')}
        </Alert>
      )}
      {!isSuper && <Alert tone="info" className="mb-6" title={t('roles.superAdminOnly')} />}

      <Card className="mb-8">
        <CardHeader title={t('roles.rolesTitle')} subtitle={t('roles.rolesSubtitle')} />
        <div className="mt-4">
          <QueryState query={rolesQuery}>{(rows) => <DataTable rows={rows} columns={roleColumns} rowKey={(r) => r.key} pageSize={0} />}</QueryState>
        </div>
      </Card>

      <Card className="mb-8">
        <CardHeader title={t('roles.matrixTitle')} subtitle={isSuper ? t('roles.matrixSubtitle') : t('roles.matrixReadOnly')} />
        <div className="flex flex-wrap gap-x-5 gap-y-1 px-5 pt-3 text-xs text-navy-400 sm:px-6">
          {PERMISSION_LEVELS.map((l) => (
            <span key={l} className="inline-flex items-center gap-1.5">
              <span className="grid size-5 place-items-center rounded bg-navy-700 text-[0.625rem] font-bold text-white">{t(`roles.levelsShort.${l}`)}</span>
              {t(`roles.levels.${l}`)}
            </span>
          ))}
        </div>
        <QueryState query={permissionsQuery}>
          {(data) => {
            const current = draft ?? data.matrix
            const modules = (data.modules?.length ? data.modules : ADMIN_MODULES) as AdminModule[]
            const levels = data.levels?.length ? data.levels : PERMISSION_LEVELS
            const toggle = (role: string, module: AdminModule, level: PermissionLevel) => {
              const next = structuredClone(current)
              next[role] = { ...next[role], [module]: toggleLevel(next[role]?.[module] ?? [], level) }
              setDraft(next)
            }
            return (
              <div className="mt-3 overflow-x-auto">
                <table className="w-full min-w-[64rem] text-sm">
                  <thead>
                    <tr className="border-b border-navy-100 text-xs tracking-wide text-navy-400 uppercase">
                      <th scope="col" className="sticky left-0 bg-white px-5 py-3 text-left font-semibold">
                        {t('roles.module')}
                      </th>
                      {data.roles.map((r) => (
                        <th key={r.key} scope="col" className="px-3 py-3 text-center font-semibold normal-case">
                          <span className="block text-navy-700">{pick(r.name, lang)}</span>
                          {!r.system && <span className="block text-[0.6875rem] font-normal text-navy-400">{t('roles.custom')}</span>}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {modules.map((m) => (
                      <tr key={m} className="border-b border-navy-50 last:border-0">
                        <th scope="row" className="sticky left-0 bg-white px-5 py-3 text-left font-medium">
                          <span className="block text-navy-700">{t(`roles.modules.${m}`)}</span>
                          <span className="block text-xs font-normal text-navy-400">{t(`roles.moduleHints.${m}`)}</span>
                        </th>
                        {data.roles.map((r) => {
                          const granted = current[r.key]?.[m] ?? []
                          return (
                            <td key={r.key} className="px-3 py-2">
                              <div className="flex justify-center gap-1">
                                {levels.map((l) => {
                                  const active = granted.includes(l)
                                  const label = t('roles.cellLabel', { level: t(`roles.levels.${l}`), module: t(`roles.modules.${m}`), role: pick(r.name, lang) })
                                  return (
                                    <label key={l} title={label} className={cn('flex flex-col items-center gap-0.5 rounded-lg px-1 py-1 text-[0.625rem] font-bold', isSuper ? 'cursor-pointer hover:bg-navy-50' : 'cursor-default', active ? 'text-navy-700' : 'text-navy-300')}>
                                      {isSuper ? (
                                        <input type="checkbox" aria-label={label} checked={active} onChange={() => toggle(r.key, m, l)} className="size-4 cursor-pointer rounded accent-navy-700" />
                                      ) : (
                                        <span aria-label={active ? label : undefined} className={cn('grid size-4 place-items-center rounded', active ? 'bg-navy-700 text-white' : 'bg-navy-50')}>
                                          {active && <FontAwesomeIcon icon={faCheck} className="text-[0.55rem]" />}
                                        </span>
                                      )}
                                      {t(`roles.levelsShort.${l}`)}
                                    </label>
                                  )
                                })}
                              </div>
                            </td>
                          )
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          }}
        </QueryState>
      </Card>

      <AdminsCard roles={roles} canAssign={isSuper} />

      <RoleFormDialog open={roleForm.isOpen} onClose={roleForm.close} initial={roleForm.value === 'new' ? undefined : (roleForm.value ?? undefined)} roles={roles} />
      <AdminConfirm
        open={removing.isOpen}
        onClose={removing.close}
        onConfirm={() => removing.value && remove.mutate(removing.value.key)}
        title={t('roles.deleteTitle')}
        tone="danger"
        confirmLabel={t('common:actions.delete')}
        loading={remove.isPending}
      >
        <p className="text-sm text-navy-500">{t('roles.deleteBody', { name: removing.value ? pick(removing.value.name, lang) : '' })}</p>
      </AdminConfirm>
    </>
  )
}

/** Liste des administrateurs et attribution d'un rôle (clé système ou personnalisée) */
function AdminsCard({ roles, canAssign }: { roles: AdminRoleRecord[]; canAssign: boolean }) {
  const { t } = useTranslation('admin')
  const me = useCurrentUser()
  const roleLabel = useRoleLabel(roles)
  const query = useQuery({ queryKey: [ADMIN_QK, 'roles', 'admins'], queryFn: fetchAdmins })
  const dialog = useDialog<AuthUser>()
  const [role, setRole] = useState('support')
  const assign = useAdminMutation(assignAdminRole, { success: t('roles.assigned'), onSuccess: dialog.close })

  const openAssign = (u: AuthUser) => {
    setRole(u.adminRole ?? roles[0]?.key ?? 'support')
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
      cell: (u) => (u.adminRole ? <Badge tone="brand">{roleLabel(u.adminRole)}</Badge> : t('common.none')),
    },
    { key: 'status', header: t('common.status'), hideBelow: 'sm', cell: (u) => <StatusBadge family="account" status={u.status} /> },
    {
      key: 'actions',
      header: t('common.actions'),
      align: 'right',
      cell: (u) =>
        canAssign && u.id !== me.id ? (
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
        extra={<SelectField label={t('roles.newRole')} value={role} onChange={(e) => setRole(e.target.value)} options={roles.map((r) => ({ value: r.key, label: roleLabel(r.key) }))} />}
      >
        {t('roles.assignBody')}
      </ReasonDialog>
    </Card>
  )
}
