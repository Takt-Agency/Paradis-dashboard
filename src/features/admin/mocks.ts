import { ADMIN_PERMISSIONS } from '@/auth/permissions'
import { RULES } from '@/domain/rules'
import { daysFromNow } from '@/mocks/mock'
import type { AuditEntry, PlatformSettings, RoleMatrix } from './types'

// Données de démo propres au back-office (la base partagée reste dans mocks/db.ts).
// Les données d'un seul écran vivent dans ./demo/<groupe>.ts et sont ré-exportées en bas de fichier.

/* ---------- Journal d'audit (alimenté par les actions des écrans) ---------- */

export const auditLogs: AuditEntry[] = [
  {
    id: 'au-1', at: daysFromNow(-11), actorId: 'system', actorName: 'Paradis Direct', action: 'partnerBlock', objectType: 'partner',
    objectId: 'u-partner-blocked', objectLabel: 'Résidence Adjovi', reason: '4e annulation comptabilisée sur 12 mois (PD-24610) — blocage automatique',
  },
  {
    id: 'au-2', at: daysFromNow(-12), actorId: 'u-admin', actorName: 'Équipe Paradis', action: 'establishmentValidate', objectType: 'establishment',
    objectId: 'est-1', objectLabel: 'Villa du Littoral',
  },
  {
    id: 'au-3', at: daysFromNow(-7), actorId: 'u-finance', actorName: 'Rodrigue Ahouansou', action: 'refundCreate', objectType: 'payout',
    objectId: 'po-6', objectLabel: 'RMB-3290 · PD-24610', reason: 'Annulation par le partenaire : remboursement intégral',
  },
  {
    id: 'au-4', at: daysFromNow(-2), actorId: 'u-admin', actorName: 'Équipe Paradis', action: 'establishmentRequestChanges', objectType: 'establishment',
    objectId: 'est-5', objectLabel: 'Maison d’hôtes Houngbo', reason: 'Ajoutez au moins 8 photos horizontales (4 actuellement).',
  },
  {
    id: 'au-5', at: daysFromNow(-2), actorId: 'u-support', actorName: 'Nadège Kpossou', action: 'claimReply', objectType: 'claim',
    objectId: 'cl-1', objectLabel: 'REC-1042',
  },
  {
    id: 'au-6', at: daysFromNow(-200), actorId: 'u-admin', actorName: 'Équipe Paradis', action: 'partnerBlock', objectType: 'partner',
    objectId: 'u-partner-blocked', objectLabel: 'Résidence Adjovi', reason: 'Fraude suspectée sur les avis — vérification en cours',
  },
  {
    id: 'au-7', at: daysFromNow(-190), actorId: 'u-admin', actorName: 'Équipe Paradis', action: 'partnerUnblock', objectType: 'partner',
    objectId: 'u-partner-blocked', objectLabel: 'Résidence Adjovi', reason: 'Vérification terminée, aucune fraude constatée',
  },
]

/* ---------- Paramètres de la plateforme (état local en démo) ---------- */

export const DEFAULT_SETTINGS: PlatformSettings = {
  clientFreeChangeHours: RULES.clientFreeChangeHours,
  cancellationLimitHours: RULES.cancellationLimitHours,
  clientLatePenaltyRate: RULES.clientLatePenaltyRate,
  partnerPenaltyRate: 0.05,
  partnerCancellationTolerance: RULES.partnerCancellationTolerance,
  partnerCancellationWindowMonths: RULES.partnerCancellationWindowMonths,
  claimFirstResponseHours: RULES.claimFirstResponseHours,
  serviceFeeStayRate: 0.05,
  serviceFeeTicketRate: 0.1,
  serviceFeeRentRate: 0.02,
  payoutApprovalThreshold: 5_000_000,
  pendingPaymentExpiryMinutes: 30,
}

export const platformSettings: PlatformSettings = { ...DEFAULT_SETTINGS }

/* ---------- Rôles et permissions (copie éditable, la persistance passe par l'API) ---------- */

export const roleMatrix: RoleMatrix = structuredClone(ADMIN_PERMISSIONS) as RoleMatrix

/* ---------- Double validation des décaissements : approbations déjà données ---------- */

export const payoutApprovals: Record<string, { actorId: string; actorName: string; at: string }[]> = {}

/** Paiements rapprochés avec le relevé FlexPay (démo) */
export const reconciliation: Record<string, 'matched' | 'anomaly'> = {}

/* ---------- Séries statistiques quotidiennes (graphique et indicateurs du tableau de bord) ---------- */

export type DailyStat = {
  /** AAAA-MM-JJ */
  date: string
  bookings: number
  modifications: number
  cancellationsClient: number
  cancellationsPartner: number
  cancellationsAdmin: number
  ticketsSold: number
  collected: number
  payouts: number
  refunds: number
  serviceFees: number
  penalties: number
  claimsOpened: number
  /** Somme des délais de première réponse (heures) et nombre de réponses */
  firstResponseHours: number
  firstResponses: number
  overdue48h: number
  conversations: number
  aiResolved: number
  transfers: number
  satisfactionSum: number
  satisfactionCount: number
  rentsCollected: number
  rentsUnpaid: number
}

// Générateur pseudo-aléatoire déterministe : mêmes chiffres à chaque chargement
function prng(seed: number) {
  let s = seed
  return () => {
    s = (s + 0x6d2b79f5) | 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function buildSeries(days: number): DailyStat[] {
  const rand = prng(2026)
  const out: DailyStat[] = []
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date()
    d.setHours(12, 0, 0, 0)
    d.setDate(d.getDate() - i)
    // Croissance lente + week-ends et saison sèche (déc.–mars) plus actifs
    const growth = 0.55 + 0.45 * ((days - i) / days)
    const weekend = d.getDay() === 5 || d.getDay() === 6 ? 1.35 : 1
    const season = [0, 1, 2, 11].includes(d.getMonth()) ? 1.25 : [6, 7].includes(d.getMonth()) ? 1.15 : 0.9
    const k = growth * weekend * season
    const n = (base: number) => Math.max(0, Math.round(base * k * (0.6 + rand() * 0.8)))
    const bookings = n(14)
    const ticketsSold = n(40)
    const avgStay = 150_000 + Math.round(rand() * 90_000)
    const collected = bookings * avgStay + ticketsSold * 12_000
    const conversations = n(55)
    const transfers = Math.round(conversations * (0.12 + rand() * 0.08))
    const firstResponses = n(4)
    out.push({
      date: d.toISOString().slice(0, 10),
      bookings,
      modifications: n(2.2),
      cancellationsClient: n(1.1),
      cancellationsPartner: rand() < 0.12 ? 1 : 0,
      cancellationsAdmin: rand() < 0.04 ? 1 : 0,
      ticketsSold,
      collected,
      payouts: Math.round(collected * (0.78 + rand() * 0.1)),
      refunds: Math.round(collected * (0.02 + rand() * 0.03)),
      serviceFees: Math.round(bookings * avgStay * 0.05 + ticketsSold * 1_200),
      penalties: rand() < 0.1 ? 1 : 0,
      claimsOpened: n(3.5),
      firstResponseHours: firstResponses * (8 + rand() * 30),
      firstResponses,
      overdue48h: rand() < 0.15 ? 1 : 0,
      conversations,
      aiResolved: Math.round((conversations - transfers) * (0.85 + rand() * 0.1)),
      transfers,
      satisfactionSum: Math.round(conversations * 0.3) * (4 + rand() * 0.8),
      satisfactionCount: Math.round(conversations * 0.3),
      rentsCollected: d.getDate() <= 8 ? n(900_000) : n(60_000),
      rentsUnpaid: d.getDate() === 10 ? n(350_000) : 0,
    })
  }
  return out
}

/** 2 × 12 mois + marge : permet la comparaison à la période précédente */
export const dailyStats: DailyStat[] = buildSeries(740)
