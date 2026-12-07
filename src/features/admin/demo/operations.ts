import type { Payout } from '@/domain/types'
import i18n from '@/i18n'
import { findUser, notifications, payouts } from '@/mocks/db'
import { mockId } from '@/mocks/mock'
import { currentSettings } from '../services/settings'

// Aides de démo partagées par les services réservations, paiements et réclamations

/** Notification in-app d'un utilisateur, rédigée dans sa langue (clés `admin:<clé>`) */
export function notifyUser(userId: string, key: string, vars: Record<string, string | number>, to?: string) {
  const lng = findUser(userId)?.language ?? 'fr'
  notifications.push({
    id: mockId('n'),
    userId,
    title: i18n.t(`admin:${key}.title`, { ...vars, lng }),
    body: i18n.t(`admin:${key}.body`, { ...vars, lng }),
    at: new Date().toISOString(),
    read: false,
    to,
  })
}

let refundSeq = 3400
/** Crée un remboursement (décaissement) — double validation au-delà du seuil paramétré */
export function createRefundPayout(beneficiaryId: string, beneficiaryName: string, amount: number, objectLabel: string): Payout {
  const payout: Payout = {
    id: mockId('po'),
    reference: `RMB-${++refundSeq}`,
    kind: 'refund',
    beneficiaryId,
    beneficiaryName,
    gross: amount,
    penalties: 0,
    net: amount,
    status: 'scheduled',
    objectLabel,
    scheduledAt: new Date().toISOString(),
    requiresApproval: amount > currentSettings().payoutApprovalThreshold,
  }
  payouts.push(payout)
  return payout
}

/** Montant déjà remboursé sur un objet (référence de réservation, de billet…) */
export const refundedFor = (objectLabel: string) =>
  payouts.filter((p) => p.kind === 'refund' && (p.objectLabel === objectLabel || p.objectLabel.startsWith(`${objectLabel} `)) && p.status !== 'failed').reduce((s, p) => s + p.net, 0)

/** Libellé client-space des liens envoyés dans les notifications */
export const CLIENT_LINKS = {
  booking: (id: string) => `/espace-client/reservations/${id}`,
  claim: (id: string) => `/espace-client/reclamations/${id}`,
}
