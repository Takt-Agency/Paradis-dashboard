import type { AuthUser, Booking, Claim } from '@/domain/types'
import { api } from '@/lib/api'
import { bookings, claims, fullName, users } from '@/mocks/db'
import { mockError, mockResponse, USE_MOCKS } from '@/mocks/mock'
import type { Actor } from '../types'
import { logAudit } from './audit'

// Comptes utilisateurs (CDC §16.2) : liste, fiche, activation, réinitialisation du mot de passe

export type UserDetail = { user: AuthUser; bookings: Booking[]; claims: Claim[] }

export async function fetchUsers(): Promise<AuthUser[]> {
  if (USE_MOCKS) return mockResponse([...users].sort((a, b) => b.createdAt.localeCompare(a.createdAt)), 250)
  const { data } = await api.get<AuthUser[]>('/users')
  return data
}

export async function fetchUser(id: string): Promise<UserDetail | null> {
  if (USE_MOCKS) {
    const user = users.find((u) => u.id === id)
    if (!user) return mockResponse(null)
    return mockResponse({
      user,
      bookings: bookings.filter((b) => b.clientId === id).sort((a, b) => b.checkIn.localeCompare(a.checkIn)),
      claims: claims.filter((c) => c.clientId === id).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    })
  }
  const { data } = await api.get<UserDetail>(`/users/${id}`)
  return data
}

/** Active ou désactive un compte (motif obligatoire, journalisé) */
export async function setUserStatus({ id, status, reason }: { id: string; status: 'active' | 'disabled'; reason: string }, actor: Actor) {
  if (USE_MOCKS) {
    const user = users.find((u) => u.id === id)
    if (!user) return mockError('notFound')
    if (user.id === actor.id) return mockError('notAllowed')
    user.status = status
    logAudit(actor, status === 'active' ? 'userEnable' : 'userDisable', { type: 'user', id, label: fullName(user) }, reason)
    return mockResponse(user)
  }
  const { data } = await api.post<AuthUser>(`/users/${id}/${status === 'active' ? 'enable' : 'disable'}`, { reason })
  return data
}

/** Envoie un email de réinitialisation du mot de passe */
export async function resetUserPassword(id: string, actor: Actor) {
  if (USE_MOCKS) {
    const user = users.find((u) => u.id === id)
    if (!user) return mockError('notFound')
    logAudit(actor, 'userResetPassword', { type: 'user', id, label: fullName(user) })
    return mockResponse({ email: user.email })
  }
  const { data } = await api.post<{ email: string }>(`/users/${id}/reset-password`)
  return data
}
