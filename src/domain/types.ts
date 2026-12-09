// Modèle métier partagé par les trois espaces (CDC v2.0). Les noms suivent le futur contrat d'API.

export type ISODate = string

/* ---------- Comptes et rôles (CDC §3) ---------- */

export type UserRole = 'client' | 'partner' | 'admin'

/** Activités d'un partenaire : chacune ouvre un groupe de modules (CDC §15) */
export type PartnerActivity = 'host' | 'organizer' | 'landlord'

/** Rôles système du back-office (CDC §16.6) ; l'API accepte aussi des rôles personnalisés (clé libre) */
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
  /** Niveaux accordés par module (view | create | edit | delete | validate), transmis par `/auth/me` pour les administrateurs */
  permissions?: Record<string, string[]>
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

/** Type de chambre d'un établissement (prix de base par nuit, nombre d'unités réservables) */
export type RoomType = {
  id: string
  name: string
  capacity: number
  units: number
  basePrice: number
  active: boolean
  position?: number
}

/** Champs d'un type de chambre à la création / modification */
export type RoomTypeInput = Omit<RoomType, 'id' | 'position'>

/** Fiche complète d'un établissement (champs saisis par le partenaire, en plus de la fiche courte) */
export type EstablishmentDetails = {
  district?: string
  address?: string
  description: string
  practicalInfo: string
  checkInTime: string
  checkOutTime: string
  roomTypes: RoomType[]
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
  /** Titre anglais (obligatoire à la soumission) ; `title` reste le titre français */
  titleEn?: string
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

/** Règle de montant paramétrable (taux en points de base : 500 = 5 %) */
export type Amount =
  | { type: 'percentOfStay'; rate: number; min?: number; max?: number }
  | { type: 'percentOfTotal'; rate: number; min?: number; max?: number }
  | { type: 'fixed'; amount: number }
  | { type: 'serviceFee'; min?: number; max?: number }
  | { type: 'none' }

/** Palier d'annulation : s'applique tant que l'arrivée est à au moins `hoursBefore` heures */
export type CancellationTier = { hoursBefore: number; penalty: Amount }

/** Règles copiées sur la réservation à sa création : un changement de paramètre ne modifie pas une réservation existante */
export type BookingPolicy = {
  serviceFee?: Amount
  clientChangeUntilHours: number
  clientCancellationTiers: CancellationTier[]
  clientRefundServiceFee: boolean
  partnerCancelUntilHours?: number
  partnerPenalty?: Amount
  partnerCancelRefundsServiceFee?: boolean
}

/** Dates limites déjà calculées par l'API à partir de l'heure d'arrivée */
export type BookingDeadlines = {
  changeUntil: ISODate
  cancellationTiers: { until: ISODate; penalty: Amount }[]
  lockedFrom: ISODate
}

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
  roomTypeId?: string
  roomType: string
  stayAmount: number
  /** Toujours à la charge du client (CDC §10.6) */
  serviceFee: number
  total: number
  status: BookingStatus
  paymentStatus: PaymentStatus
  refund?: { amount: number; status: PayoutStatus }
  /** `penalty` : pénalité du partenaire (annulation partenaire) ou retenue sur le séjour (annulation client) */
  cancellation?: { by: 'client' | 'partner' | 'admin'; at: ISODate; reason?: string; penalty: number; refundAmount?: number; clientPenalty?: number; forceMajeure?: boolean }
  /** Règles propres à cette réservation (mode API) ; à défaut, règles par défaut du CDC */
  policy?: BookingPolicy
  deadlines?: BookingDeadlines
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
  /** Commande d'origine (mode API) : reçu PDF via /me/ticket-orders/:orderId/receipt.pdf */
  orderId?: string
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
  /** Résiliation anticipée (préavis, date d'effet, motif) */
  termination?: LeaseTermination
  /** Détail d'un contrat (mode API) : avenants et états des lieux */
  amendments?: LeaseAmendment[]
  inspections?: LeaseInspection[]
}

export type LeaseTermination = { noticeAt?: ISODate; effectiveDate: ISODate; reason?: string }

export type AmendmentKind = 'rentChange' | 'extension' | 'other'

/** Avenant à un contrat : signé électroniquement par les deux parties puis appliqué au bail */
export type LeaseAmendment = {
  id: string
  leaseId: string
  number: string
  kind: AmendmentKind
  description: string
  effectiveDate: ISODate
  changes: { rent?: number; charges?: number; endDate?: ISODate }
  signatureStatus: SignatureStatus
  signatures: { role: 'tenant' | 'landlord' | string; signed: boolean; signedAt?: ISODate }[]
  documentUrl?: string
  appliedAt?: ISODate
  createdAt: ISODate
}

export type InspectionKind = 'entry' | 'exit'
export type InspectionStatus = 'toSchedule' | 'scheduled' | 'done' | 'disputed'
export type InspectionItem = { room: string; item: string; condition: string; comment?: string }

/** État des lieux d'entrée ou de sortie, validé ou contesté par le locataire */
export type LeaseInspection = {
  id: string
  leaseId: string
  kind: InspectionKind
  status: InspectionStatus
  scheduledAt?: ISODate
  doneAt?: ISODate
  notes?: string
  items: InspectionItem[]
  documentUrl?: string
  tenantAgreed?: boolean
  tenantNote?: string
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
export type PayoutStatus = 'pendingApproval' | 'scheduled' | 'processing' | 'done' | 'failed' | 'cancelled'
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
  /** Annulation d'un séjour : réservation concernée (absente pour l'annulation d'un événement) */
  bookingId: string
  bookingReference: string
  /** Annulation d'un événement par l'organisateur : présents quand `bookingReference` est absent */
  eventId?: string
  eventTitle?: string
  at: ISODate
  reason: string
  penalty: number
  forceMajeure: boolean
  penaltyWaived: boolean
}

/* ---------- Administration de la plateforme (CDC §6) ---------- */

export type LocalizedText = Record<Language, string>

export type NotificationCategory = 'account' | 'partner' | 'catalog' | 'booking' | 'payment' | 'event' | 'rental' | 'claim' | 'messaging'
export type NotificationAudience = 'client' | 'partner' | 'staff' | 'any'

/** Modèle d'une notification (e-mail et / ou in-app), FR / EN, surchargeable par l'administration */
export type NotificationTemplate = {
  key: string
  category: NotificationCategory
  audience: NotificationAudience
  description: LocalizedText
  /** Variables disponibles, sans accolades */
  variables: string[]
  hasEmail: boolean
  hasNotif: boolean
  subject?: LocalizedText
  body?: LocalizedText
  notifTitle?: LocalizedText
  notifBody?: LocalizedText
  emailEnabled: boolean
  userCanDisable: boolean
  /** Textes modifiés par rapport au modèle par défaut du code */
  customized: boolean
}

/** Rôle du back-office (système ou personnalisé) et ses permissions par module */
export type AdminRoleRecord = {
  key: string
  name: LocalizedText
  description?: LocalizedText
  system: boolean
  usersCount: number
  permissions: Record<string, string[]>
}

export type HighlightLinkType = 'establishment' | 'event' | 'listing' | 'url'

/** Mise en avant de la page d'accueil */
export type Highlight = {
  id: string
  title: LocalizedText
  subtitle?: LocalizedText
  imageUrl?: string
  linkType: HighlightLinkType
  linkId?: string
  url?: string
  link: { type: HighlightLinkType; id?: string; slug?: string; label?: string; url?: string }
  position: number
  published: boolean
  startsAt?: ISODate
  endsAt?: ISODate
  updatedAt: ISODate
}

/** Modèle de contrat de location (corps FR / EN avec variables {{nom}}) */
export type LeaseTemplate = {
  id: string
  name: string
  description?: string
  body: LocalizedText
  isDefault: boolean
  active: boolean
  /** Baux rédigés à partir de ce modèle */
  usedBy: number
  updatedAt: ISODate
}

export type LeaseTemplateVariable = { name: string; description: LocalizedText }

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
  /** Type de notification (clé du catalogue : bookingConfirmed, rentReminder…) */
  kind?: string
}
