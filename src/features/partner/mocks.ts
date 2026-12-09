import type { Establishment, Listing, Payout, PdEvent } from '@/domain/types'
import { daysFromNow } from '@/mocks/mock'
import { findUser } from '@/mocks/db'
import { dayKey } from './lib/dates'
import type {
  DayOverride,
  EstablishmentDetails,
  EventDetails,
  InspectionKind,
  LeaseAmendment,
  LeaseInspection,
  LeaseTermination,
  ListingDetails,
  MediaItem,
  PartnerProfileDetails,
  RoomTypeAvailability,
} from './types'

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

/* ---------- Disponibilités (par type de chambre : dates fermées, prix / unités spécifiques) ---------- */

/** Types de chambre de démo : la Villa du Littoral en propose deux, les autres établissements un seul */
const ROOM_TYPES: Record<string, Omit<RoomTypeAvailability, 'overrides'>[]> = {
  'est-1': [
    { id: 'rt-est-1-a', name: 'Villa entière', capacity: 8, units: 1, basePrice: 85000, active: true },
    { id: 'rt-est-1-b', name: 'Chambre d’hôtes (annexe)', capacity: 2, units: 2, basePrice: 35000, active: true },
  ],
}

export function demoRoomTypes(e: Establishment): Omit<RoomTypeAvailability, 'overrides'>[] {
  return ROOM_TYPES[e.id] ?? [{ id: `rt-${e.id}`, name: e.category === 'hotel' || e.category === 'residence' ? 'Chambre standard' : 'Logement entier', capacity: e.capacity, units: e.category === 'hotel' ? 6 : 1, basePrice: e.pricePerNight, active: true }]
}

const availabilityStore = new Map<string, Record<string, DayOverride>>()

/** Clé : établissement + type de chambre */
export function availabilityOverrides(establishmentId: string, roomTypeId: string) {
  const key = `${establishmentId}:${roomTypeId}`
  let o = availabilityStore.get(key)
  if (!o) {
    o = {}
    // Démo : quelques jours fermés pour travaux sur la Villa du Littoral, un tarif haute saison sur l'annexe
    if (roomTypeId === 'rt-est-1-a') for (const offset of [6, 7, 8]) o[dayKey(daysFromNow(offset))] = { closed: true }
    if (roomTypeId === 'rt-est-1-b') for (const offset of [20, 21, 22, 23]) o[dayKey(daysFromNow(offset))] = { price: 45000 }
    availabilityStore.set(key, o)
  }
  return o
}

/* ---------- Événements ---------- */

const EVENT_TEXTS: Record<string, string> = {
  'ev-1': 'Trois soirées de jazz béninois et international sur l’Esplanade de l’Amazone.',
  'ev-2': 'Sortie des gardiens de la nuit Zangbeto, chants et danses traditionnelles.',
  'ev-4': 'Exposants de toute l’Afrique de l’Ouest : textile, bronze, vannerie.',
}

/** Version anglaise (événements publics bilingues) ; ev-2 n'en a pas encore : sa soumission est refusée (422) */
const EVENT_TEXTS_EN: Record<string, { title: string; description: string }> = {
  'ev-1': { title: 'Benin Jazz Festival', description: 'Three nights of Beninese and international jazz on the Amazone Esplanade.' },
  'ev-4': { title: 'International Crafts Fair', description: 'Exhibitors from all over West Africa: textiles, bronze, basketry.' },
}

const eventStore = new Map<string, EventDetails>()

export function eventDetails(e: PdEvent): EventDetails {
  let d = eventStore.get(e.id)
  if (!d) {
    const start = new Date(e.startAt)
    start.setHours(start.getHours() - 2)
    d = {
      description: EVENT_TEXTS[e.id] ?? '',
      titleEn: EVENT_TEXTS_EN[e.id]?.title ?? '',
      descriptionEn: EVENT_TEXTS_EN[e.id]?.description ?? '',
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

const inspectionStore = new Map<string, LeaseInspection[]>()

/** Les deux états des lieux (entrée, sortie) d'un bail, créés à la demande */
export function leaseInspections(leaseId: string): LeaseInspection[] {
  let list = inspectionStore.get(leaseId)
  if (!list) {
    const base = (kind: InspectionKind, extra: Partial<LeaseInspection> = {}): LeaseInspection => ({
      id: `insp-${leaseId}-${kind}`, leaseId, kind, status: 'toSchedule', items: [], updatedAt: daysFromNow(-1), ...extra,
    })
    list =
      leaseId === 'le-1'
        ? [
            base('entry', {
              status: 'done',
              scheduledAt: daysFromNow(-60, 10),
              doneAt: daysFromNow(-60, 11),
              notes: 'Logement propre, compteurs relevés.',
              items: [
                { room: 'Séjour', item: 'Murs et plafond', condition: 'Bon état' },
                { room: 'Séjour', item: 'Climatiseur', condition: 'Neuf' },
                { room: 'Cuisine', item: 'Plaques de cuisson', condition: 'Usure normale', comment: 'Une plaque rayée' },
                { room: 'Chambre', item: 'Sol carrelé', condition: 'Bon état' },
              ],
              documentUrl: '#',
              tenantAgreed: true,
            }),
            base('exit'),
          ]
        : leaseId === 'le-2'
          ? [base('entry', { status: 'scheduled', scheduledAt: daysFromNow(9, 9) }), base('exit')]
          : [base('entry'), base('exit')]
    inspectionStore.set(leaseId, list)
  }
  return list
}

export const leaseInventory = (leaseId: string) => {
  const [entry, exit] = leaseInspections(leaseId)
  return { entry: entry.status, exit: exit.status }
}

/* ---------- Avenants et résiliation ---------- */

const amendmentStore = new Map<string, LeaseAmendment[]>([
  [
    'le-1',
    [
      {
        id: 'am-1', leaseId: 'le-1', number: 'AV-2026-0012-1', kind: 'other', description: 'Mise à disposition d’une place de parking couverte.',
        effectiveDate: dayKey(daysFromNow(-20)), changes: {}, signatureStatus: 'signed', appliedAt: daysFromNow(-22), createdAt: daysFromNow(-25), documentUrl: '#',
        signatures: [{ role: 'landlord', signed: true, signedAt: daysFromNow(-24) }, { role: 'tenant', signed: true, signedAt: daysFromNow(-22) }],
      },
    ],
  ],
])

export const leaseAmendments = (leaseId: string) => {
  let list = amendmentStore.get(leaseId)
  if (!list) amendmentStore.set(leaseId, (list = []))
  return list
}

const terminationStore = new Map<string, LeaseTermination>()
export const leaseTermination = (leaseId: string) => terminationStore.get(leaseId)
export const setLeaseTermination = (leaseId: string, termination: LeaseTermination) => terminationStore.set(leaseId, termination)

/** Code de signature accepté en démo */
export const DEMO_SIGNATURE_CODE = '123456'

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
