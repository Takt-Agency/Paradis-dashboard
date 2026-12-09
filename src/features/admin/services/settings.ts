import { api } from '@/lib/api'
import { mockResponse, USE_MOCKS } from '@/mocks/mock'
import { platformSettings } from '../mocks'
import type { Actor, PlatformSettings } from '../types'
import { logAudit } from './audit'

// Paramètres de la plateforme : délais, pénalités, frais de service, seuil de double validation (CDC §10, §17)

/* ---------- Formulaire (taux simples) ↔ API (règles configurables, montants en FCFA, taux en points de base) ---------- */

type Amount =
  | { type: 'percentOfStay' | 'percentOfTotal'; rate: number; min?: number; max?: number }
  | { type: 'fixed'; amount: number }
  | { type: 'serviceFee'; min?: number; max?: number }
  | { type: 'none' }

/** Groupes de l'API utilisés par ce formulaire (les autres groupes sont conservés tels quels) */
type ApiSettings = {
  fees: { stay: Amount; ticket: Amount; rent: Amount }
  booking: {
    clientChangeUntilHours: number
    clientCancellationTiers: { hoursBefore: number; penalty: Amount }[]
    clientRefundServiceFee: boolean
    partnerCancelUntilHours: number
    partnerPenalty: Amount
    partnerCancelRefundsServiceFee: boolean
  }
  partners: { cancellationTolerance: number; cancellationWindowMonths: number; toleranceAction: 'block' | 'warn' }
  payments: { pendingExpiryMinutes: number }
  payouts: { delayHoursAfterStay: number; delayHoursAfterEvent: number; delayHoursAfterRent: number; approvalThreshold: number }
  claims: { firstResponseHours: number }
}

let lastApi: ApiSettings | null = null

/** Taux d'une règle (0.05 = 5 %) ; une règle « frais de service » vaut le taux des frais de séjour */
const rateOf = (a: Amount, serviceFeeRate = 0) =>
  a.type === 'percentOfStay' || a.type === 'percentOfTotal' ? a.rate / 10_000 : a.type === 'serviceFee' ? serviceFeeRate : 0
const percent = (rate: number): Amount => ({ type: 'percentOfStay', rate: Math.round(rate * 10_000) })
/** Garde la règle d'origine (fixe, min / max, frais de service…) si le taux affiché n'a pas changé */
const keepOr = (original: Amount, shown: number, value: number) => (Math.abs(shown - value) < 1e-9 ? original : percent(value))

function toForm(s: ApiSettings): PlatformSettings {
  const tiers = [...s.booking.clientCancellationTiers].sort((a, b) => b.hoursBefore - a.hoursBefore)
  const late = tiers.find((t) => t.penalty.type !== 'none')
  const stayRate = rateOf(s.fees.stay)
  return {
    clientFreeChangeHours: s.booking.clientChangeUntilHours,
    cancellationLimitHours: tiers.at(-1)?.hoursBefore ?? s.booking.partnerCancelUntilHours,
    clientLatePenaltyRate: late ? rateOf(late.penalty) : 0,
    partnerPenaltyRate: rateOf(s.booking.partnerPenalty, stayRate),
    partnerCancellationTolerance: s.partners.cancellationTolerance,
    partnerCancellationWindowMonths: s.partners.cancellationWindowMonths,
    claimFirstResponseHours: s.claims.firstResponseHours,
    serviceFeeStayRate: stayRate,
    serviceFeeTicketRate: rateOf(s.fees.ticket),
    serviceFeeRentRate: rateOf(s.fees.rent),
    payoutApprovalThreshold: s.payouts.approvalThreshold,
    pendingPaymentExpiryMinutes: s.payments.pendingExpiryMinutes,
  }
}

function toApi(v: PlatformSettings, s: ApiSettings): ApiSettings {
  const shown = toForm(s)
  // Annulation client : gratuite jusqu'à clientFreeChangeHours, pénalité jusqu'à cancellationLimitHours, verrouillée ensuite
  const tiers = [
    { hoursBefore: v.clientFreeChangeHours, penalty: { type: 'none' } as Amount },
    ...(v.cancellationLimitHours < v.clientFreeChangeHours
      ? [{ hoursBefore: v.cancellationLimitHours, penalty: v.clientLatePenaltyRate > 0 ? percent(v.clientLatePenaltyRate) : ({ type: 'none' } as Amount) }]
      : []),
  ]
  const tiersUnchanged =
    v.clientFreeChangeHours === shown.clientFreeChangeHours && v.cancellationLimitHours === shown.cancellationLimitHours && v.clientLatePenaltyRate === shown.clientLatePenaltyRate
  return {
    ...s,
    fees: {
      stay: keepOr(s.fees.stay, shown.serviceFeeStayRate, v.serviceFeeStayRate),
      ticket: keepOr(s.fees.ticket, shown.serviceFeeTicketRate, v.serviceFeeTicketRate),
      rent: keepOr(s.fees.rent, shown.serviceFeeRentRate, v.serviceFeeRentRate),
    },
    booking: {
      ...s.booking,
      clientChangeUntilHours: v.clientFreeChangeHours,
      clientCancellationTiers: tiersUnchanged ? s.booking.clientCancellationTiers : tiers,
      partnerCancelUntilHours: v.cancellationLimitHours,
      partnerPenalty: keepOr(s.booking.partnerPenalty, shown.partnerPenaltyRate, v.partnerPenaltyRate),
    },
    partners: { ...s.partners, cancellationTolerance: v.partnerCancellationTolerance, cancellationWindowMonths: v.partnerCancellationWindowMonths },
    payments: { ...s.payments, pendingExpiryMinutes: v.pendingPaymentExpiryMinutes },
    payouts: { ...s.payouts, approvalThreshold: v.payoutApprovalThreshold },
    claims: { ...s.claims, firstResponseHours: v.claimFirstResponseHours },
  }
}

export async function fetchSettings(): Promise<PlatformSettings> {
  if (USE_MOCKS) return mockResponse(platformSettings, 200)
  const { data } = await api.get<{ settings: ApiSettings }>('/admin/settings')
  lastApi = data.settings
  // Les écrans qui lisent les règles de façon synchrone (currentSettings) voient les valeurs de l'API
  return Object.assign(platformSettings, toForm(data.settings))
}

export async function saveSettings(values: PlatformSettings, actor: Actor): Promise<PlatformSettings> {
  if (USE_MOCKS) {
    Object.assign(platformSettings, values)
    logAudit(actor, 'settingsUpdate', { type: 'settings', id: 'platform', label: 'Paramètres de la plateforme' })
    return mockResponse(platformSettings)
  }
  const current = lastApi ?? (await api.get<{ settings: ApiSettings }>('/admin/settings')).data.settings
  const next = toApi(values, current)
  // Seuls les groupes modifiés sont envoyés (les règles financières exigent un super-administrateur)
  const changed = Object.fromEntries(Object.entries(next).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(current[k as keyof ApiSettings])))
  if (Object.keys(changed).length === 0) return platformSettings
  const { data } = await api.put<{ settings: ApiSettings }>('/admin/settings', { settings: changed })
  lastApi = data.settings
  return Object.assign(platformSettings, toForm(data.settings))
}

/** Lecture synchrone en démo (seuil de double validation, taux de pénalité…) */
export const currentSettings = () => platformSettings
