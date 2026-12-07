import type { AuthUser, UserRole } from '@/domain/types'

// Préfixes des trois espaces (cahier des charges des tableaux de bord, « Routes front »)
export const ROUTES = {
  login: '/connexion',
  client: '/espace-client',
  partner: '/espace-partenaire',
  admin: '/admin',
} as const

export const SPACE_HOME: Record<UserRole, string> = {
  client: ROUTES.client,
  partner: ROUTES.partner,
  admin: ROUTES.admin,
}

/** Espace d'arrivée après connexion : admin > partenaire > client */
export function defaultSpace(user: AuthUser): string {
  if (user.roles.includes('admin')) return ROUTES.admin
  if (user.roles.includes('partner')) return ROUTES.partner
  return ROUTES.client
}

/** Seules les adresses internes sont acceptées comme retour après connexion (pas de redirection ouverte) */
export const safeRedirect = (value: string | null) => (value?.startsWith('/') && !value.startsWith('//') ? value : null)
