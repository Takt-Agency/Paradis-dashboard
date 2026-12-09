// Modèle métier partagé par les trois espaces (CDC v2.0). Les noms suivent le futur contrat d'API.

export type ISODate = string

/* ---------- Comptes et rôles (CDC §3) ---------- */

export type UserRole = 'client' | 'partner' | 'admin'

/** Activités d'un partenaire : chacune ouvre un groupe de modules (CDC §15) */
export type PartnerActivity = 'host' | 'organizer' | 'landlord'

/** Rôles du back-office (CDC §16.6) */
export type AdminRole = 'superAdmin' | 'admin' | 'manager' | 'support' | 'realEstate' | 'finance'

export type AccountStatus = 'active' | 'pending' | 'blocked' | 'disabled'

export type Language = 'fr' | 'en'

export type PartnerProfile = {
  companyName: string
  activities: PartnerActivity[]
  /** Annulations comptabilisées sur la période glissante (CDC §10.5) */
  cancellationCount: number
  /** Nombre d'annulations tolérées avant blocage (3 → blocage à la 4e) */
  cancellationTolerance: number
  payoutMethod?: { kind: 'mobileMoney' | 'bank'; label: string }
}

export type AuthUser = {
  id: string
  firstName: string
  lastName: string
  email: string
  phone?: string
  avatarUrl?: string
  language: Language
  roles: UserRole[]
  status: AccountStatus
  partner?: PartnerProfile
  adminRole?: AdminRole
  createdAt: ISODate
}

/* ---------- Offres ---------- */

export type EstablishmentStatus = 'draft' | 'pending' | 'approved' | 'disabled' | 'suspended'
export type EstablishmentCategory = 'hotel' | 'residence' | 'guesthouse' | 'apartment' | 'villa' | 'ecolodge'

export type Establishment = {
  id: string
  name: string
  category: EstablishmentCategory
  city: string
  coverUrl?: string
  photoCount: number
  videoCount: number
  pricePerNight: number
  capacity: number
  status: EstablishmentStatus
  partnerId: string
  partnerName: string
  /** Motif en cas de refus ou de demande de corrections */
  reviewNote?: string
  updatedAt: ISODate
}

export type EventStatus = 'draft' | 'pending' | 'published' | 'soldOut' | 'cancelled' | 'ended'
export type EventCategory = 'festival' | 'concert' | 'culture' | 'sport' | 'conference' | 'excursion'

export type TicketType = { id: string; name: string; price: number; capacity: number; sold: number }

export type PdEvent = {
  id: string
  title: string
  category: EventCategory
  startAt: ISODate
  endAt: ISODate
  city: string
  venue: string
  coverUrl?: string
  organizerId: string
  organizerName: string
  ticketTypes: TicketType[]
  status: EventStatus
  featured: boolean
  reviewNote?: string
}

export type ListingStatus = 'draft' | 'pending' | 'published' | 'reserved' | 'rented' | 'archived'
export type PropertyType = 'studio' | 'apartment' | 'house' | 'villa' | 'office'

export type Listing = {
  id: string
  title: string
  type: PropertyType
  furnished: boolean
  surface: number
  rooms: number
  rent: number
  charges: number
  deposit: number
  city: string
  district: string
  coverUrl?: string
  availableFrom: ISODate
  status: ListingStatus
  /** Partenaire bailleur, ou agence Paradis (bien sous mandat) */
  ownerId: string
  ownerName: string
  managedByAgency: boolean
}

/* ---------- Réservations (CDC §9, §10) ---------- */

export type BookingStatus =
  | 'pending'
  | 'confirmed'
  | 'modified'
  | 'cancelledByClient'
  | 'cancelledByPartner'
  | 'cancelledByAdmin'
  | 'refunding'
  | 'refunded'
  | 'completed'
  | 'expired'

export type BookingVersion = { at: ISODate; checkIn: ISODate; checkOut: ISODate; guests: number; total: number; note?: string }

export type Booking = {
  id: string
  reference: string
  establishmentId: string
  establishmentName: string
  establishmentCity: string
  coverUrl?: string
  partnerId: string
  clientId: string
  clientName: string
  clientEmail: string
  /** Date et heure d'arrivée, heure locale de l'établissement : base des délais 72 h / 48 h */
  checkIn: ISODate
  checkOut: ISODate
  guests: number
  roomType: string
  stayAmount: number
  /** Toujours à la charge du client (CDC §10.6) */
  serviceFee: number
  total: number
  status: BookingStatus
  paymentStatus: PaymentStatus
  refund?: { amount: number; status: PayoutStatus }
  cancellation?: { by: 'client' | 'partner' | 'admin'; at: ISODate; reason?: string; penalty: number; forceMajeure?: boolean }
  versions: BookingVersion[]
  createdAt: ISODate
}

/* ---------- Billetterie (CDC §11) ---------- */

export type TicketStatus = 'valid' | 'used' | 'cancelled' | 'refunded'

export type Ticket = {
  id: string
  reference: string
  eventId: string
  eventTitle: string
  eventStartAt: ISODate
  venue: string
  city: string
  coverUrl?: string
  ticketTypeName: string
  quantity: number
  unitPrice: number
  serviceFee: number
  total: number
  holderId: string
  holderName: string
  qrCode: string
  status: TicketStatus
  purchasedAt: ISODate
}

/* ---------- Location longue durée (CDC §12) ---------- */

export type ApplicationStatus = 'visitRequested' | 'visitConfirmed' | 'submitted' | 'accepted' | 'rejected' | 'withdrawn'

export type RentalApplication = {
  id: string
  listingId: string
  listingTitle: string
  applicantId: string
  applicantName: string
  ownerId: string
  message: string
  documents: Attachment[]
  visitAt?: ISODate
  status: ApplicationStatus
  createdAt: ISODate
}

export type SignatureStatus = 'toSign' | 'partiallySigned' | 'signed' | 'expired'
export type LeaseStatus = 'draft' | 'active' | 'ended' | 'terminated'

export type Lease = {
  id: string
  number: string
  listingId: string
  listingTitle: string
  tenantId: string
  tenantName: string
  landlordId: string
  landlordName: string
  startDate: ISODate
  endDate: ISODate
  rent: number
  charges: number
  deposit: number
  signatureStatus: SignatureStatus
  status: LeaseStatus
  documentUrl?: string
}

export type RentStatus = 'upcoming' | 'due' | 'paid' | 'late'

export type RentInstallment = {
  id: string
  leaseId: string
  period: string
  dueDate: ISODate
  amount: number
  serviceFee: number
  status: RentStatus
  paidAt?: ISODate
  receiptUrl?: string
}

/* ---------- Réclamations (CDC §13.5, §16.5) ---------- */

export type ClaimStatus = 'open' | 'inProgress' | 'waitingClient' | 'forwarded' | 'resolved' | 'closed' | 'rejected'
export type ClaimCategory = 'stay' | 'payment' | 'refund' | 'event' | 'rental' | 'partnerBehaviour' | 'other'
export type ClaimPriority = 'low' | 'normal' | 'high' | 'urgent'

export type Attachment = { id: string; name: string; kind: 'photo' | 'video' | 'file'; size: number; url: string }

export type ClaimMessage = {
  id: string
  authorName: string
  authorRole: 'client' | 'partner' | 'support'
  body: string
  attachments: Attachment[]
  at: ISODate
}

export type Claim = {
  id: string
  number: string
  category: ClaimCategory
  subject: string
  status: ClaimStatus
  priority: ClaimPriority
  clientId: string
  clientName: string
  /** Rattachement optionnel à une réservation, un billet ou un contrat */
  related?: { kind: 'booking' | 'ticket' | 'lease'; id: string; label: string }
  partnerId?: string
  assigneeName?: string
  messages: ClaimMessage[]
  satisfaction?: number
  createdAt: ISODate
  updatedAt: ISODate
}

/* ---------- Paiements FlexPay (CDC §17) ---------- */

export type PaymentStatus = 'pending' | 'paid' | 'failed' | 'expired' | 'partiallyRefunded' | 'refunded'
export type PayoutStatus = 'pendingApproval' | 'scheduled' | 'processing' | 'done' | 'failed'
export type PaymentMethod = 'mobileMoney' | 'card'

export type Payment = {
  id: string
  reference: string
  kind: 'stay' | 'modification' | 'ticket' | 'rent' | 'moveIn'
  payerId: string
  payerName: string
  amount: number
  serviceFee: number
  method: PaymentMethod
  status: PaymentStatus
  objectLabel: string
  createdAt: ISODate
}

export type Payout = {
  id: string
  reference: string
  kind: 'stayPayout' | 'ticketPayout' | 'rentPayout' | 'refund' | 'depositReturn'
  beneficiaryId: string
  beneficiaryName: string
  gross: number
  penalties: number
  net: number
  status: PayoutStatus
  objectLabel: string
  scheduledAt: ISODate
  executedAt?: ISODate
  /** Double validation au-delà du seuil paramétrable (CDC §17.4) */
  requiresApproval: boolean
}

/* ---------- Annulations partenaire (CDC §10.4, §10.5) ---------- */

export type PartnerCancellation = {
  id: string
  partnerId: string
  bookingId: string
  bookingReference: string
  at: ISODate
  reason: string
  penalty: number
  forceMajeure: boolean
  penaltyWaived: boolean
}

/* ---------- Notifications (CDC §18) ---------- */

export type AppNotification = {
  id: string
  userId: string
  title: string
  body: string
  at: ISODate
  read: boolean
  /** Lien interne vers l'écran concerné */
  to?: string
}
