import { ADMIN_MODULES, normalizeLevels, PERMISSION_LEVELS, type AdminModule, type PermissionLevel } from '@/auth/permissions'
import type { AdminRole, AdminRoleRecord, AuthUser, LocalizedText } from '@/domain/types'
import { api, fetchAll } from '@/lib/api'
import { toAuthUser, type ApiUserRow } from './users'
import { users } from '@/mocks/db'
import { mockError, mockResponse, USE_MOCKS } from '@/mocks/mock'
import { adminRoles } from '@/mocks/platform'
import type { Actor } from '../types'
import { logAudit } from './audit'

// Rôles du back-office et matrice des permissions (CDC §6, §16.6) : rôles système et personnalisés,
// cinq niveaux par module (view, create, edit, delete, validate).

/** { rôle: { module: niveaux } } */
export type PermissionMatrix = Record<string, Partial<Record<AdminModule, PermissionLevel[]>>>

export type PermissionsResponse = {
  modules: AdminModule[]
  levels: PermissionLevel[]
  roles: { key: string; name: LocalizedText; system: boolean }[]
  matrix: PermissionMatrix
}

/** Clé d'un rôle : lettre minuscule puis 2 à 30 lettres ou chiffres (comme l'API) */
export const ROLE_KEY_PATTERN = /^[a-z][a-zA-Z0-9]{2,30}$/

const mockUsersCount = (key: string) => users.filter((u) => u.roles.includes('admin') && u.adminRole === key).length
const withUsers = (r: AdminRoleRecord): AdminRoleRecord => ({ ...r, usersCount: mockUsersCount(r.key) })

export async function fetchRoles(): Promise<AdminRoleRecord[]> {
  if (USE_MOCKS) return mockResponse(adminRoles.map(withUsers), 200)
  const { data } = await api.get<AdminRoleRecord[]>('/admin/roles')
  return data
}

export async function fetchPermissions(): Promise<PermissionsResponse> {
  if (USE_MOCKS)
    return mockResponse(
      {
        modules: ADMIN_MODULES,
        levels: PERMISSION_LEVELS,
        roles: adminRoles.map((r) => ({ key: r.key, name: r.name, system: r.system })),
        matrix: Object.fromEntries(adminRoles.map((r) => [r.key, r.permissions])) as PermissionMatrix,
      },
      200,
    )
  const { data } = await api.get<PermissionsResponse>('/admin/permissions')
  return data
}

/** Enregistre la matrice complète (démo : copie locale, les droits effectifs restent ceux du compte connecté) */
export async function savePermissionMatrix(matrix: PermissionMatrix, actor: Actor): Promise<PermissionMatrix> {
  if (USE_MOCKS) {
    for (const role of adminRoles) {
      const perms = matrix[role.key]
      if (perms) role.permissions = Object.fromEntries(Object.entries(perms).map(([m, levels]) => [m, normalizeLevels(levels ?? [])]))
    }
    logAudit(actor, 'rolesUpdate', { type: 'role', id: 'matrix', label: 'Matrice des permissions' })
    return mockResponse(matrix)
  }
  await api.put('/admin/permissions', { matrix })
  return (await fetchPermissions()).matrix
}

export type RoleInput = {
  key: string
  name: LocalizedText
  description?: LocalizedText
  permissions?: Partial<Record<AdminModule, PermissionLevel[]>>
}

export async function createRole(input: RoleInput, actor: Actor): Promise<AdminRoleRecord> {
  if (USE_MOCKS) {
    if (actor.id && users.find((u) => u.id === actor.id)?.adminRole !== 'superAdmin') return mockError('notAllowed')
    if (adminRoles.some((r) => r.key === input.key)) return mockError('roleKeyTaken')
    const role: AdminRoleRecord = {
      key: input.key,
      name: input.name,
      description: input.description,
      system: false,
      usersCount: 0,
      permissions: Object.fromEntries(Object.entries(input.permissions ?? {}).map(([m, levels]) => [m, normalizeLevels(levels ?? [])])),
    }
    adminRoles.push(role)
    logAudit(actor, 'rolesUpdate', { type: 'role', id: role.key, label: role.name.fr })
    return mockResponse(role)
  }
  try {
    const { data } = await api.post<AdminRoleRecord>('/admin/roles', input)
    return data
  } catch (error) {
    if ((error as { code?: string }).code === 'conflict') (error as { code?: string }).code = 'roleKeyTaken'
    throw error
  }
}

export async function updateRole({ key, ...patch }: { key: string } & Partial<Omit<RoleInput, 'key'>>, actor: Actor): Promise<AdminRoleRecord> {
  if (USE_MOCKS) {
    const role = adminRoles.find((r) => r.key === key)
    if (!role) return mockError('notFound')
    if (patch.name) role.name = patch.name
    if (patch.description !== undefined) role.description = patch.description
    if (patch.permissions) role.permissions = Object.fromEntries(Object.entries(patch.permissions).map(([m, levels]) => [m, normalizeLevels(levels ?? [])]))
    logAudit(actor, 'rolesUpdate', { type: 'role', id: key, label: role.name.fr })
    return mockResponse(withUsers(role))
  }
  const { data } = await api.patch<AdminRoleRecord>(`/admin/roles/${key}`, patch)
  return data
}

export async function deleteRole(key: string, actor: Actor) {
  if (USE_MOCKS) {
    const i = adminRoles.findIndex((r) => r.key === key)
    if (i < 0) return mockError('notFound')
    if (adminRoles[i].system || mockUsersCount(key) > 0) return mockError('invalidState')
    const [removed] = adminRoles.splice(i, 1)
    logAudit(actor, 'rolesUpdate', { type: 'role', id: key, label: removed.name.fr })
    return mockResponse(null)
  }
  await api.delete(`/admin/roles/${key}`)
}

/** Comptes de l'équipe Paradis Direct */
export async function fetchAdmins(): Promise<AuthUser[]> {
  if (USE_MOCKS) return mockResponse(users.filter((u) => u.roles.includes('admin')), 200)
  return (await fetchAll<ApiUserRow>('/admin/staff')).map(toAuthUser)
}

/** `role` : clé d'un rôle système ou personnalisé */
export async function assignAdminRole({ userId, role, reason }: { userId: string; role: string; reason?: string }, actor: Actor) {
  if (USE_MOCKS) {
    const user = users.find((u) => u.id === userId)
    if (!user) return mockError('notFound')
    // On ne modifie pas son propre rôle (évite de se retirer l'accès)
    if (user.id === actor.id) return mockError('notAllowed')
    user.adminRole = role as AdminRole
    logAudit(actor, 'adminRoleAssign', { type: 'user', id: user.id, label: `${user.firstName} ${user.lastName}` }, reason)
    return mockResponse(user)
  }
  await api.patch(`/admin/staff/${userId}/role`, { adminRole: role })
}
