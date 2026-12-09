import type { BookingStatus, Establishment, EventStatus, ISODate, Lease, Listing, PdEvent, RentInstallment, RentStatus, SignatureStatus } from '@/domain/types'

// Types propres à l'Espace Partenaire (compléments des fiches, en attendant le contrat d'API)

/* ---------- Médias (CDC §7) ---------- */

export type MediaItem = {
  id: string
  kind: 'photo' | 'video'
  url: string
  name: string
  size: number
  width?: number
  height?: number
  /** Résolution inférieure à 1920 × 1080 : acceptée avec avertissement */
  lowRes?: boolean
}

/* ---------- Établissements ---------- */

export type EstablishmentDetails = {
  description: string
  practicalInfo: string
  checkInTime: string
  checkOutTime: string
  /** Ordre d'affichage : la première photo est la photo principale */
  media: MediaItem[]
}

export type EstablishmentFull = Establishment & EstablishmentDetails

export type EstablishmentInput = Pick<Establishment, 'name' | 'category' | 'city' | 'pricePerNight' | 'capacity'> & EstablishmentDetails

/* ---------- Disponibilités ---------- */

/** Jour d'un type de chambre : fermé, prix / unités spécifiques, unités déjà réservées (nuit verrouillée) */
export type DayOverride = { closed?: boolean; price?: number; units?: number; booked?: number }

export type BookedStay = { bookingId: string; reference: string; clientName: string; roomTypeId?: string; units?: number; checkIn: ISODate; checkOut: ISODate; status: BookingStatus }

/** Calendrier d'un type de chambre (le calendrier est par établissement ET par type de chambre) */
export type RoomTypeAvailability = {
  id: string
  name: string
  capacity: number
  units: number
  basePrice: number
  active: boolean
  /** Clé : date locale yyyy-MM-dd */
  overrides: Record<string, DayOverride>
}

export type AvailabilityData = {
  establishmentId: string
  pricePerNight: number
  capacity: number
  /** Type de chambre dont `overrides` est le calendrier (le premier actif par défaut) */
  roomTypeId?: string
  /** Clé : date locale yyyy-MM-dd */
  overrides: Record<string, DayOverride>
  roomTypes: RoomTypeAvailability[]
  booked: BookedStay[]
}

/** `price` / `units` à null : retour aux valeurs de base. Sans `roomTypeId`, la plage s'applique à tous les types de chambre. */
export type AvailabilityUpdate = { roomTypeId?: string; from: string; to: string; closed?: boolean; price?: number | null; units?: number | null }

/* ---------- Événements ---------- */

/** Les événements publics sont bilingues : `titleEn` / `descriptionEn` sont exigés à la soumission (422 `titleEn: required`) */
export type EventDetails = { description: string; titleEn: string; descriptionEn: string; salesEndAt: ISODate; isFree: boolean; media: MediaItem[] }

export type EventFull = PdEvent & EventDetails

export type EventInput = Pick<PdEvent, 'title' | 'category' | 'startAt' | 'endAt' | 'city' | 'venue' | 'ticketTypes'> & EventDetails

export type ExportFormat = 'csv' | 'xlsx'

export type TicketCheckResult =
  | { result: 'valid'; reference: string; holderName: string; ticketTypeName: string; quantity: number; eventTitle: string }
  | { result: 'used'; reference: string; holderName: string; eventTitle: string }
  | { result: 'invalid' }

/* ---------- Location longue durée ---------- */

export type ListingDetails = { description: string; visitSlots: ISODate[] }

export type ListingFull = Listing & ListingDetails

export type ListingInput = Pick<
  Listing,
  'title' | 'type' | 'furnished' | 'surface' | 'rooms' | 'rent' | 'charges' | 'deposit' | 'city' | 'district' | 'availableFrom'
> &
  ListingDetails

export type InventoryStatus = 'toSchedule' | 'scheduled' | 'done' | 'disputed'

export type ScheduledRent = RentInstallment & { effectiveStatus: RentStatus }

/* Avenants, résiliation et états des lieux d'un bail (contrat d'API 2026-12-09) */

export type AmendmentKind = 'rentChange' | 'extension' | 'other'

export type LeaseSignature = { role: string; signed: boolean; signedAt?: ISODate }

export type LeaseAmendment = {
  id: string
  leaseId: string
  number: string
  kind: AmendmentKind
  description: string
  effectiveDate: ISODate
  changes: { rent?: number; charges?: number; endDate?: string }
  signatureStatus: SignatureStatus
  signatures: LeaseSignature[]
  documentUrl?: string
  /** Renseigné quand l'avenant, signé par tous, a été appliqué au bail */
  appliedAt?: ISODate
  createdAt: ISODate
}

export type AmendmentInput = { kind: AmendmentKind; description: string; effectiveDate: string; changes: { rent?: number; charges?: number; endDate?: string } }

export type LeaseTermination = { noticeAt?: ISODate; effectiveDate: ISODate; reason?: string }

export type TerminationInput = { effectiveDate: string; reason: string }

export type InspectionKind = 'entry' | 'exit'

export type InspectionItem = { room: string; item: string; condition: string; comment?: string }

export type LeaseInspection = {
  id: string
  leaseId: string
  kind: InspectionKind
  status: InventoryStatus
  scheduledAt?: ISODate
  doneAt?: ISODate
  notes?: string
  items: InspectionItem[]
  /** Rapport (PDF) généré à la clôture */
  documentUrl?: string
  /** Accord ou contestation du locataire après clôture */
  tenantAgreed?: boolean
  tenantNote?: string
  updatedAt?: ISODate
}

export type InspectionUpdate = { status?: 'toSchedule' | 'scheduled'; scheduledAt?: string; items?: InspectionItem[]; notes?: string }

export type LeaseWithSchedule = Lease & {
  rents: ScheduledRent[]
  inventory: { entry: InventoryStatus; exit: InventoryStatus }
  signatures?: LeaseSignature[]
  amendments: LeaseAmendment[]
  inspections?: LeaseInspection[]
  termination?: LeaseTermination
}

/* ---------- Profil ---------- */

export type PayoutDetails =
  | { kind: 'mobileMoney'; operator: string; number: string; holder: string }
  | { kind: 'bank'; bank: string; holder: string; iban: string }

export type PartnerProfileDetails = {
  companyName: string
  firstName: string
  lastName: string
  email: string
  phone: string
  address: string
  city: string
  taxId: string
  payout?: PayoutDetails
}

/* ---------- Tableau de bord ---------- */

export type PeriodKey = '7d' | '30d' | '90d' | '12m'

/** Période du tableau de bord : préréglage ou plage personnalisée (`GET /partner/stats?from&to`) */
export type StatsPeriod = PeriodKey | 'custom'

/** Plage de jours locaux inclusifs (yyyy-MM-dd) */
export type DateRange = { from: string; to: string }

export type TodoItem = {
  kind: 'review' | 'visit' | 'application' | 'claim'
  id: string
  label: string
  note?: string
  at?: ISODate
  to: string
}

export type PartnerStats = {
  period?: StatsPeriod
  /** Plage effectivement couverte par l'API */
  range?: DateRange & { days: number }
  bookings: { total: number; modified: number; cancelled: number }
  movements: { kind: 'arrival' | 'departure'; at: ISODate; bookingId: string; reference: string; clientName: string; establishmentName: string; guests: number }[]
  occupancy: { establishmentId: string; name: string; rate: number }[]
  events: { eventId: string; title: string; startAt: ISODate; sold: number; capacity: number; status: EventStatus }[]
  rents: { collected: number; unpaid: number; unpaidCount: number }
  revenue: { net: number; penalties: number; nextPayout?: { amount: number; at: ISODate } }
  revenueByMonth: { month: string; net: number }[]
  cancellations: { count: number; tolerance: number }
  todo: TodoItem[]
}
