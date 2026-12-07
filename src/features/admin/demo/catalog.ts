import { daysFromNow } from '@/mocks/mock'

// Données de démo du catalogue : galeries, notes internes, modération des médias, quotas, cautions

const img = (name: string) => `/demo/${name}.webp`

/** Galerie des fiches établissements (la couverture est en tête) */
export const establishmentGalleries: Record<string, string[]> = {
  'est-1': ['villa-du-littoral', 'cotonou', 'residence-les-palmiers', 'hero-visual', 'grand-popo'].map(img),
  'est-2': ['residence-les-palmiers', 'appartement-meuble-cotonou', 'cotonou', 'residence-securisee-akpakpa'].map(img),
  'est-3': ['ecolodge-ouidah', 'ouidah', 'ganvie', 'grand-popo'].map(img),
  'est-4': ['hotel-azalai-cotonou', 'cotonou', 'hero-visual'].map(img),
  'est-5': ['grand-popo', 'ouidah'].map(img),
}

export type InternalNote = { id: string; at: string; authorName: string; body: string }

/** Notes internes de l'équipe sur une fiche (jamais visibles du partenaire) */
export const establishmentNotes: Record<string, InternalNote[]> = {
  'est-3': [
    { id: 'note-1', at: daysFromNow(-1), authorName: 'Équipe Paradis', body: 'Vérifier la licence d’exploitation avant validation (document reçu par email).' },
  ],
  'est-4': [
    { id: 'note-2', at: daysFromNow(-11), authorName: 'Équipe Paradis', body: 'Fiche suspendue automatiquement suite au blocage du partenaire.' },
  ],
}

/* ---------- Modération des médias ---------- */

export type MediaKind = 'photo' | 'video'
export type MediaStatus = 'pending' | 'approved' | 'rejected'
export type MediaOwnerType = 'establishment' | 'event' | 'listing'

export type MediaItem = {
  id: string
  kind: MediaKind
  url: string
  ownerType: MediaOwnerType
  ownerId: string
  ownerLabel: string
  partnerName: string
  width: number
  height: number
  /** Poids en octets */
  size: number
  format: string
  uploadedAt: string
  status: MediaStatus
  reason?: string
}

const media = (m: Omit<MediaItem, 'status'> & Partial<MediaItem>): MediaItem => ({ status: 'pending', ...m })

export const mediaItems: MediaItem[] = [
  media({ id: 'md-1', kind: 'photo', url: img('ecolodge-ouidah'), ownerType: 'establishment', ownerId: 'est-3', ownerLabel: 'Écolodge de Ouidah', partnerName: 'Agbodjan Hospitality', width: 2400, height: 1600, size: 1_800_000, format: 'webp', uploadedAt: daysFromNow(-1) }),
  media({ id: 'md-2', kind: 'photo', url: img('ouidah'), ownerType: 'establishment', ownerId: 'est-3', ownerLabel: 'Écolodge de Ouidah', partnerName: 'Agbodjan Hospitality', width: 1200, height: 800, size: 650_000, format: 'jpg', uploadedAt: daysFromNow(-1) }),
  media({ id: 'md-3', kind: 'video', url: img('ganvie'), ownerType: 'establishment', ownerId: 'est-3', ownerLabel: 'Écolodge de Ouidah', partnerName: 'Agbodjan Hospitality', width: 1920, height: 1080, size: 48_000_000, format: 'mp4', uploadedAt: daysFromNow(-1, -3) }),
  media({ id: 'md-4', kind: 'photo', url: img('grand-popo'), ownerType: 'establishment', ownerId: 'est-5', ownerLabel: 'Maison d’hôtes Houngbo', partnerName: 'Maison Houngbo', width: 1080, height: 1920, size: 2_100_000, format: 'jpg', uploadedAt: daysFromNow(-2) }),
  media({ id: 'md-5', kind: 'photo', url: img('festival-masques-zangbeto'), ownerType: 'event', ownerId: 'ev-2', ownerLabel: 'Festival des masques Zangbeto', partnerName: 'Agbodjan Hospitality', width: 2000, height: 1333, size: 9_400_000, format: 'png', uploadedAt: daysFromNow(-3) }),
  media({ id: 'md-6', kind: 'photo', url: img('residence-securisee-akpakpa'), ownerType: 'listing', ownerId: 'ls-3', ownerLabel: 'Résidence sécurisée à Akpakpa', partnerName: 'Agence Paradis', width: 2048, height: 1365, size: 1_300_000, format: 'webp', uploadedAt: daysFromNow(-4) }),
  media({ id: 'md-7', kind: 'photo', url: img('villa-du-littoral'), ownerType: 'establishment', ownerId: 'est-1', ownerLabel: 'Villa du Littoral', partnerName: 'Agbodjan Hospitality', width: 2400, height: 1600, size: 1_500_000, format: 'webp', uploadedAt: daysFromNow(-12), status: 'approved' }),
  media({ id: 'md-8', kind: 'photo', url: img('hotel-azalai-cotonou'), ownerType: 'establishment', ownerId: 'est-4', ownerLabel: 'Hôtel Le Lagon', partnerName: 'Résidence Adjovi', width: 1600, height: 1067, size: 1_100_000, format: 'jpg', uploadedAt: daysFromNow(-20), status: 'rejected', reason: 'Filigrane d’un tiers' }),
]

/** Exigences appliquées aux médias déposés par les partenaires */
export type MediaRequirements = {
  minWidth: number
  minHeight: number
  formats: string[]
  maxPhotoMb: number
  maxVideoMb: number
  minPhotos: number
}

export const MEDIA_FORMATS = ['jpg', 'png', 'webp', 'mp4', 'mov'] as const

export const mediaRequirements: MediaRequirements = {
  minWidth: 1600,
  minHeight: 1000,
  formats: ['jpg', 'png', 'webp', 'mp4'],
  maxPhotoMb: 8,
  maxVideoMb: 100,
  minPhotos: 8,
}

/* ---------- Quotas d'hébergements dédiés aux événements (démo) ---------- */

/** Chambres réservées pour les participants : eventId → establishmentId → nombre */
export const eventQuotas: Record<string, Record<string, number>> = {
  'ev-1': { 'est-1': 2, 'est-2': 6 },
  'ev-3': { 'est-2': 4 },
}

/* ---------- Cautions des baux (démo) ---------- */

export type DepositStatus = 'held' | 'returned' | 'partiallyReturned'

/** Statut forcé d'une caution ; à défaut : restituée si le bail est terminé, détenue sinon */
export const depositStatuses: Record<string, DepositStatus> = {}
