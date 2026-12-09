import type { AuthUser, Booking, Claim } from '@/domain/types'
import { api, fetchAll, fetchPage, type ListParams, type Paginated } from '@/lib/api'
import { bookings, claims, fullName, users } from '@/mocks/db'
import { inFilter, mockError, mockPage, mockResponse, USE_MOCKS } from '@/mocks/mock'
import type { Actor } from '../types'
import { logAudit } from './audit'

// Comptes utilisateurs (CDC §16.2) : liste, fiche, activation, réinitialisation du mot de passe

export type UserDetail = { user: AuthUser; bookings: Booking[]; claims: Claim[] }

/** Ligne utilisateur de l'API (/admin/users) */
export type ApiUserRow = Omit<AuthUser, 'partner'> & {
  partner?: { companyName: string; activities: NonNullable<AuthUser['partner']>['activities']; cancellationCount?: number; cancellationTolerance?: number }
}

/** Ligne API → AuthUser (compteur d'annulations : fiche partenaire uniquement) */
export const toAuthUser = (u: ApiUserRow): AuthUser => ({
  ...u,
  partner: u.partner ? { cancellationCount: 0, cancellationTolerance: 3, ...u.partner } : undefined,
})

export async function fetchUsers(): Promise<AuthUser[]> {
  if (USE_MOCKS) return mockResponse([...users].sort((a, b) => b.createdAt.localeCompare(a.createdAt)), 250)
  return (await fetchAll<ApiUserRow>('/admin/users', { sort: '-createdAt' })).map(toAuthUser)
}

/** Filtres de la liste (comme l'API) : ?role=client,partner&status=active */
const filterUsers = (params: ListParams) =>
  users.filter((u) => inFilter(params.status, u.status) && (!params.role || u.roles.some((r) => inFilter(params.role, r))))
const userSorters = {
  createdAt: (u: AuthUser) => u.createdAt,
  name: (u: AuthUser) => `${u.lastName} ${u.firstName}`,
  email: (u: AuthUser) => u.email,
  lastLoginAt: (u: AuthUser) => u.createdAt,
}

/** Une page de la liste : tri (createdAt, name, email, lastLoginAt), recherche et filtres côté serveur */
export async function fetchUsersPage(params: ListParams): Promise<Paginated<AuthUser>> {
  if (USE_MOCKS)
    return mockPage(filterUsers(params), params, {
      search: (u) => [u.firstName, u.lastName, `${u.firstName} ${u.lastName}`, u.email, u.phone, u.partner?.companyName],
      sorters: userSorters,
      defaultSort: '-createdAt',
    })
  const page = await fetchPage<ApiUserRow>('/admin/users', { sort: '-createdAt', ...params })
  return { ...page, items: page.items.map(toAuthUser) }
}

/** Toutes les lignes correspondant aux filtres (export CSV) */
export async function fetchUsersFiltered(params: ListParams): Promise<AuthUser[]> {
  if (USE_MOCKS) return (await fetchUsersPage({ ...params, page: 1, pageSize: 10_000 })).items
  return (await fetchAll<ApiUserRow>('/admin/users', { sort: '-createdAt', ...params, page: undefined, pageSize: undefined })).map(toAuthUser)
}

export type UsersSummary = { total: number; byStatus: Partial<Record<AuthUser['status'], number>>; byRole: Record<'client' | 'partner' | 'admin', number>; pendingPartners: number }

/** Répartition des comptes (cartes KPI), indépendante des filtres */
export async function fetchUsersSummary(): Promise<UsersSummary> {
  if (USE_MOCKS) {
    const byStatus: Partial<Record<AuthUser['status'], number>> = {}
    for (const u of users) byStatus[u.status] = (byStatus[u.status] ?? 0) + 1
    const withRole = (r: AuthUser['roles'][number]) => users.filter((u) => u.roles.includes(r))
    return mockResponse({
      total: users.length,
      byStatus,
      byRole: { client: withRole('client').length, partner: withRole('partner').length, admin: withRole('admin').length },
      pendingPartners: withRole('partner').filter((u) => u.status === 'pending').length,
    })
  }
  const { data } = await api.get<UsersSummary>('/admin/users/summary')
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
  try {
    const [{ data: user }, userBookings, userClaims] = await Promise.all([
      api.get<ApiUserRow>(`/admin/users/${id}`),
      fetchAll<Booking>('/admin/bookings', { clientId: id, sort: '-checkIn' }).catch(() => []),
      fetchAll<Claim>('/admin/claims', { clientId: id }).catch(() => []),
    ])
    return { user: toAuthUser(user), bookings: userBookings, claims: userClaims }
  } catch (error) {
    if ((error as { code?: string }).code === 'notFound') return null
    throw error
  }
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
  if (status === 'active') await api.post(`/admin/users/${id}/enable`)
  else await api.post(`/admin/users/${id}/disable`, { reason })
}

/** Envoie un email de réinitialisation du mot de passe */
export async function resetUserPassword(id: string, actor: Actor) {
  if (USE_MOCKS) {
    const user = users.find((u) => u.id === id)
    if (!user) return mockError('notFound')
    logAudit(actor, 'userResetPassword', { type: 'user', id, label: fullName(user) })
    return mockResponse({ email: user.email })
  }
  await api.post(`/admin/users/${id}/send-password-reset`)
}
