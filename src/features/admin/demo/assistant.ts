import type { ISODate, Language } from '@/domain/types'
import { daysFromNow } from '@/mocks/mock'
import type { Localized } from '../types'

// Assistant IA et messagerie (CDC §14) — données de démo

/** Pages du site / des espaces où l'assistant peut être activé */
export const ASSISTANT_PAGES = ['home', 'stays', 'events', 'rentals', 'clientSpace', 'partnerSpace'] as const
export type AssistantPageKey = (typeof ASSISTANT_PAGES)[number]

/** aiResolved : traitée sans agent · waitingAgent : transférée, en attente · agentHandling : reprise par un agent · closed : clôturée par l'agent */
export type ConversationStatus = 'aiResolved' | 'waitingAgent' | 'agentHandling' | 'closed'
export const CONVERSATION_STATUSES: ConversationStatus[] = ['aiResolved', 'waitingAgent', 'agentHandling', 'closed']

export type AssistantMessage = { id: string; from: 'visitor' | 'ai' | 'agent'; authorName?: string; body: string; at: ISODate }

export type Conversation = {
  id: string
  visitorName: string
  /** Client connecté ou simple visiteur du site */
  visitorKind: 'client' | 'visitor'
  clientId?: string
  language: Language
  page: AssistantPageKey
  startedAt: ISODate
  updatedAt: ISODate
  status: ConversationStatus
  /** Transférée à un agent humain */
  transferred: boolean
  agentName?: string
  /** Note de 1 à 5 laissée en fin de conversation */
  satisfaction?: number
  messages: AssistantMessage[]
}

export type UnansweredQuestion = { id: string; question: string; language: Language; occurrences: number; lastAskedAt: ISODate; page: AssistantPageKey }

export const KNOWLEDGE_CATEGORIES = ['booking', 'payment', 'cancellation', 'events', 'rentals', 'account', 'partners'] as const
export type KnowledgeCategory = (typeof KNOWLEDGE_CATEGORIES)[number]

export type KnowledgeArticle = {
  id: string
  category: KnowledgeCategory
  question: Localized
  answer: Localized
  published: boolean
  updatedAt: ISODate
}

export type AssistantSettings = {
  welcome: Localized
  supportHours: Localized
  /** Transfert proposé vers un agent quand l'IA ne sait pas répondre */
  transferEnabled: boolean
  pages: Record<AssistantPageKey, boolean>
}

const msg = (id: string, from: AssistantMessage['from'], body: string, at: ISODate, authorName?: string): AssistantMessage => ({ id, from, body, at, authorName })

export const conversations: Conversation[] = [
  {
    id: 'cv-1', visitorName: 'Aïcha Dossou', visitorKind: 'client', clientId: 'u-client', language: 'fr', page: 'clientSpace',
    startedAt: daysFromNow(0, -1), updatedAt: daysFromNow(0, -1), status: 'waitingAgent', transferred: true,
    messages: [
      msg('cm-1', 'visitor', 'Bonjour, je voudrais décaler mon séjour à la Résidence Les Palmiers de deux jours, c’est possible ?', daysFromNow(0, -1)),
      msg('cm-2', 'ai', 'Bonjour Aïcha ! Votre arrivée est dans moins de 72 h : la modification n’est plus gratuite et dépend des disponibilités. Je vous mets en relation avec un agent.', daysFromNow(0, -1)),
      msg('cm-3', 'visitor', 'D’accord, merci. Je peux payer la différence par Mobile Money.', daysFromNow(0, -1)),
    ],
  },
  {
    id: 'cv-2', visitorName: 'Visiteur #4821', visitorKind: 'visitor', language: 'en', page: 'events',
    startedAt: daysFromNow(0, -3), updatedAt: daysFromNow(0, -3), status: 'aiResolved', transferred: false, satisfaction: 5,
    messages: [
      msg('cm-4', 'visitor', 'Are there VIP passes left for the Bénin Jazz Festival?', daysFromNow(0, -3)),
      msg('cm-5', 'ai', 'The VIP passes are sold out, but 3-day passes are still available at 25,000 FCFA. Would you like the link?', daysFromNow(0, -3)),
      msg('cm-6', 'visitor', 'Yes please, thanks!', daysFromNow(0, -3)),
      msg('cm-7', 'ai', 'Here it is: Events › Bénin Jazz Festival. Your e-ticket will be sent by email right after payment.', daysFromNow(0, -3)),
    ],
  },
  {
    id: 'cv-3', visitorName: 'John Mensah', visitorKind: 'client', clientId: 'u-client-2', language: 'en', page: 'clientSpace',
    startedAt: daysFromNow(0, -5), updatedAt: daysFromNow(0, -4), status: 'agentHandling', transferred: true, agentName: 'Nadège Kpossou',
    messages: [
      msg('cm-8', 'visitor', 'I was charged twice for booking PD-24702. How do I get my money back?', daysFromNow(0, -5)),
      msg('cm-9', 'ai', 'I am sorry about that. Payment disputes need a human check, so I am transferring you to our support team.', daysFromNow(0, -5)),
      msg('cm-10', 'agent', 'Hello John, Nadège from Paradis Direct support. I can see both payments; a claim (REC-1045) has been opened and the duplicate will be refunded.', daysFromNow(0, -4), 'Nadège Kpossou'),
    ],
  },
  {
    id: 'cv-4', visitorName: 'Visiteur #4790', visitorKind: 'visitor', language: 'fr', page: 'stays',
    startedAt: daysFromNow(-1, -2), updatedAt: daysFromNow(-1, -2), status: 'aiResolved', transferred: false, satisfaction: 4,
    messages: [
      msg('cm-11', 'visitor', 'Les frais de service sont-ils remboursés si j’annule ?', daysFromNow(-1, -2)),
      msg('cm-12', 'ai', 'Les frais de service ne sont pas remboursables. Le prix du séjour est remboursé intégralement jusqu’à 72 h avant l’arrivée, à 50 % entre 72 h et 48 h.', daysFromNow(-1, -2)),
    ],
  },
  {
    id: 'cv-5', visitorName: 'Fatou Sow', visitorKind: 'client', clientId: 'u-client-3', language: 'fr', page: 'rentals',
    startedAt: daysFromNow(-1, -6), updatedAt: daysFromNow(-1, -5), status: 'closed', transferred: true, agentName: 'Carine Zinsou', satisfaction: 5,
    messages: [
      msg('cm-13', 'visitor', 'Quels documents faut-il pour la maison à Calavi ?', daysFromNow(-1, -6)),
      msg('cm-14', 'ai', 'En général : pièce d’identité, justificatif de revenus et contrat de travail. Je transfère à l’agence pour confirmer les pièces exigées par le bailleur.', daysFromNow(-1, -6)),
      msg('cm-15', 'agent', 'Bonjour Fatou, votre dossier est complet. La visite peut être organisée samedi à 10 h.', daysFromNow(-1, -5), 'Carine Zinsou'),
    ],
  },
  {
    id: 'cv-6', visitorName: 'Visiteur #4755', visitorKind: 'visitor', language: 'fr', page: 'home',
    startedAt: daysFromNow(-2, -1), updatedAt: daysFromNow(-2, -1), status: 'aiResolved', transferred: false,
    messages: [
      msg('cm-16', 'visitor', 'Comment devenir partenaire hébergeur ?', daysFromNow(-2, -1)),
      msg('cm-17', 'ai', 'Créez un compte partenaire depuis « Devenir partenaire », ajoutez votre établissement avec au moins 8 photos : notre équipe valide votre compte sous 48 h.', daysFromNow(-2, -1)),
    ],
  },
  {
    id: 'cv-7', visitorName: 'Koffi Agbodjan', visitorKind: 'client', clientId: 'u-partner', language: 'fr', page: 'partnerSpace',
    startedAt: daysFromNow(0, -2), updatedAt: daysFromNow(0, -2), status: 'waitingAgent', transferred: true,
    messages: [
      msg('cm-18', 'visitor', 'Mon reversement REV-7190 est indiqué « programmé » depuis plusieurs jours, pourquoi ?', daysFromNow(0, -2)),
      msg('cm-19', 'ai', 'Les reversements au-delà d’un certain montant nécessitent une double validation par l’équipe finance. Je transmets votre demande à un agent.', daysFromNow(0, -2)),
    ],
  },
  {
    id: 'cv-8', visitorName: 'Visitor #4702', visitorKind: 'visitor', language: 'en', page: 'stays',
    startedAt: daysFromNow(-3, -4), updatedAt: daysFromNow(-3, -4), status: 'aiResolved', transferred: false, satisfaction: 3,
    messages: [
      msg('cm-20', 'visitor', 'Can I pay by card for a villa in Cotonou?', daysFromNow(-3, -4)),
      msg('cm-21', 'ai', 'Yes: Paradis Direct accepts bank cards and Mobile Money (MTN, Moov) through our secure payment partner.', daysFromNow(-3, -4)),
    ],
  },
]

export const unansweredQuestions: UnansweredQuestion[] = [
  { id: 'uq-1', question: 'Peut-on venir avec un animal de compagnie ?', language: 'fr', occurrences: 14, lastAskedAt: daysFromNow(0, -4), page: 'stays' },
  { id: 'uq-2', question: 'Is there a shuttle from Cotonou airport?', language: 'en', occurrences: 9, lastAskedAt: daysFromNow(-1), page: 'stays' },
  { id: 'uq-3', question: 'Puis-je transférer mon billet à une autre personne ?', language: 'fr', occurrences: 7, lastAskedAt: daysFromNow(-2), page: 'events' },
  { id: 'uq-4', question: 'Le dépôt de garantie est-il versé sur un compte séquestre ?', language: 'fr', occurrences: 4, lastAskedAt: daysFromNow(-3), page: 'rentals' },
  { id: 'uq-5', question: 'How long does a refund take with Mobile Money?', language: 'en', occurrences: 3, lastAskedAt: daysFromNow(-5), page: 'clientSpace' },
]

export const knowledgeArticles: KnowledgeArticle[] = [
  {
    id: 'kb-1', category: 'cancellation', published: true, updatedAt: daysFromNow(-30),
    question: { fr: 'Puis-je annuler ma réservation gratuitement ?', en: 'Can I cancel my booking for free?' },
    answer: {
      fr: 'Oui, jusqu’à 72 h avant l’arrivée : le prix du séjour est remboursé intégralement. Entre 72 h et 48 h, une pénalité de 50 % s’applique. Moins de 48 h avant l’arrivée, l’annulation n’est plus possible. Les frais de service ne sont pas remboursés.',
      en: 'Yes, up to 72 hours before check-in: the stay price is fully refunded. Between 72 and 48 hours, a 50% penalty applies. Less than 48 hours before check-in, cancellation is no longer possible. Service fees are not refunded.',
    },
  },
  {
    id: 'kb-2', category: 'payment', published: true, updatedAt: daysFromNow(-45),
    question: { fr: 'Quels moyens de paiement sont acceptés ?', en: 'Which payment methods are accepted?' },
    answer: {
      fr: 'Mobile Money (MTN, Moov) et carte bancaire, via notre partenaire de paiement sécurisé FlexPay.',
      en: 'Mobile Money (MTN, Moov) and bank cards, through our secure payment partner FlexPay.',
    },
  },
  {
    id: 'kb-3', category: 'booking', published: true, updatedAt: daysFromNow(-20),
    question: { fr: 'Comment modifier les dates de mon séjour ?', en: 'How do I change my stay dates?' },
    answer: {
      fr: 'Depuis votre Espace Client › Réservations › Modifier. La modification est gratuite jusqu’à 72 h avant l’arrivée ; une différence de prix peut être à régler.',
      en: 'From your Client Space › Bookings › Change. Changes are free up to 72 hours before check-in; a price difference may apply.',
    },
  },
  {
    id: 'kb-4', category: 'events', published: true, updatedAt: daysFromNow(-12),
    question: { fr: 'Où trouver mon e-billet ?', en: 'Where can I find my e-ticket?' },
    answer: {
      fr: 'Votre e-billet est envoyé par email après le paiement et reste disponible dans Espace Client › Billets, avec son QR code.',
      en: 'Your e-ticket is emailed after payment and remains available in Client Space › Tickets, with its QR code.',
    },
  },
  {
    id: 'kb-5', category: 'rentals', published: true, updatedAt: daysFromNow(-60),
    question: { fr: 'Comment payer mon loyer ?', en: 'How do I pay my rent?' },
    answer: {
      fr: 'Dans Espace Client › Locations, cliquez sur l’échéance du mois puis payez par Mobile Money ou carte. La quittance est disponible immédiatement.',
      en: 'In Client Space › Rentals, select the month’s instalment and pay by Mobile Money or card. Your receipt is available immediately.',
    },
  },
  {
    id: 'kb-6', category: 'partners', published: false, updatedAt: daysFromNow(-2),
    question: { fr: 'Quand suis-je payé en tant qu’hébergeur ?', en: 'When do I get paid as a host?' },
    answer: {
      fr: 'Le reversement est programmé 24 h après l’arrivée du client, déduction faite des éventuelles pénalités.',
      en: 'The payout is scheduled 24 hours after the guest’s check-in, minus any penalties.',
    },
  },
]

export const assistantSettings: AssistantSettings = {
  welcome: {
    fr: 'Bonjour ! Je suis l’assistant de Paradis Direct. Je peux vous aider pour vos séjours, billets, locations et paiements.',
    en: 'Hello! I am the Paradis Direct assistant. I can help with your stays, tickets, rentals and payments.',
  },
  supportHours: { fr: 'Du lundi au samedi, de 8 h à 20 h (heure de Cotonou)', en: 'Monday to Saturday, 8 am to 8 pm (Cotonou time)' },
  transferEnabled: true,
  pages: { home: true, stays: true, events: true, rentals: true, clientSpace: true, partnerSpace: false },
}

/** Questions les plus posées sur 30 jours (indicateurs) */
export const topQuestions: { question: Localized; count: number }[] = [
  { question: { fr: 'Conditions d’annulation', en: 'Cancellation policy' }, count: 412 },
  { question: { fr: 'Moyens de paiement', en: 'Payment methods' }, count: 318 },
  { question: { fr: 'Modifier une réservation', en: 'Change a booking' }, count: 254 },
  { question: { fr: 'Recevoir mon e-billet', en: 'Get my e-ticket' }, count: 197 },
  { question: { fr: 'Délai de remboursement', en: 'Refund timing' }, count: 143 },
]
