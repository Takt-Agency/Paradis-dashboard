import type { AdminRole, AuthUser } from '@/domain/types'
import { api } from '@/lib/api'
import { users } from '@/mocks/db'
import { mockError, mockResponse, USE_MOCKS } from '@/mocks/mock'
import { roleMatrix } from '../mocks'
import type { Actor, RoleMatrix } from '../types'
import { logAudit } from './audit'

// Rôles du back-office et matrice des permissions (CDC §16.6)

export async function fetchRoleMatrix(): Promise<RoleMatrix> {
  if (USE_MOCKS) return mockResponse(roleMatrix, 200)
  const { data } = await api.get<RoleMatrix>('/permissions')
  return data
}

/** Démo : modifie la copie locale ; les droits effectifs restent ceux de ADMIN_PERMISSIONS */
export async function saveRoleMatrix(matrix: RoleMatrix, actor: Actor): Promise<RoleMatrix> {
  if (USE_MOCKS) {
    Object.assign(roleMatrix, structuredClone(matrix))
    logAudit(actor, 'rolesUpdate', { type: 'role', id: 'matrix', label: 'Matrice des permissions' })
    return mockResponse(roleMatrix)
  }
  const { data } = await api.put<RoleMatrix>('/permissions', matrix)
  return data
}

/** Comptes de l'équipe Paradis Direct */
export async function fetchAdmins(): Promise<AuthUser[]> {
  if (USE_MOCKS) return mockResponse(users.filter((u) => u.roles.includes('admin')), 200)
  const { data } = await api.get<AuthUser[]>('/users', { params: { role: 'admin' } })
  return data
}

export async function assignAdminRole({ userId, role, reason }: { userId: string; role: AdminRole; reason?: string }, actor: Actor) {
  if (USE_MOCKS) {
    const user = users.find((u) => u.id === userId)
    if (!user) return mockError('notFound')
    // On ne modifie pas son propre rôle (évite de se retirer l'accès)
    if (user.id === actor.id) return mockError('notAllowed')
    user.adminRole = role
    logAudit(actor, 'adminRoleAssign', { type: 'user', id: user.id, label: `${user.firstName} ${user.lastName}` }, reason)
    return mockResponse(user)
  }
  const { data } = await api.put<AuthUser>(`/roles/${role}/members/${userId}`, { reason })
  return data
}
