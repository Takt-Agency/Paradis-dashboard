import type { IconDefinition } from '@fortawesome/fontawesome-svg-core'
import type { AuthUser } from '@/domain/types'

/** Entrée de menu d'un espace — `label` est une clé i18n du namespace de l'espace */
export type NavItem = {
  to: string
  label: string
  icon: IconDefinition
  /** Actif uniquement sur le chemin exact (page d'accueil de l'espace) */
  end?: boolean
  /** Affichée seulement si la fonction renvoie true (rôle, activité, permission) */
  visible?: (user: AuthUser) => boolean
}

export type NavSection = { title?: string; items: NavItem[] }
