import type { AdminRole, AuthUser, PartnerActivity } from '@/domain/types'

// Modules du back-office et niveaux d'accès (CDC §16.2, §16.6).
// Matrice proposée dans le cahier des charges des tableaux de bord — modifiable dans « Rôles & permissions ».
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

/** view = consulter · manage = créer / modifier / supprimer · validate = valider, approuver */
export type AccessLevel = 'view' | 'manage' | 'validate'

type Grant = AccessLevel[]
const V: Grant = ['view']
const M: Grant = ['view', 'manage']
const MV: Grant = ['view', 'manage', 'validate']
const NONE: Grant = []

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

/** L'administrateur connecté a-t-il ce niveau d'accès au module ? */
export function canAdmin(user: AuthUser | null | undefined, module: AdminModule, level: AccessLevel = 'view') {
  if (!user?.roles.includes('admin') || !user.adminRole) return false
  return ADMIN_PERMISSIONS[user.adminRole][module].includes(level)
}

/** Le partenaire exerce-t-il cette activité ? */
export const hasActivity = (user: AuthUser | null | undefined, activity: PartnerActivity) =>
  Boolean(user?.partner?.activities.includes(activity))

/** Compte partenaire bloqué : espace en consultation seule (CDC §10.5) */
export const isPartnerReadOnly = (user: AuthUser | null | undefined) => user?.status === 'blocked'
/** Compte partenaire en attente de validation : brouillons possibles, aucune publication (CDC §15.1) */
export const isPartnerPending = (user: AuthUser | null | undefined) => user?.status === 'pending'
