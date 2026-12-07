// Règles chiffrées du CDC §10 — valeurs proposées, à terme lues depuis les paramètres du back-office.
export const RULES = {
  /** Modification et annulation gratuite par le client jusqu'à 72 h avant l'arrivée */
  clientFreeChangeHours: 72,
  /** Annulation client possible avec pénalité jusqu'à 48 h ; annulation partenaire jusqu'à 48 h */
  cancellationLimitHours: 48,
  /** Pénalité client entre 72 h et 48 h (part du séjour) */
  clientLatePenaltyRate: 0.5,
  /** Annulations partenaire tolérées sur la période glissante ; blocage à la suivante */
  partnerCancellationTolerance: 3,
  partnerCancellationWindowMonths: 12,
  /** Premier délai de réponse à une réclamation, en heures ouvrées */
  claimFirstResponseHours: 48,
} as const

export type CancellationWindow = 'free' | 'penalty' | 'locked'

/** Fenêtre d'annulation client selon les heures restantes avant l'arrivée (CDC §10.3) */
export function clientCancellationWindow(hoursBeforeCheckIn: number): CancellationWindow {
  if (hoursBeforeCheckIn > RULES.clientFreeChangeHours) return 'free'
  if (hoursBeforeCheckIn > RULES.cancellationLimitHours) return 'penalty'
  return 'locked'
}

/** Montant remboursé au client s'il annule — les frais de service ne sont jamais remboursés (proposition CDC §10.6) */
export function clientRefundAmount(stayAmount: number, hoursBeforeCheckIn: number) {
  const window = clientCancellationWindow(hoursBeforeCheckIn)
  if (window === 'free') return { refund: stayAmount, penalty: 0, window }
  if (window === 'penalty') {
    const penalty = Math.round(stayAmount * RULES.clientLatePenaltyRate)
    return { refund: stayAmount - penalty, penalty, window }
  }
  return { refund: 0, penalty: stayAmount, window }
}
