import type { Establishment, Listing, Payout, PdEvent } from '@/domain/types'
import { daysFromNow } from '@/mocks/mock'
import { findUser } from '@/mocks/db'
import { dayKey } from './lib/dates'
import type { DayOverride, EstablishmentDetails, EventDetails, InventoryStatus, ListingDetails, MediaItem, PartnerProfileDetails } from './types'

// Données de démo propres à l'Espace Partenaire : compléments des fiches de `mocks/db.ts`
// (description, médias, disponibilités, créneaux de visite, coordonnées de reversement…).
// Initialisés à la demande à partir des objets partagés, puis modifiés par les services.

const DEMO_IMAGES = ['villa-du-littoral', 'residence-les-palmiers', 'ecolodge-ouidah', 'cotonou', 'ganvie', 'grand-popo', 'ouidah', 'hotel-azalai-cotonou', 'hero-visual']
const img = (name: string) => `/demo/${name}.webp`

/** Galerie de démo : photos paysage 1920 × 1080, la couverture en premier */
function demoMedia(prefix: string, coverUrl: string | undefined, photos: number, videos: number): MediaItem[] {
  const urls = [coverUrl, ...DEMO_IMAGES.map(img).filter((u) => u !== coverUrl)].filter(Boolean) as string[]
  const list: MediaItem[] = Array.from({ length: photos }, (_, i) => ({
    id: `${prefix}-ph-${i + 1}`,
    kind: 'photo',
    url: urls[i % urls.length],
    name: `photo-${i + 1}.jpg`,
    size: 2_400_000,
    width: 1920,
    height: 1080,
  }))
  for (let i = 0; i < videos; i++) list.push({ id: `${prefix}-vd-${i + 1}`, kind: 'video', url: '', name: `visite-${i + 1}.mp4`, size: 84_000_000 })
  return list
}

/* ---------- Établissements ---------- */

const ESTABLISHMENT_TEXTS: Record<string, Pick<EstablishmentDetails, 'description' | 'practicalInfo'>> = {
  'est-1': {
    description: 'Villa contemporaine face à l’océan, piscine privée, quatre chambres climatisées et grand jardin tropical.',
    practicalInfo: 'Parking privé · Wi-Fi fibre · Gardien 24 h/24 · Ménage quotidien inclus',
  },
  'est-2': {
    description: 'Appartements et studios au cœur de Cotonou, à 10 minutes de l’aéroport.',
    practicalInfo: 'Groupe électrogène · Wi-Fi · Navette aéroport sur demande',
  },
  'est-3': {
    description: 'Cases traditionnelles au bord de la lagune, petit-déjeuner bio et excursions sur la Route des Esclaves.',
    practicalInfo: 'Accès piste 2 km · Pas de climatisation (ventilateurs) · Animaux non admis',
  },
}

const establishmentStore = new Map<string, EstablishmentDetails>()

export function establishmentDetails(e: Establishment): EstablishmentDetails {
  let d = establishmentStore.get(e.id)
  if (!d) {
    d = {
      description: ESTABLISHMENT_TEXTS[e.id]?.description ?? '',
      practicalInfo: ESTABLISHMENT_TEXTS[e.id]?.practicalInfo ?? '',
      checkInTime: '14:00',
      checkOutTime: '11:00',
      media: demoMedia(e.id, e.coverUrl, e.photoCount, e.videoCount),
    }
    establishmentStore.set(e.id, d)
  }
  return d
}

export const setEstablishmentDetails = (id: string, d: EstablishmentDetails) => establishmentStore.set(id, d)

/* ---------- Disponibilités (dates fermées, prix spécifiques) ---------- */

const availabilityStore = new Map<string, Record<string, DayOverride>>()

export function availabilityOverrides(establishmentId: string) {
  let o = availabilityStore.get(establishmentId)
  if (!o) {
    o = {}
    // Démo : quelques jours fermés pour travaux sur la Villa du Littoral
    if (establishmentId === 'est-1') {
      for (const offset of [6, 7, 8]) o[dayKey(daysFromNow(offset))] = { closed: true }
    }
    availabilityStore.set(establishmentId, o)
  }
  return o
}

/* ---------- Événements ---------- */

const EVENT_TEXTS: Record<string, string> = {
  'ev-1': 'Trois soirées de jazz béninois et international sur l’Esplanade de l’Amazone.',
  'ev-2': 'Sortie des gardiens de la nuit Zangbeto, chants et danses traditionnelles.',
  'ev-4': 'Exposants de toute l’Afrique de l’Ouest : textile, bronze, vannerie.',
}

const eventStore = new Map<string, EventDetails>()

export function eventDetails(e: PdEvent): EventDetails {
  let d = eventStore.get(e.id)
  if (!d) {
    const start = new Date(e.startAt)
    start.setHours(start.getHours() - 2)
    d = {
      description: EVENT_TEXTS[e.id] ?? '',
      salesEndAt: start.toISOString(),
      isFree: e.ticketTypes.every((tt) => tt.price === 0),
      media: demoMedia(e.id, e.coverUrl, 3, 0),
    }
    eventStore.set(e.id, d)
  }
  return d
}

export const setEventDetails = (id: string, d: EventDetails) => eventStore.set(id, d)

/* ---------- Biens en location ---------- */

const LISTING_TEXTS: Record<string, string> = {
  'ls-1': 'Trois pièces meublé, climatisé, dans une résidence calme de Haie Vive. Parking et gardiennage.',
  'ls-2': 'Maison familiale de cinq pièces avec jardin arboré et dépendance, quartier résidentiel.',
}

const listingStore = new Map<string, ListingDetails>()

export function listingDetails(l: Listing): ListingDetails {
  let d = listingStore.get(l.id)
  if (!d) {
    d = {
      description: LISTING_TEXTS[l.id] ?? '',
      visitSlots: l.status === 'published' ? [daysFromNow(3, 10), daysFromNow(4, 16), daysFromNow(7, 9)] : [],
    }
    listingStore.set(l.id, d)
  }
  return d
}

export const setListingDetails = (id: string, d: ListingDetails) => listingStore.set(id, d)

/* ---------- États des lieux ---------- */

const inventoryStore = new Map<string, { entry: InventoryStatus; exit: InventoryStatus }>([
  ['le-1', { entry: 'done', exit: 'toSchedule' }],
  ['le-2', { entry: 'scheduled', exit: 'toSchedule' }],
])

export const leaseInventory = (leaseId: string) => inventoryStore.get(leaseId) ?? { entry: 'toSchedule' as const, exit: 'toSchedule' as const }

/* ---------- Reversements des mois précédents (graphique et relevé) ---------- */

const monthsAgo = (n: number, day = 8) => {
  const d = new Date()
  d.setMonth(d.getMonth() - n, day)
  d.setHours(10, 0, 0, 0)
  return d.toISOString()
}

const HISTORY_AMOUNTS = [410000, 385000, 520000, 298000, 610000, 455000, 380000, 702000, 540000, 468000]

/** Historique ancien du partenaire de démo (hors base partagée, uniquement pour son relevé) */
export const payoutHistory: Payout[] = HISTORY_AMOUNTS.map((gross, i) => {
  const at = monthsAgo(11 - i)
  const penalties = i === 3 ? 9000 : 0
  return {
    id: `po-h-${i + 1}`,
    reference: `REV-6${String(800 + i * 23)}`,
    kind: i % 3 === 2 ? 'rentPayout' : 'stayPayout',
    beneficiaryId: 'u-partner',
    beneficiaryName: 'Agbodjan Hospitality',
    gross,
    penalties,
    net: gross - penalties,
    status: 'done',
    objectLabel: i % 3 === 2 ? 'BAIL-2025-0007' : `PD-2${3100 + i * 87}`,
    scheduledAt: at,
    executedAt: at,
    requiresApproval: false,
  }
})

/* ---------- Profil partenaire ---------- */

const PROFILE_EXTRAS: Record<string, Pick<PartnerProfileDetails, 'address' | 'city' | 'taxId' | 'payout'>> = {
  'u-partner': {
    address: 'Lot 412, Haie Vive',
    city: 'Cotonou',
    taxId: 'IFU 3201912345678',
    payout: { kind: 'mobileMoney', operator: 'mtn', number: '+229 96 00 00 02', holder: 'Koffi Agbodjan' },
  },
  'u-partner-pending': { address: 'Route des Pêches', city: 'Grand-Popo', taxId: '' },
  'u-partner-blocked': {
    address: 'Boulevard de la Marina',
    city: 'Cotonou',
    taxId: 'IFU 3201700004410',
    payout: { kind: 'bank', bank: 'BOA Bénin', holder: 'Résidence Adjovi SARL', iban: 'BJ66 B061 0100 0100 0000 4410' },
  },
}

const profileStore = new Map<string, PartnerProfileDetails>()

export function partnerProfile(userId: string): PartnerProfileDetails {
  let p = profileStore.get(userId)
  if (!p) {
    const u = findUser(userId)
    const extra = PROFILE_EXTRAS[userId] ?? { address: '', city: '', taxId: '' }
    p = {
      companyName: u?.partner?.companyName ?? '',
      firstName: u?.firstName ?? '',
      lastName: u?.lastName ?? '',
      email: u?.email ?? '',
      phone: u?.phone ?? '',
      ...structuredClone(extra),
    }
    profileStore.set(userId, p)
  }
  return p
}

export const setPartnerProfile = (userId: string, p: PartnerProfileDetails) => profileStore.set(userId, p)
