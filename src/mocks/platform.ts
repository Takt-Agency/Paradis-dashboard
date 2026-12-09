import { ADMIN_PERMISSIONS } from '@/auth/permissions'
import type { AdminRoleRecord, Highlight, LeaseTemplate, LeaseTemplateVariable, LocalizedText, NotificationCategory, NotificationTemplate } from '@/domain/types'
import { daysFromNow } from './mock'

// Données de démo de l'administration de la plateforme : modèles de notifications, rôles, mises en avant,
// modèles de contrats (CDC §6). Les écrans les modifient en mémoire jusqu'au rechargement.

const L = (fr: string, en: string): LocalizedText => ({ fr, en })

/* ---------- Modèles de notifications ---------- */

export const NOTIFICATION_CATEGORIES: NotificationCategory[] = ['account', 'partner', 'catalog', 'booking', 'payment', 'event', 'rental', 'claim', 'messaging']

/** Valeurs d'exemple pour l'aperçu (mêmes clés que l'API) */
export const SAMPLE_VARS: Record<string, string> = {
  firstName: 'Aïcha', inviter: 'Jean Dossou', link: 'https://app.paradis-direct.com/…', reason: 'documents incomplets', company: 'Hôtel du Lac',
  count: '3', tolerance: '3', months: '12', name: 'Hôtel du Lac', title: 'Festival des Masques', reference: 'PD-10234',
  establishment: 'Hôtel du Lac', checkIn: '12/01/2027', checkOut: '14/01/2027', guests: '2', total: '126 000 FCFA', client: 'Aïcha Dossou', roomType: 'Chambre double',
  refund: '60 000 FCFA', penalty: '60 000 FCFA', amount: '45 000 FCFA', date: '20/02/2027 19:00', venue: 'Palais des Congrès', quantity: '2',
  applicant: 'Aïcha Dossou', number: 'BL-2027-014', period: '2027-02', dueDate: '05/02/2027', subject: 'Chambre non conforme', author: 'Le support', status: 'en cours',
}

const hello = L('Bonjour {{firstName}},\n\n', 'Hello {{firstName}},\n\n')
const sign = L('\n\nL’équipe Paradis Direct', '\n\nThe Paradis Direct team')
const mail = (body: LocalizedText): LocalizedText => L(hello.fr + body.fr + sign.fr, hello.en + body.en + sign.en)

type Def = Omit<NotificationTemplate, 'emailEnabled' | 'customized' | 'hasEmail' | 'hasNotif' | 'userCanDisable'> & { userCanDisable?: boolean }
const def = (d: Def): NotificationTemplate => ({
  ...d,
  hasEmail: Boolean(d.subject),
  hasNotif: Boolean(d.notifTitle),
  emailEnabled: Boolean(d.subject),
  userCanDisable: d.userCanDisable ?? false,
  customized: false,
})

/** Modèles par défaut du code (cible du « rétablir ») */
export const notificationDefaults: NotificationTemplate[] = [
  def({
    key: 'verifyEmail', category: 'account', audience: 'any', variables: ['firstName', 'link'],
    description: L('Lien de confirmation de l’adresse e-mail à l’inscription', 'E-mail confirmation link at sign-up'),
    subject: L('Confirmez votre adresse e-mail', 'Confirm your e-mail address'),
    body: mail(L('Confirmez votre adresse e-mail pour activer votre compte Paradis Direct :\n{{link}}\n\nCe lien est valable 48 heures.', 'Please confirm your e-mail address to activate your Paradis Direct account:\n{{link}}\n\nThis link is valid for 48 hours.')),
  }),
  def({
    key: 'accountCreated', category: 'account', audience: 'any', variables: ['firstName', 'link'],
    description: L('Bienvenue après la confirmation du compte', 'Welcome once the account is confirmed'),
    subject: L('Bienvenue sur Paradis Direct', 'Welcome to Paradis Direct'),
    body: mail(L('Votre compte est actif. Retrouvez vos réservations, billets et locations à tout moment :\n{{link}}', 'Your account is active. Find your bookings, tickets and rentals any time:\n{{link}}')),
    notifTitle: L('Bienvenue sur Paradis Direct', 'Welcome to Paradis Direct'),
    notifBody: L('Votre compte est actif.', 'Your account is active.'),
  }),
  def({
    key: 'staffInvitation', category: 'account', audience: 'staff', variables: ['firstName', 'inviter', 'link'],
    description: L('Invitation d’un membre de l’équipe au back-office', 'Back-office invitation for a staff member'),
    subject: L('Invitation au back-office Paradis Direct', 'Invitation to the Paradis Direct back-office'),
    body: mail(L('{{inviter}} vous invite à rejoindre le back-office Paradis Direct. Choisissez votre mot de passe ici :\n{{link}}', '{{inviter}} invited you to the Paradis Direct back-office. Choose your password here:\n{{link}}')),
  }),
  def({
    key: 'partnerApproved', category: 'partner', audience: 'partner', variables: ['firstName', 'company', 'link'],
    description: L('Compte partenaire validé', 'Partner account approved'),
    subject: L('Votre compte partenaire est validé', 'Your partner account is approved'),
    body: mail(L('Le compte de {{company}} est validé : vous pouvez publier vos offres.\n{{link}}', 'The {{company}} account is approved: you can now publish your offers.\n{{link}}')),
    notifTitle: L('Compte partenaire validé', 'Partner account approved'),
    notifBody: L('{{company}} peut désormais publier ses offres.', '{{company}} can now publish its offers.'),
  }),
  def({
    key: 'partnerCancellationWarning', category: 'partner', audience: 'partner', variables: ['firstName', 'count', 'tolerance', 'months'],
    description: L('Avertissement après une annulation partenaire (compteur)', 'Warning after a partner cancellation (counter)'),
    subject: L('Annulation comptabilisée ({{count}}/{{tolerance}})', 'Cancellation counted ({{count}}/{{tolerance}})'),
    body: mail(L('Une annulation vient d’être comptabilisée : {{count}} sur {{tolerance}} tolérées sur {{months}} mois.', 'A cancellation has just been counted: {{count}} out of {{tolerance}} tolerated over {{months}} months.')),
    notifTitle: L('Annulation comptabilisée', 'Cancellation counted'),
    notifBody: L('{{count}} annulation(s) sur {{tolerance}} tolérées.', '{{count}} cancellation(s) out of {{tolerance}} tolerated.'),
  }),
  def({
    key: 'establishmentApproved', category: 'catalog', audience: 'partner', variables: ['firstName', 'name'],
    description: L('Établissement publié', 'Establishment published'),
    subject: L('{{name}} est en ligne', '{{name}} is live'),
    body: mail(L('Votre établissement {{name}} est publié sur Paradis Direct.', 'Your establishment {{name}} is published on Paradis Direct.')),
    notifTitle: L('Établissement publié', 'Establishment published'),
    notifBody: L('{{name}} est visible des voyageurs.', '{{name}} is visible to travellers.'),
  }),
  def({
    key: 'bookingConfirmed', category: 'booking', audience: 'client', variables: ['firstName', 'reference', 'establishment', 'checkIn', 'checkOut', 'guests', 'total', 'link'],
    description: L('Réservation confirmée après paiement (confirmation de séjour)', 'Booking confirmed after payment (stay confirmation)'),
    subject: L('Réservation {{reference}} confirmée', 'Booking {{reference}} confirmed'),
    body: mail(L('Votre séjour à {{establishment}} est confirmé.\nArrivée : {{checkIn}} · Départ : {{checkOut}} · {{guests}} personne(s)\nMontant payé : {{total}}\n\n{{link}}', 'Your stay at {{establishment}} is confirmed.\nCheck-in: {{checkIn}} · Check-out: {{checkOut}} · {{guests}} guest(s)\nAmount paid: {{total}}\n\n{{link}}')),
    notifTitle: L('Réservation confirmée', 'Booking confirmed'),
    notifBody: L('{{reference}} — {{establishment}}, du {{checkIn}} au {{checkOut}}.', '{{reference}} — {{establishment}}, {{checkIn}} to {{checkOut}}.'),
  }),
  def({
    key: 'bookingReceived', category: 'booking', audience: 'partner', variables: ['firstName', 'reference', 'establishment', 'checkIn', 'checkOut', 'guests', 'client', 'link'],
    description: L('Nouvelle réservation payée (partenaire)', 'New paid booking (partner)'),
    subject: L('Nouvelle réservation {{reference}}', 'New booking {{reference}}'),
    body: mail(L('{{client}} a réservé à {{establishment}} du {{checkIn}} au {{checkOut}} ({{guests}} personne(s)).\n{{link}}', '{{client}} booked {{establishment}} from {{checkIn}} to {{checkOut}} ({{guests}} guest(s)).\n{{link}}')),
    notifTitle: L('Nouvelle réservation', 'New booking'),
    notifBody: L('{{reference}} — {{establishment}}.', '{{reference}} — {{establishment}}.'),
    userCanDisable: true,
  }),
  def({
    key: 'refundCompleted', category: 'payment', audience: 'client', variables: ['firstName', 'reference', 'refund'],
    description: L('Remboursement exécuté', 'Refund executed'),
    subject: L('Remboursement de {{refund}} effectué', 'Refund of {{refund}} completed'),
    body: mail(L('Le remboursement de {{refund}} lié à {{reference}} a été exécuté.', 'The refund of {{refund}} for {{reference}} has been executed.')),
    notifTitle: L('Remboursement effectué', 'Refund completed'),
    notifBody: L('{{refund}} — {{reference}}.', '{{refund}} — {{reference}}.'),
  }),
  def({
    key: 'ticketsReady', category: 'event', audience: 'client', variables: ['firstName', 'title', 'date', 'venue', 'quantity', 'link'],
    description: L('E-billets disponibles après paiement', 'E-tickets available after payment'),
    subject: L('Vos billets pour {{title}}', 'Your tickets for {{title}}'),
    body: mail(L('{{quantity}} billet(s) pour {{title}} — {{date}}, {{venue}}.\n{{link}}', '{{quantity}} ticket(s) for {{title}} — {{date}}, {{venue}}.\n{{link}}')),
    notifTitle: L('Billets disponibles', 'Tickets ready'),
    notifBody: L('{{title}} — {{date}}.', '{{title}} — {{date}}.'),
  }),
  def({
    key: 'rentReminder', category: 'rental', audience: 'client', variables: ['firstName', 'number', 'period', 'amount', 'dueDate'],
    description: L('Rappel de loyer (J-5, J0, J+3)', 'Rent reminder (D-5, D0, D+3)'),
    subject: L('Loyer {{period}} — échéance le {{dueDate}}', 'Rent {{period}} — due on {{dueDate}}'),
    body: mail(L('Le loyer de {{amount}} du bail {{number}} ({{period}}) est à régler avant le {{dueDate}}.', 'The rent of {{amount}} for lease {{number}} ({{period}}) is due by {{dueDate}}.')),
    notifTitle: L('Loyer à régler', 'Rent due'),
    notifBody: L('{{amount}} avant le {{dueDate}}.', '{{amount}} by {{dueDate}}.'),
    userCanDisable: true,
  }),
  def({
    key: 'claimReply', category: 'claim', audience: 'any', variables: ['firstName', 'number', 'subject', 'author'],
    description: L('Réponse du support à une réclamation', 'Support reply to a claim'),
    subject: L('Réclamation {{number}} : nouvelle réponse', 'Claim {{number}}: new reply'),
    body: mail(L('{{author}} a répondu à votre réclamation « {{subject}} ».', '{{author}} replied to your claim “{{subject}}”.')),
    notifTitle: L('Nouvelle réponse', 'New reply'),
    notifBody: L('Réclamation {{number}} — {{subject}}.', 'Claim {{number}} — {{subject}}.'),
  }),
  def({
    key: 'agentRequested', category: 'messaging', audience: 'staff', variables: ['client'],
    description: L('Un visiteur demande un agent dans la messagerie', 'A visitor asks for an agent in the chat'),
    notifTitle: L('Agent demandé', 'Agent requested'),
    notifBody: L('{{client}} attend une réponse d’un agent.', '{{client}} is waiting for an agent.'),
  }),
]

/** État courant (modifiable par l'écran) */
export const notificationTemplates: NotificationTemplate[] = structuredClone(notificationDefaults)

/* ---------- Rôles du back-office ---------- */

const systemRoles: Record<string, { name: LocalizedText; description: LocalizedText }> = {
  superAdmin: { name: L('Super administrateur', 'Super administrator'), description: L('Accès complet, règles financières et rôles.', 'Full access, money rules and roles.') },
  admin: { name: L('Administrateur', 'Administrator'), description: L('Gestion quotidienne de la plateforme.', 'Day-to-day platform management.') },
  manager: { name: L('Gestionnaire', 'Manager'), description: L('Validation des partenaires et du catalogue.', 'Partner and catalogue validation.') },
  support: { name: L('Support', 'Support'), description: L('Réclamations et assistance.', 'Claims and assistance.') },
  realEstate: { name: L('Gestionnaire immobilier', 'Real-estate manager'), description: L('Locations, contrats et réclamations location.', 'Rentals, leases and rental claims.') },
  finance: { name: L('Finance', 'Finance'), description: L('Paiements, remboursements et reversements.', 'Payments, refunds and payouts.') },
}

export const adminRoles: AdminRoleRecord[] = Object.entries(systemRoles).map(([key, r]) => ({
  key,
  name: r.name,
  description: r.description,
  system: true,
  usersCount: 0,
  permissions: structuredClone(ADMIN_PERMISSIONS[key as keyof typeof ADMIN_PERMISSIONS]),
}))

/* ---------- Mises en avant de la page d'accueil ---------- */

export const highlights: Highlight[] = [
  {
    id: 'hl-1', position: 0, published: true, updatedAt: daysFromNow(-4),
    title: L('Bénin Jazz Festival', 'Bénin Jazz Festival'), subtitle: L('Trois soirs de jazz à Cotonou', 'Three jazz nights in Cotonou'),
    imageUrl: '/demo/benin-jazz-festival.webp', linkType: 'event', linkId: 'ev-1',
    link: { type: 'event', id: 'ev-1', slug: 'benin-jazz-festival', label: 'Bénin Jazz Festival' },
    startsAt: daysFromNow(-10), endsAt: daysFromNow(20),
  },
  {
    id: 'hl-2', position: 1, published: true, updatedAt: daysFromNow(-12),
    title: L('Villa du Littoral', 'Villa du Littoral'), subtitle: L('Séjour les pieds dans l’eau', 'A stay by the water'),
    imageUrl: '/demo/villa-du-littoral.webp', linkType: 'establishment', linkId: 'est-1',
    link: { type: 'establishment', id: 'est-1', slug: 'villa-du-littoral', label: 'Villa du Littoral' },
  },
  {
    id: 'hl-3', position: 2, published: false, updatedAt: daysFromNow(-1),
    title: L('Guide du voyageur', 'Traveller’s guide'), subtitle: L('Nos conseils pour découvrir le Bénin', 'Our tips to discover Benin'),
    linkType: 'url', url: 'https://paradis-direct.com/guide',
    link: { type: 'url', url: 'https://paradis-direct.com/guide' },
  },
]

/* ---------- Modèles de contrats de location ---------- */

export const LEASE_TEMPLATE_VARIABLES: LeaseTemplateVariable[] = [
  { name: 'number', description: L('Numéro du bail', 'Lease number') },
  { name: 'tenantName', description: L('Nom du locataire', 'Tenant name') },
  { name: 'tenantEmail', description: L('E-mail du locataire', 'Tenant e-mail') },
  { name: 'tenantPhone', description: L('Téléphone du locataire', 'Tenant phone') },
  { name: 'landlordName', description: L('Nom du bailleur (ou agence Paradis Direct)', 'Landlord name (or Paradis Direct agency)') },
  { name: 'landlordEmail', description: L('E-mail du bailleur', 'Landlord e-mail') },
  { name: 'listingTitle', description: L('Titre de l’annonce', 'Listing title') },
  { name: 'listingAddress', description: L('Adresse (quartier, ville)', 'Address (district, city)') },
  { name: 'listingType', description: L('Type de logement', 'Property type') },
  { name: 'surface', description: L('Surface (m²)', 'Surface (sqm)') },
  { name: 'rooms', description: L('Nombre de pièces', 'Rooms') },
  { name: 'furnished', description: L('« meublé » / « non meublé »', '“furnished” / “unfurnished”') },
  { name: 'startDate', description: L('Date de début', 'Start date') },
  { name: 'endDate', description: L('Date de fin', 'End date') },
  { name: 'months', description: L('Durée en mois', 'Duration in months') },
  { name: 'rent', description: L('Loyer mensuel (FCFA)', 'Monthly rent (FCFA)') },
  { name: 'charges', description: L('Charges mensuelles (FCFA)', 'Monthly charges (FCFA)') },
  { name: 'total', description: L('Loyer + charges (FCFA)', 'Rent + charges (FCFA)') },
  { name: 'deposit', description: L('Dépôt de garantie (FCFA)', 'Security deposit (FCFA)') },
  { name: 'today', description: L('Date du jour', 'Today’s date') },
  { name: 'signedAt', description: L('Date de signature complète', 'Full signature date') },
]

export const leaseTemplates: LeaseTemplate[] = [
  {
    id: 'lt-1', name: 'Bail d’habitation standard', description: 'Contrat type pour un logement meublé ou non meublé, durée déterminée.',
    isDefault: true, active: true, usedBy: 3, updatedAt: daysFromNow(-30),
    body: L(
      'CONTRAT DE BAIL N° {{number}}\n\nEntre {{landlordName}} (le bailleur) et {{tenantName}} (le locataire), il est convenu la location du bien « {{listingTitle}} », {{listingType}} {{furnished}} de {{surface}} m² situé {{listingAddress}}.\n\nDurée : du {{startDate}} au {{endDate}} ({{months}} mois).\nLoyer mensuel : {{rent}} FCFA, charges : {{charges}} FCFA, soit {{total}} FCFA.\nDépôt de garantie : {{deposit}} FCFA.\n\nFait à Cotonou le {{today}}.',
      'LEASE AGREEMENT No. {{number}}\n\nBetween {{landlordName}} (the landlord) and {{tenantName}} (the tenant), for the rental of “{{listingTitle}}”, a {{furnished}} {{listingType}} of {{surface}} sqm located at {{listingAddress}}.\n\nTerm: from {{startDate}} to {{endDate}} ({{months}} months).\nMonthly rent: {{rent}} FCFA, charges: {{charges}} FCFA, total {{total}} FCFA.\nSecurity deposit: {{deposit}} FCFA.\n\nSigned in Cotonou on {{today}}.',
    ),
  },
  {
    id: 'lt-2', name: 'Bail de bureau', description: 'Locaux professionnels gérés par l’agence.',
    isDefault: false, active: true, usedBy: 0, updatedAt: daysFromNow(-8),
    body: L(
      'BAIL PROFESSIONNEL N° {{number}}\n\n{{landlordName}} loue à {{tenantName}} les locaux « {{listingTitle}} » ({{surface}} m², {{listingAddress}}) du {{startDate}} au {{endDate}}.\nLoyer : {{total}} FCFA par mois. Dépôt : {{deposit}} FCFA.',
      'COMMERCIAL LEASE No. {{number}}\n\n{{landlordName}} lets to {{tenantName}} the premises “{{listingTitle}}” ({{surface}} sqm, {{listingAddress}}) from {{startDate}} to {{endDate}}.\nRent: {{total}} FCFA per month. Deposit: {{deposit}} FCFA.',
    ),
  },
]
