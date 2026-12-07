import type { BookingStatus, Establishment, EventStatus, ISODate, Lease, Listing, PdEvent, RentInstallment, RentStatus } from '@/domain/types'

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

export type DayOverride = { closed?: boolean; price?: number }

export type BookedStay = { bookingId: string; reference: string; clientName: string; checkIn: ISODate; checkOut: ISODate; status: BookingStatus }

export type AvailabilityData = {
  establishmentId: string
  pricePerNight: number
  capacity: number
  /** Clé : date locale yyyy-MM-dd */
  overrides: Record<string, DayOverride>
  booked: BookedStay[]
}

export type AvailabilityUpdate = { from: string; to: string; closed?: boolean; price?: number | null }

/* ---------- Événements ---------- */

export type EventDetails = { description: string; salesEndAt: ISODate; isFree: boolean; media: MediaItem[] }

export type EventFull = PdEvent & EventDetails

export type EventInput = Pick<PdEvent, 'title' | 'category' | 'startAt' | 'endAt' | 'city' | 'venue' | 'ticketTypes'> & EventDetails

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

export type InventoryStatus = 'toSchedule' | 'scheduled' | 'done'

export type ScheduledRent = RentInstallment & { effectiveStatus: RentStatus }

export type LeaseWithSchedule = Lease & {
  rents: ScheduledRent[]
  inventory: { entry: InventoryStatus; exit: InventoryStatus }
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

export type TodoItem = {
  kind: 'review' | 'visit' | 'application' | 'claim'
  id: string
  label: string
  note?: string
  at?: ISODate
  to: string
}

export type PartnerStats = {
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
