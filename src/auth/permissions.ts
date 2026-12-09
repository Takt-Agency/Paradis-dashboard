import type { AdminRole, AuthUser, PartnerActivity } from '@/domain/types'

// Modules du back-office et niveaux d'accès (CDC §16.2, §16.6).
// Matrice par défaut des rôles système — la matrice effective vient de l'API (`/auth/me` → `permissions`,
// éditable dans « Rôles & permissions »).
export type AdminModule =
  | 'dashboard'
  | 'users'
  | 'partners'
  | 'partnerUnblock'
  | 'catalog'
  | 'bookings'
  | 'penalties'
  | 'rentals'
  | 'claims'
  | 'assistant'
  | 'payments'
  | 'referential'
  | 'notifications'
  | 'roles'
  | 'audit'

export const ADMIN_MODULES: AdminModule[] = [
  'dashboard', 'users', 'partners', 'partnerUnblock', 'catalog', 'bookings', 'penalties', 'rentals',
  'claims', 'assistant', 'payments', 'referential', 'notifications', 'roles', 'audit',
]

/** Niveaux enregistrés par l'API : view = consulter · create · edit · delete · validate = valider, approuver */
export type PermissionLevel = 'view' | 'create' | 'edit' | 'delete' | 'validate'
export const PERMISSION_LEVELS: PermissionLevel[] = ['view', 'create', 'edit', 'delete', 'validate']

/**
 * Niveau demandé par un écran. `manage` est un alias de compatibilité (créer / modifier / supprimer) :
 * une vérification `manage` passe dès que le rôle a `edit`.
 */
export type AccessLevel = PermissionLevel | 'manage'

const MANAGE_LEVELS: PermissionLevel[] = ['create', 'edit', 'delete']

/** Forme canonique d'une liste de niveaux : `manage` développé, `view` impliqué par tout autre niveau, ordre fixe */
export function normalizeLevels(levels: readonly string[]): PermissionLevel[] {
  const set = new Set<string>()
  for (const l of levels) {
    if (l === 'manage') MANAGE_LEVELS.forEach((m) => set.add(m))
    else set.add(l)
  }
  if (set.size) set.add('view')
  return PERMISSION_LEVELS.filter((l) => set.has(l))
}

/** La liste de niveaux accordés satisfait-elle le niveau demandé ? */
export function hasLevel(granted: readonly string[] | undefined, required: AccessLevel): boolean {
  if (!granted?.length) return false
  if (required === 'manage') return granted.includes('edit') || granted.includes('manage')
  if (granted.includes(required)) return true
  return granted.includes('manage') && (MANAGE_LEVELS as string[]).includes(required)
}

type Grant = PermissionLevel[]
const V: Grant = ['view']
const M: Grant = ['view', 'create', 'edit', 'delete']
const MV: Grant = ['view', 'create', 'edit', 'delete', 'validate']
const NONE: Grant = []

/** Matrice par défaut des rôles système (identique à celle de l'API ; utilisée en démo et en repli) */
export const ADMIN_PERMISSIONS: Record<AdminRole, Record<AdminModule, Grant>> = {
  superAdmin: {
    dashboard: V, users: M, partners: MV, partnerUnblock: M, catalog: MV, bookings: M, penalties: M, rentals: M,
    claims: M, assistant: M, payments: MV, referential: M, notifications: M, roles: M, audit: V,
  },
  admin: {
    dashboard: V, users: M, partners: MV, partnerUnblock: NONE, catalog: MV, bookings: M, penalties: M, rentals: M,
    claims: M, assistant: M, payments: V, referential: M, notifications: M, roles: NONE, audit: V,
  },
  manager: {
    dashboard: V, users: V, partners: MV, partnerUnblock: NONE, catalog: MV, bookings: V, penalties: V, rentals: NONE,
    claims: V, assistant: NONE, payments: NONE, referential: M, notifications: NONE, roles: NONE, audit: NONE,
  },
  support: {
    dashboard: V, users: V, partners: V, partnerUnblock: NONE, catalog: V, bookings: V, penalties: V, rentals: V,
    claims: M, assistant: M, payments: NONE, referential: NONE, notifications: NONE, roles: NONE, audit: NONE,
  },
  realEstate: {
    dashboard: V, users: V, partners: V, partnerUnblock: NONE, catalog: NONE, bookings: NONE, penalties: NONE, rentals: MV,
    claims: M, assistant: NONE, payments: V, referential: NONE, notifications: NONE, roles: NONE, audit: NONE,
  },
  finance: {
    dashboard: V, users: V, partners: V, partnerUnblock: NONE, catalog: NONE, bookings: V, penalties: V, rentals: V,
    claims: V, assistant: NONE, payments: MV, referential: NONE, notifications: NONE, roles: NONE, audit: V,
  },
}

/** Niveaux accordés à l'administrateur sur un module : ceux de l'API, sinon la matrice par défaut de son rôle */
export function grantedLevels(user: AuthUser | null | undefined, module: AdminModule): readonly string[] {
  if (!user?.roles.includes('admin') || !user.adminRole) return []
  if (user.permissions) return user.permissions[module] ?? []
  // Rôle personnalisé sans permissions transmises : aucun accès par défaut
  return (ADMIN_PERMISSIONS as Partial<Record<string, Record<AdminModule, Grant>>>)[user.adminRole]?.[module] ?? []
}

/** L'administrateur connecté a-t-il ce niveau d'accès au module ? */
export function canAdmin(user: AuthUser | null | undefined, module: AdminModule, level: AccessLevel = 'view') {
  return hasLevel(grantedLevels(user, module), level)
}

/** Le partenaire exerce-t-il cette activité ? */
export const hasActivity = (user: AuthUser | null | undefined, activity: PartnerActivity) =>
  Boolean(user?.partner?.activities.includes(activity))

/** Compte partenaire bloqué : espace en consultation seule (CDC §10.5) */
export const isPartnerReadOnly = (user: AuthUser | null | undefined) => user?.status === 'blocked'
/** Compte partenaire en attente de validation : brouillons possibles, aucune publication (CDC §15.1) */
export const isPartnerPending = (user: AuthUser | null | undefined) => user?.status === 'pending'
