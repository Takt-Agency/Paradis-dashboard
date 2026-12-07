import { daysFromNow } from '@/mocks/mock'

// Données de démo propres à l'Espace Client (la base partagée reste `mocks/db.ts`)

/** Code à usage unique accepté en démo pour la signature électronique */
export const DEMO_SIGNATURE_CODE = '123456'

/** Frais de service client appliqués aux séjours (5 % dans les données de démo) */
export const SERVICE_FEE_RATE = 0.05

/** Types de logement proposés par établissement (prix catalogue par nuit) */
export const ROOM_TYPES: Record<string, { name: string; pricePerNight: number }[]> = {
  'est-1': [
    { name: 'Villa entière', pricePerNight: 85000 },
    { name: 'Suite parentale', pricePerNight: 45000 },
  ],
  'est-2': [
    { name: 'Studio', pricePerNight: 32000 },
    { name: 'Appartement 2 pièces', pricePerNight: 42000 },
    { name: 'Appartement 3 pièces', pricePerNight: 55000 },
  ],
  'est-4': [
    { name: 'Chambre Deluxe', pricePerNight: 65000 },
    { name: 'Suite Lagon', pricePerNight: 95000 },
  ],
}

/** Hébergements enregistrés en favoris, par utilisateur */
export const favoritesByUser: Record<string, string[]> = {
  'u-client': ['est-1', 'est-2'],
  'u-partner': ['est-2'],
  'u-client-2': ['est-1'],
}

export type MobileMoneyOperator = 'mtn' | 'moov' | 'celtiis'
export type RefundMethod = { operator: MobileMoneyOperator; number: string }

/** Moyen de remboursement par défaut (CDC §13.2) */
export const refundMethods: Record<string, RefundMethod> = {
  'u-client': { operator: 'mtn', number: '+229 97 00 00 01' },
}

/** Dernière lecture d'une réclamation par le client : sert à repérer une réponse du support non lue */
export const claimReadAt: Record<string, string> = {
  'cl-2': daysFromNow(-6),
}

/* ---------- Messagerie : assistant IA et support ---------- */

export type ChatAuthor = 'client' | 'assistant' | 'support' | 'system'

export type ChatMessage = {
  id: string
  author: ChatAuthor
  authorName?: string
  /** Texte saisi, ou clé i18n (namespace client) pour les messages de démo traduits */
  body?: string
  bodyKey?: string
  at: string
  /** Le message de l'assistant propose de passer la main à un agent */
  handoff?: boolean
}

export type Conversation = {
  id: string
  userId: string
  kind: 'assistant' | 'support'
  messages: ChatMessage[]
  updatedAt: string
}

export const conversations: Conversation[] = [
  {
    id: 'conv-ai-1',
    userId: 'u-client',
    kind: 'assistant',
    updatedAt: daysFromNow(-1),
    messages: [
      { id: 'cm-1', author: 'assistant', bodyKey: 'messages.demo.welcome', at: daysFromNow(-1, -1) },
      { id: 'cm-2', author: 'client', bodyKey: 'messages.demo.clientQuestion', at: daysFromNow(-1, -1) },
      { id: 'cm-3', author: 'assistant', bodyKey: 'messages.demo.assistantAnswer', at: daysFromNow(-1), handoff: true },
    ],
  },
  {
    id: 'conv-support-1',
    userId: 'u-client',
    kind: 'support',
    updatedAt: daysFromNow(-5),
    messages: [
      { id: 'cm-4', author: 'client', bodyKey: 'messages.demo.supportQuestion', at: daysFromNow(-5, -2) },
      { id: 'cm-5', author: 'support', authorName: 'Nadège Kpossou', bodyKey: 'messages.demo.supportAnswer', at: daysFromNow(-5) },
    ],
  },
]
