import type {
  AccountStatus,
  ApplicationStatus,
  BookingStatus,
  ClaimPriority,
  ClaimStatus,
  EstablishmentStatus,
  EventStatus,
  LeaseStatus,
  ListingStatus,
  PaymentStatus,
  PayoutStatus,
  RentStatus,
  SignatureStatus,
  TicketStatus,
} from './types'

// Couleur de badge par statut — même rendu dans les trois espaces.
// Libellés : clés i18n `status.<famille>.<statut>` (common.json).
export type Tone = 'neutral' | 'info' | 'success' | 'warning' | 'danger' | 'brand' | 'violet'

export const STATUS_TONES = {
  account: { active: 'success', pending: 'warning', blocked: 'danger', disabled: 'neutral' } satisfies Record<AccountStatus, Tone>,
  booking: {
    pending: 'warning',
    confirmed: 'success',
    modified: 'info',
    cancelledByClient: 'danger',
    cancelledByPartner: 'danger',
    cancelledByAdmin: 'danger',
    refunding: 'warning',
    refunded: 'neutral',
    completed: 'neutral',
    expired: 'neutral',
  } satisfies Record<BookingStatus, Tone>,
  establishment: { draft: 'neutral', pending: 'warning', approved: 'success', disabled: 'neutral', suspended: 'danger' } satisfies Record<
    EstablishmentStatus,
    Tone
  >,
  event: { draft: 'neutral', pending: 'warning', published: 'success', soldOut: 'brand', cancelled: 'danger', ended: 'neutral' } satisfies Record<
    EventStatus,
    Tone
  >,
  listing: { draft: 'neutral', pending: 'warning', published: 'success', reserved: 'info', rented: 'brand', archived: 'neutral' } satisfies Record<
    ListingStatus,
    Tone
  >,
  ticket: { valid: 'success', used: 'neutral', cancelled: 'danger', refunded: 'neutral' } satisfies Record<TicketStatus, Tone>,
  application: { visitRequested: 'info', visitConfirmed: 'info', submitted: 'warning', accepted: 'success', rejected: 'danger', withdrawn: 'neutral' } satisfies Record<
    ApplicationStatus,
    Tone
  >,
  signature: { toSign: 'warning', partiallySigned: 'info', signed: 'success', expired: 'danger' } satisfies Record<SignatureStatus, Tone>,
  lease: { draft: 'neutral', active: 'success', ended: 'neutral', terminated: 'danger' } satisfies Record<LeaseStatus, Tone>,
  rent: { upcoming: 'neutral', due: 'warning', paid: 'success', late: 'danger' } satisfies Record<RentStatus, Tone>,
  claim: {
    open: 'warning',
    inProgress: 'info',
    waitingClient: 'brand',
    forwarded: 'info',
    resolved: 'success',
    closed: 'neutral',
    rejected: 'danger',
  } satisfies Record<ClaimStatus, Tone>,
  priority: { low: 'neutral', normal: 'info', high: 'warning', urgent: 'danger' } satisfies Record<ClaimPriority, Tone>,
  payment: { pending: 'warning', paid: 'success', failed: 'danger', expired: 'neutral', partiallyRefunded: 'info', refunded: 'neutral' } satisfies Record<
    PaymentStatus,
    Tone
  >,
  payout: { pendingApproval: 'warning', scheduled: 'neutral', processing: 'info', done: 'success', failed: 'danger', cancelled: 'neutral' } satisfies Record<PayoutStatus, Tone>,
} as const

export type StatusFamily = keyof typeof STATUS_TONES
