import { RULES } from '@/domain/rules'
import type { ISODate } from '@/domain/types'
import { daysFromNow } from '@/mocks/mock'
import type { Localized } from '../types'

// Référentiels de la plateforme : catégories, lieux, contenus, modèles d'emails — données de démo

/* ---------- Catégories ---------- */

export const CATEGORY_TYPES = ['establishment', 'event', 'property'] as const
export type CategoryType = (typeof CATEGORY_TYPES)[number]

export type Category = {
  id: string
  type: CategoryType
  /** Clé technique (alignée sur le modèle : hotel, festival, studio…) */
  key: string
  label: Localized
  /** Nom d'icône Font Awesome (facultatif) */
  icon?: string
  active: boolean
}

const cat = (type: CategoryType, key: string, fr: string, en: string, icon?: string): Category => ({
  id: `cat-${type}-${key}`, type, key, label: { fr, en }, icon, active: true,
})

export const categories: Category[] = [
  cat('establishment', 'hotel', 'Hôtel', 'Hotel', 'hotel'),
  cat('establishment', 'residence', 'Résidence', 'Residence', 'building'),
  cat('establishment', 'guesthouse', 'Maison d’hôtes', 'Guesthouse', 'house'),
  cat('establishment', 'apartment', 'Appartement', 'Apartment', 'building-user'),
  cat('establishment', 'villa', 'Villa', 'Villa', 'house-chimney'),
  cat('establishment', 'ecolodge', 'Écolodge', 'Eco-lodge', 'leaf'),
  cat('event', 'festival', 'Festival', 'Festival', 'masks-theater'),
  cat('event', 'concert', 'Concert', 'Concert', 'music'),
  cat('event', 'culture', 'Culture', 'Culture', 'landmark'),
  cat('event', 'sport', 'Sport', 'Sport', 'person-running'),
  cat('event', 'conference', 'Conférence', 'Conference', 'microphone'),
  cat('event', 'excursion', 'Excursion', 'Excursion', 'route'),
  cat('property', 'studio', 'Studio', 'Studio'),
  cat('property', 'apartment', 'Appartement', 'Apartment'),
  cat('property', 'house', 'Maison', 'House'),
  cat('property', 'villa', 'Villa', 'Villa'),
  cat('property', 'office', 'Bureau', 'Office'),
]

/* ---------- Lieux / destinations ---------- */

export const DEPARTMENTS = ['Alibori', 'Atacora', 'Atlantique', 'Borgou', 'Collines', 'Couffo', 'Donga', 'Littoral', 'Mono', 'Ouémé', 'Plateau', 'Zou'] as const

export type Place = {
  id: string
  name: string
  department: string
  kind: 'city' | 'site'
  featured: boolean
  description: Localized
}

export const places: Place[] = [
  { id: 'pl-1', name: 'Cotonou', department: 'Littoral', kind: 'city', featured: true, description: { fr: 'Capitale économique, plages et vie nocturne.', en: 'Economic capital, beaches and nightlife.' } },
  { id: 'pl-2', name: 'Ouidah', department: 'Atlantique', kind: 'city', featured: true, description: { fr: 'Route des Esclaves, Porte du Non-Retour et fête du Vodoun.', en: 'Slave Route, Door of No Return and Vodun festival.' } },
  { id: 'pl-3', name: 'Porto-Novo', department: 'Ouémé', kind: 'city', featured: true, description: { fr: 'Capitale administrative, musées et architecture afro-brésilienne.', en: 'Administrative capital, museums and Afro-Brazilian architecture.' } },
  { id: 'pl-4', name: 'Grand-Popo', department: 'Mono', kind: 'city', featured: false, description: { fr: 'Plages sauvages et embouchure du Mono.', en: 'Wild beaches and the Mono river mouth.' } },
  { id: 'pl-5', name: 'Abomey-Calavi', department: 'Atlantique', kind: 'city', featured: false, description: { fr: 'Ville universitaire aux portes de Cotonou.', en: 'University town next to Cotonou.' } },
  { id: 'pl-6', name: 'Ganvié', department: 'Atlantique', kind: 'site', featured: true, description: { fr: 'Cité lacustre sur pilotis du lac Nokoué.', en: 'Stilt village on Lake Nokoué.' } },
  { id: 'pl-7', name: 'Abomey', department: 'Zou', kind: 'city', featured: false, description: { fr: 'Palais royaux classés au patrimoine mondial de l’UNESCO.', en: 'Royal palaces listed as UNESCO World Heritage.' } },
  { id: 'pl-8', name: 'Natitingou', department: 'Atacora', kind: 'city', featured: false, description: { fr: 'Porte du pays Somba et des tata.', en: 'Gateway to the Somba country and tata houses.' } },
  { id: 'pl-9', name: 'Parc de la Pendjari', department: 'Atacora', kind: 'site', featured: true, description: { fr: 'Safari : lions, éléphants et hippopotames.', en: 'Safari: lions, elephants and hippos.' } },
]

/* ---------- Contenus : pages informatives et conditions ---------- */

export type ContentPage = {
  id: string
  slug: string
  title: Localized
  body: Localized
  published: boolean
  updatedAt: ISODate
}

const penalty = Math.round(RULES.clientLatePenaltyRate * 100)

export const contents: ContentPage[] = [
  {
    id: 'ct-1', slug: 'conditions-generales', published: true, updatedAt: daysFromNow(-60),
    title: { fr: 'Conditions générales d’utilisation', en: 'Terms of use' },
    body: {
      fr: 'Paradis Direct est une plateforme de réservation d’hébergements, de billets d’événements et de locations longue durée au Bénin.\n\nEn créant un compte, vous acceptez les présentes conditions. Vous êtes responsable de l’exactitude des informations fournies et de la confidentialité de votre mot de passe.\n\nLes paiements sont traités par notre partenaire FlexPay. Les frais de service sont à la charge du client et ne sont pas remboursables.',
      en: 'Paradis Direct is a booking platform for accommodation, event tickets and long-term rentals in Benin.\n\nBy creating an account, you accept these terms. You are responsible for the accuracy of the information you provide and for keeping your password confidential.\n\nPayments are processed by our partner FlexPay. Service fees are paid by the client and are non-refundable.',
    },
  },
  {
    id: 'ct-2', slug: 'conditions-annulation', published: true, updatedAt: daysFromNow(-15),
    title: { fr: 'Conditions d’annulation', en: 'Cancellation policy' },
    body: {
      fr: `Jusqu’à ${RULES.clientFreeChangeHours} h avant l’arrivée : modification et annulation gratuites, le prix du séjour est remboursé intégralement.\n\nEntre ${RULES.clientFreeChangeHours} h et ${RULES.cancellationLimitHours} h avant l’arrivée : annulation possible avec une pénalité de ${penalty} % du prix du séjour.\n\nMoins de ${RULES.cancellationLimitHours} h avant l’arrivée : la réservation ne peut plus être annulée ni modifiée.\n\nLes frais de service ne sont jamais remboursés. Si le partenaire annule, le client est remboursé intégralement, frais de service compris.`,
      en: `Up to ${RULES.clientFreeChangeHours} hours before check-in: free changes and cancellation, the stay price is fully refunded.\n\nBetween ${RULES.clientFreeChangeHours} and ${RULES.cancellationLimitHours} hours before check-in: cancellation possible with a ${penalty}% penalty on the stay price.\n\nLess than ${RULES.cancellationLimitHours} hours before check-in: the booking can no longer be cancelled or changed.\n\nService fees are never refunded. If the partner cancels, the client is fully refunded, service fees included.`,
    },
  },
  {
    id: 'ct-3', slug: 'conditions-partenaires', published: true, updatedAt: daysFromNow(-40),
    title: { fr: 'Conditions partenaires', en: 'Partner terms' },
    body: {
      fr: `Le partenaire s’engage à honorer les réservations confirmées. Une annulation par le partenaire n’est possible que jusqu’à ${RULES.cancellationLimitHours} h avant l’arrivée et entraîne une pénalité.\n\nAu-delà de ${RULES.partnerCancellationTolerance} annulations sur ${RULES.partnerCancellationWindowMonths} mois glissants, le compte est bloqué et ses offres retirées de la recherche.\n\nLes reversements sont effectués après l’arrivée du client, déduction faite des pénalités.`,
      en: `The partner undertakes to honour confirmed bookings. A partner cancellation is only possible up to ${RULES.cancellationLimitHours} hours before check-in and incurs a penalty.\n\nBeyond ${RULES.partnerCancellationTolerance} cancellations over a rolling ${RULES.partnerCancellationWindowMonths} months, the account is blocked and its offers removed from search.\n\nPayouts are made after the guest’s arrival, minus penalties.`,
    },
  },
  {
    id: 'ct-4', slug: 'confidentialite', published: true, updatedAt: daysFromNow(-90),
    title: { fr: 'Politique de confidentialité', en: 'Privacy policy' },
    body: {
      fr: 'Nous collectons les données nécessaires à vos réservations (identité, coordonnées, historique). Elles ne sont partagées qu’avec le partenaire concerné et notre prestataire de paiement.\n\nVous pouvez demander l’accès, la rectification ou la suppression de vos données en écrivant au support.',
      en: 'We collect the data required for your bookings (identity, contact details, history). It is only shared with the relevant partner and our payment provider.\n\nYou can request access to, correction or deletion of your data by writing to support.',
    },
  },
  {
    id: 'ct-5', slug: 'mentions-legales', published: true, updatedAt: daysFromNow(-120),
    title: { fr: 'Mentions légales', en: 'Legal notice' },
    body: {
      fr: 'Paradis Direct — société de droit béninois, siège social à Cotonou.\n\nHébergement du site : prestataire cloud situé dans l’Union européenne.',
      en: 'Paradis Direct — company incorporated in Benin, registered office in Cotonou.\n\nWebsite hosting: cloud provider located in the European Union.',
    },
  },
  {
    id: 'ct-6', slug: 'a-propos', published: false, updatedAt: daysFromNow(-3),
    title: { fr: 'À propos de Paradis Direct', en: 'About Paradis Direct' },
    body: {
      fr: 'Paradis Direct fait découvrir le Bénin autrement : séjours authentiques, événements culturels et locations gérées par notre agence immobilière.',
      en: 'Paradis Direct offers a different way to discover Benin: authentic stays, cultural events and rentals managed by our real-estate agency.',
    },
  },
]

/* ---------- Modèles d'emails système (CDC §18) ---------- */

export type EmailTemplate = {
  id: string
  /** Clé du modèle : libellés `admin:emails.templates.<key>` et `admin:emails.triggers.<key>` */
  key: string
  recipient: 'client' | 'partner'
  subject: Localized
  body: Localized
  /** Variables disponibles, sans accolades */
  variables: string[]
  active: boolean
  updatedAt: ISODate
}

/** Valeurs d'exemple pour l'aperçu */
export const SAMPLE_VALUES: Record<string, string> = {
  prenom: 'Aïcha',
  nom: 'Dossou',
  reference: 'PD-24811',
  etablissement: 'Villa du Littoral',
  dateArrivee: '19 déc. 2026',
  dateDepart: '23 déc. 2026',
  montant: '357 000 FCFA',
  penalite: '6 500 FCFA',
  evenement: 'Bénin Jazz Festival',
  nbAnnulations: '2',
  tolerance: String(RULES.partnerCancellationTolerance),
  bien: 'Maison avec jardin à Calavi',
  candidat: 'Fatou Sow',
  contrat: 'BAIL-2026-0012',
  periode: 'décembre 2026',
  echeance: '5 déc. 2026',
  reclamation: 'REC-1042',
  lien: 'https://paradis-direct.bj/espace-client',
  motif: 'Annulations répétées',
}

const tpl = (key: string, recipient: EmailTemplate['recipient'], variables: string[], subject: Localized, body: Localized, days = -30): EmailTemplate => ({
  id: `em-${key}`, key, recipient, variables, subject, body, active: true, updatedAt: daysFromNow(days),
})

export const emailTemplates: EmailTemplate[] = [
  tpl('accountCreated', 'client', ['prenom', 'lien'],
    { fr: 'Bienvenue sur Paradis Direct, {{prenom}} !', en: 'Welcome to Paradis Direct, {{prenom}}!' },
    { fr: 'Bonjour {{prenom}},\n\nVotre compte est créé. Retrouvez vos réservations, billets et locations dans votre espace : {{lien}}\n\nÀ bientôt au Bénin,\nL’équipe Paradis Direct', en: 'Hello {{prenom}},\n\nYour account has been created. Find your bookings, tickets and rentals in your space: {{lien}}\n\nSee you soon in Benin,\nThe Paradis Direct team' }),
  tpl('partnerValidated', 'partner', ['prenom', 'lien'],
    { fr: 'Votre compte partenaire est validé', en: 'Your partner account is approved' },
    { fr: 'Bonjour {{prenom}},\n\nBonne nouvelle : votre compte partenaire est validé. Vos fiches peuvent désormais être publiées.\n\nAccédez à votre espace : {{lien}}', en: 'Hello {{prenom}},\n\nGood news: your partner account is approved. Your listings can now be published.\n\nGo to your space: {{lien}}' }, -45),
  tpl('bookingConfirmed', 'client', ['prenom', 'reference', 'etablissement', 'dateArrivee', 'dateDepart', 'montant', 'lien'],
    { fr: 'Réservation {{reference}} confirmée', en: 'Booking {{reference}} confirmed' },
    { fr: 'Bonjour {{prenom}},\n\nVotre séjour à {{etablissement}} du {{dateArrivee}} au {{dateDepart}} est confirmé.\nMontant payé : {{montant}}.\n\nModification et annulation gratuites jusqu’à 72 h avant l’arrivée : {{lien}}', en: 'Hello {{prenom}},\n\nYour stay at {{etablissement}} from {{dateArrivee}} to {{dateDepart}} is confirmed.\nAmount paid: {{montant}}.\n\nFree changes and cancellation up to 72 hours before check-in: {{lien}}' }, -20),
  tpl('bookingModified', 'client', ['prenom', 'reference', 'etablissement', 'dateArrivee', 'dateDepart', 'montant'],
    { fr: 'Votre réservation {{reference}} a été modifiée', en: 'Your booking {{reference}} has been changed' },
    { fr: 'Bonjour {{prenom}},\n\nVos nouvelles dates à {{etablissement}} : du {{dateArrivee}} au {{dateDepart}}.\nNouveau total : {{montant}}.', en: 'Hello {{prenom}},\n\nYour new dates at {{etablissement}}: from {{dateArrivee}} to {{dateDepart}}.\nNew total: {{montant}}.' }),
  tpl('bookingCancelled', 'client', ['prenom', 'reference', 'etablissement', 'montant'],
    { fr: 'Annulation de la réservation {{reference}}', en: 'Booking {{reference}} cancelled' },
    { fr: 'Bonjour {{prenom}},\n\nVotre réservation à {{etablissement}} est annulée. Montant remboursé : {{montant}}.\nLe remboursement apparaîtra sous quelques jours sur votre moyen de paiement.', en: 'Hello {{prenom}},\n\nYour booking at {{etablissement}} has been cancelled. Refunded amount: {{montant}}.\nThe refund will appear on your payment method within a few days.' }),
  tpl('refundDone', 'client', ['prenom', 'reference', 'montant'],
    { fr: 'Remboursement effectué — {{reference}}', en: 'Refund completed — {{reference}}' },
    { fr: 'Bonjour {{prenom}},\n\nLe remboursement de {{montant}} pour {{reference}} a été effectué.', en: 'Hello {{prenom}},\n\nThe refund of {{montant}} for {{reference}} has been completed.' }),
  tpl('cancellationWarning', 'partner', ['prenom', 'reference', 'nbAnnulations', 'tolerance', 'penalite'],
    { fr: 'Avertissement : annulation {{nbAnnulations}}/{{tolerance}}', en: 'Warning: cancellation {{nbAnnulations}}/{{tolerance}}' },
    { fr: 'Bonjour {{prenom}},\n\nVotre annulation de la réservation {{reference}} est comptabilisée ({{nbAnnulations}} sur {{tolerance}} tolérées en 12 mois). Pénalité retenue : {{penalite}}.\n\nAu-delà, votre compte sera bloqué.', en: 'Hello {{prenom}},\n\nYour cancellation of booking {{reference}} has been counted ({{nbAnnulations}} of {{tolerance}} allowed over 12 months). Penalty withheld: {{penalite}}.\n\nBeyond that, your account will be blocked.' }),
  tpl('accountBlocked', 'partner', ['prenom', 'motif'],
    { fr: 'Votre compte partenaire est bloqué', en: 'Your partner account is blocked' },
    { fr: 'Bonjour {{prenom}},\n\nVotre compte est bloqué. Motif : {{motif}}.\nVos offres sont retirées de la recherche. Contactez le support pour régulariser votre situation.', en: 'Hello {{prenom}},\n\nYour account has been blocked. Reason: {{motif}}.\nYour offers are removed from search. Please contact support to resolve the situation.' }, -11),
  tpl('eTicket', 'client', ['prenom', 'evenement', 'reference', 'lien'],
    { fr: 'Votre e-billet pour {{evenement}}', en: 'Your e-ticket for {{evenement}}' },
    { fr: 'Bonjour {{prenom}},\n\nVoici votre billet {{reference}} pour {{evenement}}. Présentez le QR code à l’entrée.\n\nVos billets : {{lien}}', en: 'Hello {{prenom}},\n\nHere is your ticket {{reference}} for {{evenement}}. Show the QR code at the entrance.\n\nYour tickets: {{lien}}' }),
  tpl('applicationReceived', 'partner', ['prenom', 'bien', 'candidat', 'lien'],
    { fr: 'Nouvelle candidature pour {{bien}}', en: 'New application for {{bien}}' },
    { fr: 'Bonjour {{prenom}},\n\n{{candidat}} a déposé un dossier pour {{bien}}. Consultez-le : {{lien}}', en: 'Hello {{prenom}},\n\n{{candidat}} has submitted an application for {{bien}}. Review it: {{lien}}' }),
  tpl('leaseToSign', 'client', ['prenom', 'contrat', 'bien', 'lien'],
    { fr: 'Contrat {{contrat}} à signer', en: 'Lease {{contrat}} to sign' },
    { fr: 'Bonjour {{prenom}},\n\nVotre contrat de location pour {{bien}} est prêt. Signez-le en ligne : {{lien}}', en: 'Hello {{prenom}},\n\nYour lease for {{bien}} is ready. Sign it online: {{lien}}' }),
  tpl('rentDue', 'client', ['prenom', 'periode', 'montant', 'echeance', 'lien'],
    { fr: 'Loyer de {{periode}} à payer', en: 'Rent for {{periode}} due' },
    { fr: 'Bonjour {{prenom}},\n\nVotre loyer de {{periode}} ({{montant}}) est dû le {{echeance}}. Payez en ligne : {{lien}}', en: 'Hello {{prenom}},\n\nYour rent for {{periode}} ({{montant}}) is due on {{echeance}}. Pay online: {{lien}}' }),
  tpl('rentReceipt', 'client', ['prenom', 'periode', 'montant', 'contrat'],
    { fr: 'Quittance de loyer — {{periode}}', en: 'Rent receipt — {{periode}}' },
    { fr: 'Bonjour {{prenom}},\n\nNous confirmons le paiement de {{montant}} pour {{periode}} (contrat {{contrat}}). Votre quittance est jointe.', en: 'Hello {{prenom}},\n\nWe confirm the payment of {{montant}} for {{periode}} (lease {{contrat}}). Your receipt is attached.' }),
  tpl('claimReceived', 'client', ['prenom', 'reclamation'],
    { fr: 'Réclamation {{reclamation}} bien reçue', en: 'Claim {{reclamation}} received' },
    { fr: 'Bonjour {{prenom}},\n\nNous avons bien reçu votre réclamation {{reclamation}}. Un agent vous répond sous 48 h ouvrées.', en: 'Hello {{prenom}},\n\nWe have received your claim {{reclamation}}. An agent will reply within 48 business hours.' }),
  tpl('claimReply', 'client', ['prenom', 'reclamation', 'lien'],
    { fr: 'Réponse à votre réclamation {{reclamation}}', en: 'Reply to your claim {{reclamation}}' },
    { fr: 'Bonjour {{prenom}},\n\nUn agent a répondu à votre réclamation {{reclamation}}. Consultez la réponse : {{lien}}', en: 'Hello {{prenom}},\n\nAn agent has replied to your claim {{reclamation}}. Read the reply: {{lien}}' }),
  tpl('passwordReset', 'client', ['prenom', 'lien'],
    { fr: 'Réinitialisation de votre mot de passe', en: 'Reset your password' },
    { fr: 'Bonjour {{prenom}},\n\nCliquez sur ce lien pour choisir un nouveau mot de passe (valable 30 minutes) : {{lien}}\n\nSi vous n’êtes pas à l’origine de cette demande, ignorez cet email.', en: 'Hello {{prenom}},\n\nClick this link to choose a new password (valid for 30 minutes): {{lien}}\n\nIf you did not request this, please ignore this email.' }),
  tpl('payoutDone', 'partner', ['prenom', 'reference', 'montant'],
    { fr: 'Reversement {{reference}} effectué', en: 'Payout {{reference}} completed' },
    { fr: 'Bonjour {{prenom}},\n\nLe reversement {{reference}} de {{montant}} a été envoyé sur votre compte.', en: 'Hello {{prenom}},\n\nPayout {{reference}} of {{montant}} has been sent to your account.' }),
]
