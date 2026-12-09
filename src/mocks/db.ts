import type {
  AppNotification,
  AuthUser,
  Booking,
  Claim,
  Establishment,
  Lease,
  LeaseAmendment,
  LeaseInspection,
  Listing,
  PartnerCancellation,
  Payment,
  Payout,
  PdEvent,
  RentInstallment,
  RentalApplication,
  Ticket,
} from '@/domain/types'
import { daysFromNow } from './mock'

// Base de démonstration partagée par les trois espaces, en mémoire (réinitialisée au rechargement).
// Une action faite dans un espace (ex. validation d'un établissement par l'admin) se voit dans les autres.
// Règle : les features LISENT et MODIFIENT ces tableaux via leurs services ; elles n'éditent pas ce fichier.
// Données propres à un seul espace → `src/features/<espace>/mocks.ts`.

const img = (name: string) => `/demo/${name}.webp`

/* ---------- Comptes de démonstration ---------- */

export const users: AuthUser[] = [
  {
    id: 'u-client',
    firstName: 'Aïcha',
    lastName: 'Dossou',
    email: 'client@demo.paradis',
    phone: '+229 97 00 00 01',
    language: 'fr',
    roles: ['client'],
    status: 'active',
    createdAt: daysFromNow(-240),
  },
  {
    id: 'u-partner',
    firstName: 'Koffi',
    lastName: 'Agbodjan',
    email: 'partenaire@demo.paradis',
    phone: '+229 96 00 00 02',
    language: 'fr',
    roles: ['partner', 'client'],
    status: 'active',
    partner: {
      companyName: 'Agbodjan Hospitality',
      activities: ['host', 'organizer', 'landlord'],
      cancellationCount: 2,
      cancellationTolerance: 3,
      payoutMethod: { kind: 'mobileMoney', label: 'MTN MoMo •••• 0002' },
    },
    createdAt: daysFromNow(-400),
  },
  {
    id: 'u-partner-pending',
    firstName: 'Mireille',
    lastName: 'Houngbo',
    email: 'attente@demo.paradis',
    language: 'fr',
    roles: ['partner'],
    status: 'pending',
    partner: { companyName: 'Maison Houngbo', activities: ['host'], cancellationCount: 0, cancellationTolerance: 3 },
    createdAt: daysFromNow(-3),
  },
  {
    id: 'u-partner-blocked',
    firstName: 'Serge',
    lastName: 'Adjovi',
    email: 'bloque@demo.paradis',
    language: 'fr',
    roles: ['partner'],
    status: 'blocked',
    partner: {
      companyName: 'Résidence Adjovi',
      activities: ['host'],
      cancellationCount: 4,
      cancellationTolerance: 3,
      payoutMethod: { kind: 'bank', label: 'BOA Bénin •••• 4410' },
    },
    createdAt: daysFromNow(-500),
  },
  {
    id: 'u-admin',
    firstName: 'Équipe',
    lastName: 'Paradis',
    email: 'admin@demo.paradis',
    language: 'fr',
    roles: ['admin'],
    status: 'active',
    adminRole: 'superAdmin',
    createdAt: daysFromNow(-600),
  },
  {
    id: 'u-support',
    firstName: 'Nadège',
    lastName: 'Kpossou',
    email: 'support@demo.paradis',
    language: 'fr',
    roles: ['admin'],
    status: 'active',
    adminRole: 'support',
    createdAt: daysFromNow(-200),
  },
  {
    id: 'u-finance',
    firstName: 'Rodrigue',
    lastName: 'Ahouansou',
    email: 'finance@demo.paradis',
    language: 'fr',
    roles: ['admin'],
    status: 'active',
    adminRole: 'finance',
    createdAt: daysFromNow(-180),
  },
  {
    id: 'u-realestate',
    firstName: 'Carine',
    lastName: 'Zinsou',
    email: 'immobilier@demo.paradis',
    language: 'fr',
    roles: ['admin'],
    status: 'active',
    adminRole: 'realEstate',
    createdAt: daysFromNow(-150),
  },
  {
    id: 'u-client-2',
    firstName: 'John',
    lastName: 'Mensah',
    email: 'john.mensah@example.com',
    language: 'en',
    roles: ['client'],
    status: 'active',
    createdAt: daysFromNow(-90),
  },
  {
    id: 'u-client-3',
    firstName: 'Fatou',
    lastName: 'Sow',
    email: 'fatou.sow@example.com',
    language: 'fr',
    roles: ['client'],
    status: 'active',
    createdAt: daysFromNow(-30),
  },
]

/** Mot de passe unique des comptes de démo */
export const DEMO_PASSWORD = 'demo1234'

/* ---------- Établissements ---------- */

export const establishments: Establishment[] = [
  {
    id: 'est-1', name: 'Villa du Littoral', category: 'villa', city: 'Cotonou', coverUrl: img('villa-du-littoral'),
    photoCount: 12, videoCount: 1, pricePerNight: 85000, capacity: 8, status: 'approved',
    partnerId: 'u-partner', partnerName: 'Agbodjan Hospitality', updatedAt: daysFromNow(-12),
  },
  {
    id: 'est-2', name: 'Résidence Les Palmiers', category: 'residence', city: 'Cotonou', coverUrl: img('residence-les-palmiers'),
    photoCount: 9, videoCount: 0, pricePerNight: 42000, capacity: 4, status: 'approved',
    partnerId: 'u-partner', partnerName: 'Agbodjan Hospitality', updatedAt: daysFromNow(-30),
  },
  {
    id: 'est-3', name: 'Écolodge de Ouidah', category: 'ecolodge', city: 'Ouidah', coverUrl: img('ecolodge-ouidah'),
    photoCount: 6, videoCount: 1, pricePerNight: 38000, capacity: 3, status: 'pending',
    partnerId: 'u-partner', partnerName: 'Agbodjan Hospitality', updatedAt: daysFromNow(-1),
    reviewNote: undefined,
  },
  {
    id: 'est-4', name: 'Hôtel Le Lagon', category: 'hotel', city: 'Cotonou', coverUrl: img('hotel-azalai-cotonou'),
    photoCount: 15, videoCount: 2, pricePerNight: 65000, capacity: 2, status: 'suspended',
    partnerId: 'u-partner-blocked', partnerName: 'Résidence Adjovi', updatedAt: daysFromNow(-5),
  },
  {
    id: 'est-5', name: 'Maison d’hôtes Houngbo', category: 'guesthouse', city: 'Grand-Popo', coverUrl: img('grand-popo'),
    photoCount: 4, videoCount: 0, pricePerNight: 25000, capacity: 4, status: 'draft',
    partnerId: 'u-partner-pending', partnerName: 'Maison Houngbo', updatedAt: daysFromNow(-2),
    reviewNote: 'Ajoutez au moins 8 photos horizontales (4 actuellement).',
  },
]

/* ---------- Réservations : arrivées réparties autour des seuils 72 h / 48 h ---------- */

const booking = (b: Omit<Booking, 'versions' | 'paymentStatus' | 'createdAt'> & Partial<Booking>): Booking => ({
  paymentStatus: 'paid',
  createdAt: daysFromNow(-20),
  versions: [],
  ...b,
})

export const bookings: Booking[] = [
  booking({
    id: 'bk-1', reference: 'PD-24811', establishmentId: 'est-1', establishmentName: 'Villa du Littoral', establishmentCity: 'Cotonou',
    coverUrl: img('villa-du-littoral'), partnerId: 'u-partner', clientId: 'u-client', clientName: 'Aïcha Dossou', clientEmail: 'client@demo.paradis',
    checkIn: daysFromNow(12, 14), checkOut: daysFromNow(16, 11), guests: 4, roomType: 'Villa entière',
    stayAmount: 340000, serviceFee: 17000, total: 357000, status: 'confirmed',
  }),
  booking({
    id: 'bk-2', reference: 'PD-24790', establishmentId: 'est-2', establishmentName: 'Résidence Les Palmiers', establishmentCity: 'Cotonou',
    coverUrl: img('residence-les-palmiers'), partnerId: 'u-partner', clientId: 'u-client', clientName: 'Aïcha Dossou', clientEmail: 'client@demo.paradis',
    checkIn: daysFromNow(2, 14), checkOut: daysFromNow(5, 11), guests: 2, roomType: 'Appartement 2 pièces',
    stayAmount: 126000, serviceFee: 6300, total: 132300, status: 'modified',
    versions: [{ at: daysFromNow(-6), checkIn: daysFromNow(1, 14), checkOut: daysFromNow(3, 11), guests: 2, total: 88200, note: 'Prolongation d’une nuit' }],
  }),
  booking({
    id: 'bk-3', reference: 'PD-24702', establishmentId: 'est-1', establishmentName: 'Villa du Littoral', establishmentCity: 'Cotonou',
    coverUrl: img('villa-du-littoral'), partnerId: 'u-partner', clientId: 'u-client-2', clientName: 'John Mensah', clientEmail: 'john.mensah@example.com',
    checkIn: daysFromNow(1, 10), checkOut: daysFromNow(4, 11), guests: 6, roomType: 'Villa entière',
    stayAmount: 255000, serviceFee: 12750, total: 267750, status: 'confirmed',
  }),
  booking({
    id: 'bk-4', reference: 'PD-24655', establishmentId: 'est-2', establishmentName: 'Résidence Les Palmiers', establishmentCity: 'Cotonou',
    coverUrl: img('residence-les-palmiers'), partnerId: 'u-partner', clientId: 'u-client', clientName: 'Aïcha Dossou', clientEmail: 'client@demo.paradis',
    checkIn: daysFromNow(-40, 14), checkOut: daysFromNow(-37, 11), guests: 2, roomType: 'Studio',
    stayAmount: 96000, serviceFee: 4800, total: 100800, status: 'completed',
  }),
  booking({
    id: 'bk-5', reference: 'PD-24610', establishmentId: 'est-4', establishmentName: 'Hôtel Le Lagon', establishmentCity: 'Cotonou',
    coverUrl: img('hotel-azalai-cotonou'), partnerId: 'u-partner-blocked', clientId: 'u-client', clientName: 'Aïcha Dossou', clientEmail: 'client@demo.paradis',
    checkIn: daysFromNow(-8, 14), checkOut: daysFromNow(-6, 11), guests: 2, roomType: 'Chambre Deluxe',
    stayAmount: 130000, serviceFee: 6500, total: 136500, status: 'refunded', paymentStatus: 'refunded',
    cancellation: { by: 'partner', at: daysFromNow(-11), reason: 'Travaux imprévus dans la chambre', penalty: 6500 },
    refund: { amount: 136500, status: 'done' },
  }),
  booking({
    id: 'bk-6', reference: 'PD-24877', establishmentId: 'est-1', establishmentName: 'Villa du Littoral', establishmentCity: 'Cotonou',
    coverUrl: img('villa-du-littoral'), partnerId: 'u-partner', clientId: 'u-client-3', clientName: 'Fatou Sow', clientEmail: 'fatou.sow@example.com',
    checkIn: daysFromNow(25, 14), checkOut: daysFromNow(28, 11), guests: 3, roomType: 'Villa entière',
    stayAmount: 255000, serviceFee: 12750, total: 267750, status: 'pending', paymentStatus: 'pending', createdAt: daysFromNow(0, -2),
  }),
  booking({
    id: 'bk-7', reference: 'PD-24702B', establishmentId: 'est-2', establishmentName: 'Résidence Les Palmiers', establishmentCity: 'Cotonou',
    coverUrl: img('residence-les-palmiers'), partnerId: 'u-partner', clientId: 'u-client-2', clientName: 'John Mensah', clientEmail: 'john.mensah@example.com',
    checkIn: daysFromNow(9, 14), checkOut: daysFromNow(11, 11), guests: 1, roomType: 'Studio',
    stayAmount: 84000, serviceFee: 4200, total: 88200, status: 'cancelledByClient', paymentStatus: 'partiallyRefunded',
    cancellation: { by: 'client', at: daysFromNow(-1), penalty: 0 }, refund: { amount: 84000, status: 'processing' },
  }),
]

/* ---------- Événements et billets ---------- */

export const events: PdEvent[] = [
  {
    id: 'ev-1', title: 'Bénin Jazz Festival', category: 'festival', startAt: daysFromNow(18, 18), endAt: daysFromNow(20, 23),
    city: 'Cotonou', venue: 'Esplanade de l’Amazone', coverUrl: img('benin-jazz-festival'), organizerId: 'u-partner', organizerName: 'Agbodjan Hospitality',
    ticketTypes: [
      { id: 'tt-1', name: 'Pass 1 jour', price: 10000, capacity: 800, sold: 512 },
      { id: 'tt-2', name: 'Pass 3 jours', price: 25000, capacity: 300, sold: 287 },
      { id: 'tt-3', name: 'VIP', price: 60000, capacity: 50, sold: 50 },
    ],
    status: 'published', featured: true,
  },
  {
    id: 'ev-2', title: 'Festival des masques Zangbeto', category: 'culture', startAt: daysFromNow(40, 16), endAt: daysFromNow(40, 22),
    city: 'Porto-Novo', venue: 'Place Toffa Ier', coverUrl: img('festival-masques-zangbeto'), organizerId: 'u-partner', organizerName: 'Agbodjan Hospitality',
    ticketTypes: [{ id: 'tt-4', name: 'Entrée', price: 5000, capacity: 1200, sold: 140 }],
    status: 'pending', featured: false,
  },
  {
    id: 'ev-3', title: 'Marathon international de Cotonou', category: 'sport', startAt: daysFromNow(60, 6), endAt: daysFromNow(60, 13),
    city: 'Cotonou', venue: 'Boulevard de la Marina', coverUrl: img('marathon-international-cotonou'), organizerId: 'u-org-ext', organizerName: 'Association Cotonou Running',
    ticketTypes: [{ id: 'tt-5', name: 'Dossard 42 km', price: 15000, capacity: 2000, sold: 940 }],
    status: 'published', featured: true,
  },
  {
    id: 'ev-4', title: 'Foire internationale de l’artisanat', category: 'culture', startAt: daysFromNow(-20, 9), endAt: daysFromNow(-16, 19),
    city: 'Cotonou', venue: 'Palais des congrès', coverUrl: img('foire-internationale-artisanat'), organizerId: 'u-partner', organizerName: 'Agbodjan Hospitality',
    ticketTypes: [{ id: 'tt-6', name: 'Entrée libre', price: 0, capacity: 5000, sold: 3210 }],
    status: 'ended', featured: false,
  },
]

export const tickets: Ticket[] = [
  {
    id: 'tk-1', reference: 'TK-55102', eventId: 'ev-1', eventTitle: 'Bénin Jazz Festival', eventStartAt: daysFromNow(18, 18), venue: 'Esplanade de l’Amazone',
    city: 'Cotonou', coverUrl: img('benin-jazz-festival'), ticketTypeName: 'Pass 3 jours', quantity: 2, unitPrice: 25000, serviceFee: 2500, total: 52500,
    holderId: 'u-client', holderName: 'Aïcha Dossou', qrCode: 'PD-TK-55102-7F3A', status: 'valid', purchasedAt: daysFromNow(-4),
  },
  {
    id: 'tk-2', reference: 'TK-54011', eventId: 'ev-4', eventTitle: 'Foire internationale de l’artisanat', eventStartAt: daysFromNow(-20, 9), venue: 'Palais des congrès',
    city: 'Cotonou', coverUrl: img('foire-internationale-artisanat'), ticketTypeName: 'Entrée libre', quantity: 1, unitPrice: 0, serviceFee: 0, total: 0,
    holderId: 'u-client', holderName: 'Aïcha Dossou', qrCode: 'PD-TK-54011-1C9E', status: 'used', purchasedAt: daysFromNow(-25),
  },
  {
    id: 'tk-3', reference: 'TK-55190', eventId: 'ev-1', eventTitle: 'Bénin Jazz Festival', eventStartAt: daysFromNow(18, 18), venue: 'Esplanade de l’Amazone',
    city: 'Cotonou', coverUrl: img('benin-jazz-festival'), ticketTypeName: 'Pass 1 jour', quantity: 1, unitPrice: 10000, serviceFee: 1000, total: 11000,
    holderId: 'u-client-2', holderName: 'John Mensah', qrCode: 'PD-TK-55190-88B2', status: 'valid', purchasedAt: daysFromNow(-2),
  },
]

/* ---------- Location longue durée ---------- */

export const listings: Listing[] = [
  {
    id: 'ls-1', title: 'Appartement meublé à Cotonou', type: 'apartment', furnished: true, surface: 85, rooms: 3, rent: 350000, charges: 25000,
    deposit: 700000, city: 'Cotonou', district: 'Haie Vive', coverUrl: img('appartement-meuble-cotonou'), availableFrom: daysFromNow(-60),
    status: 'rented', ownerId: 'u-partner', ownerName: 'Agbodjan Hospitality', managedByAgency: false,
  },
  {
    id: 'ls-2', title: 'Maison avec jardin à Calavi', type: 'house', furnished: false, surface: 140, rooms: 5, rent: 280000, charges: 0,
    deposit: 560000, city: 'Abomey-Calavi', district: 'Tankpè', coverUrl: img('maison-jardin-calavi'), availableFrom: daysFromNow(15),
    status: 'published', ownerId: 'u-partner', ownerName: 'Agbodjan Hospitality', managedByAgency: false,
  },
  {
    id: 'ls-3', title: 'Résidence sécurisée à Akpakpa', type: 'apartment', furnished: true, surface: 70, rooms: 2, rent: 250000, charges: 20000,
    deposit: 500000, city: 'Cotonou', district: 'Akpakpa', coverUrl: img('residence-securisee-akpakpa'), availableFrom: daysFromNow(5),
    status: 'pending', ownerId: 'agency', ownerName: 'Agence Paradis', managedByAgency: true,
  },
]

export const applications: RentalApplication[] = [
  {
    id: 'ap-1', listingId: 'ls-2', listingTitle: 'Maison avec jardin à Calavi', applicantId: 'u-client-3', applicantName: 'Fatou Sow', ownerId: 'u-partner',
    message: 'Mutation professionnelle à Cotonou pour 2 ans, famille de 4 personnes.', documents: [
      { id: 'doc-1', name: 'piece-identite.pdf', kind: 'file', size: 420_000, url: '#' },
      { id: 'doc-2', name: 'contrat-de-travail.pdf', kind: 'file', size: 880_000, url: '#' },
    ], status: 'submitted', createdAt: daysFromNow(-2),
  },
  {
    id: 'ap-2', listingId: 'ls-2', listingTitle: 'Maison avec jardin à Calavi', applicantId: 'u-client-2', applicantName: 'John Mensah', ownerId: 'u-partner',
    message: 'Visite possible samedi matin ?', documents: [], visitAt: daysFromNow(3, 10), status: 'visitRequested', createdAt: daysFromNow(-1),
  },
  {
    id: 'ap-3', listingId: 'ls-1', listingTitle: 'Appartement meublé à Cotonou', applicantId: 'u-client', applicantName: 'Aïcha Dossou', ownerId: 'u-partner',
    message: 'Dossier complet pour un bail de 12 mois.', documents: [{ id: 'doc-3', name: 'dossier-locataire.pdf', kind: 'file', size: 1_200_000, url: '#' }],
    status: 'accepted', createdAt: daysFromNow(-75),
  },
]

export const leases: Lease[] = [
  {
    id: 'le-1', number: 'BAIL-2026-0012', listingId: 'ls-1', listingTitle: 'Appartement meublé à Cotonou', tenantId: 'u-client', tenantName: 'Aïcha Dossou',
    landlordId: 'u-partner', landlordName: 'Agbodjan Hospitality', startDate: daysFromNow(-60), endDate: daysFromNow(305), rent: 350000, charges: 25000,
    deposit: 700000, signatureStatus: 'signed', status: 'active', documentUrl: '#',
  },
  {
    id: 'le-2', number: 'AVENANT-2026-0012-1', listingId: 'ls-1', listingTitle: 'Appartement meublé à Cotonou — avenant parking', tenantId: 'u-client',
    tenantName: 'Aïcha Dossou', landlordId: 'u-partner', landlordName: 'Agbodjan Hospitality', startDate: daysFromNow(10), endDate: daysFromNow(305),
    rent: 365000, charges: 25000, deposit: 0, signatureStatus: 'partiallySigned', status: 'draft', documentUrl: '#',
  },
]

const month = (offset: number) => {
  const d = new Date()
  d.setMonth(d.getMonth() + offset, 5)
  return d
}
const period = (offset: number) => month(offset).toISOString().slice(0, 7)

export const rents: RentInstallment[] = [-2, -1, 0, 1, 2].map((offset) => ({
  id: `rt-${offset + 3}`,
  leaseId: 'le-1',
  period: period(offset),
  dueDate: month(offset).toISOString(),
  amount: 375000,
  serviceFee: 7500,
  status: offset < 0 ? 'paid' : offset === 0 ? 'due' : 'upcoming',
  paidAt: offset < 0 ? month(offset).toISOString() : undefined,
  receiptUrl: offset < 0 ? '#' : undefined,
}))

/* ---------- Réclamations ---------- */

export const claims: Claim[] = [
  {
    id: 'cl-1', number: 'REC-1042', category: 'stay', subject: 'Climatisation en panne à l’arrivée', status: 'inProgress', priority: 'high',
    clientId: 'u-client', clientName: 'Aïcha Dossou', related: { kind: 'booking', id: 'bk-4', label: 'PD-24655 · Résidence Les Palmiers' },
    partnerId: 'u-partner', assigneeName: 'Nadège Kpossou', createdAt: daysFromNow(-3), updatedAt: daysFromNow(-1),
    messages: [
      { id: 'm-1', authorName: 'Aïcha Dossou', authorRole: 'client', body: 'La climatisation ne fonctionnait pas pendant les deux premières nuits.', at: daysFromNow(-3),
        attachments: [{ id: 'at-1', name: 'climatiseur.jpg', kind: 'photo', size: 2_400_000, url: '/demo/residence-les-palmiers.webp' }] },
      { id: 'm-2', authorName: 'Nadège Kpossou', authorRole: 'support', body: 'Merci pour votre message. Nous avons contacté l’établissement et revenons vers vous sous 24 h.', at: daysFromNow(-2), attachments: [] },
    ],
  },
  {
    id: 'cl-2', number: 'REC-1038', category: 'refund', subject: 'Remboursement non reçu après annulation', status: 'resolved', priority: 'normal',
    clientId: 'u-client', clientName: 'Aïcha Dossou', related: { kind: 'booking', id: 'bk-5', label: 'PD-24610 · Hôtel Le Lagon' },
    assigneeName: 'Rodrigue Ahouansou', createdAt: daysFromNow(-10), updatedAt: daysFromNow(-7), satisfaction: 5,
    messages: [
      { id: 'm-3', authorName: 'Aïcha Dossou', authorRole: 'client', body: 'Je n’ai pas encore reçu mon remboursement.', at: daysFromNow(-10), attachments: [] },
      { id: 'm-4', authorName: 'Rodrigue Ahouansou', authorRole: 'support', body: 'Le remboursement de 136 500 FCFA a été effectué sur votre compte Mobile Money.', at: daysFromNow(-7), attachments: [] },
    ],
  },
  {
    id: 'cl-3', number: 'REC-1045', category: 'payment', subject: 'Double débit Mobile Money', status: 'open', priority: 'urgent',
    clientId: 'u-client-2', clientName: 'John Mensah', related: { kind: 'booking', id: 'bk-3', label: 'PD-24702 · Villa du Littoral' },
    createdAt: daysFromNow(0, -5), updatedAt: daysFromNow(0, -5),
    messages: [{ id: 'm-5', authorName: 'John Mensah', authorRole: 'client', body: 'I was charged twice for the same booking.', at: daysFromNow(0, -5), attachments: [] }],
  },
  {
    id: 'cl-4', number: 'REC-1031', category: 'event', subject: 'Billet non reçu par email', status: 'closed', priority: 'low',
    clientId: 'u-client-3', clientName: 'Fatou Sow', createdAt: daysFromNow(-20), updatedAt: daysFromNow(-19), satisfaction: 4,
    messages: [{ id: 'm-6', authorName: 'Fatou Sow', authorRole: 'client', body: 'Je n’ai pas reçu mon e-billet.', at: daysFromNow(-20), attachments: [] }],
  },
]

/* ---------- Paiements et reversements ---------- */

export const payments: Payment[] = [
  { id: 'pay-1', reference: 'FPX-90311', kind: 'stay', payerId: 'u-client', payerName: 'Aïcha Dossou', amount: 357000, serviceFee: 17000, method: 'mobileMoney', status: 'paid', objectLabel: 'PD-24811', createdAt: daysFromNow(-20) },
  { id: 'pay-2', reference: 'FPX-90402', kind: 'modification', payerId: 'u-client', payerName: 'Aïcha Dossou', amount: 44100, serviceFee: 2100, method: 'mobileMoney', status: 'paid', objectLabel: 'PD-24790', createdAt: daysFromNow(-6) },
  { id: 'pay-3', reference: 'FPX-90455', kind: 'ticket', payerId: 'u-client', payerName: 'Aïcha Dossou', amount: 52500, serviceFee: 2500, method: 'card', status: 'paid', objectLabel: 'TK-55102', createdAt: daysFromNow(-4) },
  { id: 'pay-4', reference: 'FPX-90470', kind: 'rent', payerId: 'u-client', payerName: 'Aïcha Dossou', amount: 382500, serviceFee: 7500, method: 'mobileMoney', status: 'paid', objectLabel: `BAIL-2026-0012 · ${period(-1)}`, createdAt: daysFromNow(-30) },
  { id: 'pay-5', reference: 'FPX-90501', kind: 'stay', payerId: 'u-client-2', payerName: 'John Mensah', amount: 267750, serviceFee: 12750, method: 'mobileMoney', status: 'paid', objectLabel: 'PD-24702', createdAt: daysFromNow(-9) },
  { id: 'pay-6', reference: 'FPX-90502', kind: 'stay', payerId: 'u-client-2', payerName: 'John Mensah', amount: 267750, serviceFee: 12750, method: 'mobileMoney', status: 'paid', objectLabel: 'PD-24702 (doublon)', createdAt: daysFromNow(-9) },
  { id: 'pay-7', reference: 'FPX-90533', kind: 'stay', payerId: 'u-client-3', payerName: 'Fatou Sow', amount: 267750, serviceFee: 12750, method: 'card', status: 'pending', objectLabel: 'PD-24877', createdAt: daysFromNow(0, -2) },
  { id: 'pay-8', reference: 'FPX-90298', kind: 'stay', payerId: 'u-client', payerName: 'Aïcha Dossou', amount: 136500, serviceFee: 6500, method: 'mobileMoney', status: 'refunded', objectLabel: 'PD-24610', createdAt: daysFromNow(-25) },
]

export const payouts: Payout[] = [
  { id: 'po-1', reference: 'REV-7101', kind: 'stayPayout', beneficiaryId: 'u-partner', beneficiaryName: 'Agbodjan Hospitality', gross: 96000, penalties: 0, net: 96000, status: 'done', objectLabel: 'PD-24655', scheduledAt: daysFromNow(-39), executedAt: daysFromNow(-39), requiresApproval: false },
  { id: 'po-2', reference: 'REV-7140', kind: 'rentPayout', beneficiaryId: 'u-partner', beneficiaryName: 'Agbodjan Hospitality', gross: 375000, penalties: 0, net: 375000, status: 'done', objectLabel: `BAIL-2026-0012 · ${period(-1)}`, scheduledAt: daysFromNow(-29), executedAt: daysFromNow(-29), requiresApproval: false },
  { id: 'po-3', reference: 'REV-7188', kind: 'stayPayout', beneficiaryId: 'u-partner', beneficiaryName: 'Agbodjan Hospitality', gross: 255000, penalties: 12750, net: 242250, status: 'scheduled', objectLabel: 'PD-24702', scheduledAt: daysFromNow(2), requiresApproval: false },
  { id: 'po-4', reference: 'REV-7190', kind: 'ticketPayout', beneficiaryId: 'u-partner', beneficiaryName: 'Agbodjan Hospitality', gross: 15295000, penalties: 0, net: 15295000, status: 'scheduled', objectLabel: 'Bénin Jazz Festival', scheduledAt: daysFromNow(21), requiresApproval: true },
  { id: 'po-5', reference: 'RMB-3301', kind: 'refund', beneficiaryId: 'u-client-2', beneficiaryName: 'John Mensah', gross: 84000, penalties: 0, net: 84000, status: 'processing', objectLabel: 'PD-24702B', scheduledAt: daysFromNow(-1), requiresApproval: false },
  { id: 'po-6', reference: 'RMB-3290', kind: 'refund', beneficiaryId: 'u-client', beneficiaryName: 'Aïcha Dossou', gross: 136500, penalties: 0, net: 136500, status: 'done', objectLabel: 'PD-24610', scheduledAt: daysFromNow(-8), executedAt: daysFromNow(-7), requiresApproval: false },
  { id: 'po-7', reference: 'REV-7051', kind: 'stayPayout', beneficiaryId: 'u-partner-blocked', beneficiaryName: 'Résidence Adjovi', gross: 180000, penalties: 26000, net: 154000, status: 'failed', objectLabel: 'PD-24390', scheduledAt: daysFromNow(-15), requiresApproval: false },
]

/* ---------- Annulations partenaire ---------- */

export const partnerCancellations: PartnerCancellation[] = [
  { id: 'pc-1', partnerId: 'u-partner', bookingId: 'bk-x1', bookingReference: 'PD-23988', at: daysFromNow(-150), reason: 'Double réservation sur une plateforme externe', penalty: 9000, forceMajeure: false, penaltyWaived: false },
  { id: 'pc-2', partnerId: 'u-partner', bookingId: 'bk-x2', bookingReference: 'PD-24350', at: daysFromNow(-45), reason: 'Dégât des eaux', penalty: 7500, forceMajeure: false, penaltyWaived: false },
  { id: 'pc-3', partnerId: 'u-partner-blocked', bookingId: 'bk-x3', bookingReference: 'PD-23501', at: daysFromNow(-200), reason: 'Indisponibilité', penalty: 5000, forceMajeure: false, penaltyWaived: false },
  { id: 'pc-4', partnerId: 'u-partner-blocked', bookingId: 'bk-x4', bookingReference: 'PD-23877', at: daysFromNow(-120), reason: 'Indisponibilité', penalty: 6000, forceMajeure: false, penaltyWaived: false },
  { id: 'pc-5', partnerId: 'u-partner-blocked', bookingId: 'bk-x5', bookingReference: 'PD-24390', at: daysFromNow(-60), reason: 'Travaux', penalty: 9000, forceMajeure: false, penaltyWaived: false },
  { id: 'pc-6', partnerId: 'u-partner-blocked', bookingId: 'bk-5', bookingReference: 'PD-24610', at: daysFromNow(-11), reason: 'Travaux imprévus dans la chambre', penalty: 6500, forceMajeure: false, penaltyWaived: false },
]

/* ---------- Notifications ---------- */

export const notifications: AppNotification[] = [
  { id: 'n-1', userId: 'u-client', title: 'Réservation modifiée', body: 'Résidence Les Palmiers : vos nouvelles dates sont confirmées.', at: daysFromNow(-6), read: true, to: '/espace-client/reservations/bk-2', kind: 'bookingChanged' },
  { id: 'n-2', userId: 'u-client', title: 'Loyer à payer', body: 'Votre loyer du mois est dû le 5.', at: daysFromNow(0, -3), read: false, to: '/espace-client/locations', kind: 'rentReminder' },
  { id: 'n-3', userId: 'u-client', title: 'Réponse du support', body: 'REC-1042 : un agent vous a répondu.', at: daysFromNow(-2), read: false, to: '/espace-client/reclamations/cl-1', kind: 'claimReply' },
  { id: 'n-4', userId: 'u-partner', title: 'Nouvelle réservation', body: 'Villa du Littoral : PD-24877 en attente de paiement.', at: daysFromNow(0, -2), read: false, to: '/espace-partenaire/reservations' },
  { id: 'n-5', userId: 'u-partner', title: 'Avertissement 2/3', body: 'Deuxième annulation comptabilisée sur 12 mois.', at: daysFromNow(-45), read: true, to: '/espace-partenaire/annulations' },
  { id: 'n-6', userId: 'u-partner', title: 'Nouvelle candidature', body: 'Maison avec jardin à Calavi : dossier de Fatou Sow.', at: daysFromNow(-2), read: false, to: '/espace-partenaire/candidatures' },
  { id: 'n-7', userId: 'u-admin', title: 'Réclamation urgente', body: 'REC-1045 : double débit Mobile Money.', at: daysFromNow(0, -5), read: false, to: '/admin/reclamations' },
  { id: 'n-8', userId: 'u-admin', title: 'Validation en attente', body: 'Écolodge de Ouidah attend votre validation.', at: daysFromNow(-1), read: false, to: '/admin/etablissements' },
  { id: 'n-9', userId: 'u-partner-blocked', title: 'Compte bloqué', body: 'Votre compte est bloqué après 4 annulations en 12 mois.', at: daysFromNow(-11), read: false },
]

/* ---------- Avenants et états des lieux (contrat BAIL-2026-0012) ---------- */

export const leaseAmendments: LeaseAmendment[] = [
  {
    id: 'am-1', leaseId: 'le-1', number: 'AV-2026-0012-1', kind: 'rentChange', description: 'Ajout d’une place de parking couverte : loyer porté à 365 000 FCFA.',
    effectiveDate: daysFromNow(30).slice(0, 10), changes: { rent: 365000 }, signatureStatus: 'partiallySigned',
    signatures: [{ role: 'landlord', signed: true, signedAt: daysFromNow(-2) }, { role: 'tenant', signed: false }], documentUrl: '#', createdAt: daysFromNow(-2),
  },
]

export const leaseInspections: LeaseInspection[] = [
  {
    id: 'in-1', leaseId: 'le-1', kind: 'entry', status: 'done', scheduledAt: daysFromNow(-60), doneAt: daysFromNow(-60),
    notes: 'Logement propre, compteurs relevés en présence des deux parties.',
    items: [
      { room: 'Salon', item: 'Murs et plafond', condition: 'good' },
      { room: 'Salon', item: 'Climatiseur', condition: 'new' },
      { room: 'Cuisine', item: 'Plan de travail', condition: 'fair', comment: 'Rayure légère près de l’évier' },
      { room: 'Chambre', item: 'Porte-fenêtre', condition: 'good' },
    ],
    documentUrl: '#',
  },
  { id: 'in-2', leaseId: 'le-1', kind: 'exit', status: 'toSchedule', items: [] },
]

/* ---------- Préférences de notification (catalogue réduit) ---------- */

export type NotificationPreferenceRow = { key: string; category: string; description: { fr: string; en: string }; hasEmail: boolean; hasNotif: boolean; email: boolean; inApp: boolean }

export const notificationPreferences: Record<string, NotificationPreferenceRow[]> = {
  'u-client': [
    { key: 'bookingReminder', category: 'booking', description: { fr: 'Rappel la veille de l’arrivée', en: 'Reminder the day before check-in' }, hasEmail: true, hasNotif: true, email: true, inApp: true },
    { key: 'paymentConfirmed', category: 'payment', description: { fr: 'Paiement reçu (reçu de paiement)', en: 'Payment received (payment receipt)' }, hasEmail: true, hasNotif: true, email: true, inApp: true },
    { key: 'eventReminder', category: 'event', description: { fr: 'Rappel la veille de l’événement', en: 'Reminder the day before the event' }, hasEmail: true, hasNotif: true, email: true, inApp: true },
    { key: 'rentReminder', category: 'rental', description: { fr: 'Rappel de loyer (J-5, J0, J+3)', en: 'Rent reminder (D-5, D0, D+3)' }, hasEmail: true, hasNotif: true, email: true, inApp: true },
    { key: 'rentReceipt', category: 'rental', description: { fr: 'Quittance de loyer après paiement', en: 'Rent receipt after payment' }, hasEmail: true, hasNotif: false, email: true, inApp: true },
    { key: 'newClientMessage', category: 'messaging', description: { fr: 'Nouveau message dans la messagerie', en: 'New message in the inbox' }, hasEmail: false, hasNotif: true, email: true, inApp: true },
  ],
}

/** Recherche d'un compte (nom affichable) */
export const findUser = (id: string) => users.find((u) => u.id === id)
export const fullName = (u: Pick<AuthUser, 'firstName' | 'lastName'>) => `${u.firstName} ${u.lastName}`
