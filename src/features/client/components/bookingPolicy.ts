import type { TFunction } from 'i18next'
import { parseISO, subHours } from 'date-fns'
import { RULES } from '@/domain/rules'
import type { Amount, Booking, BookingPolicy, CancellationTier } from '@/domain/types'
import { formatAmount, formatNumber } from '@/lib/format'

// Règles d'une réservation lues depuis la réservation elle-même : `deadlines` (dates calculées par l'API) si présent,
// sinon `policy` + heure d'arrivée, sinon les règles par défaut du CDC (données de démo).

export type PolicyTier = {
  /** Fin d'application du palier (= arrivée − hoursBefore) */
  until: Date
  hoursBefore: number
  penalty: Amount
}

export type BookingDeadlineInfo = {
  changeUntil: Date
  /** Du plus lointain au plus proche de l'arrivée */
  tiers: PolicyTier[]
  lockedFrom: Date
}

/** Règles par défaut (CDC §10) utilisées quand la réservation n'en porte pas */
const DEFAULT_POLICY: BookingPolicy = {
  clientChangeUntilHours: RULES.clientFreeChangeHours,
  clientCancellationTiers: [
    { hoursBefore: RULES.clientFreeChangeHours, penalty: { type: 'none' } },
    { hoursBefore: RULES.cancellationLimitHours, penalty: { type: 'percentOfStay', rate: Math.round(RULES.clientLatePenaltyRate * 10_000) } },
  ],
  clientRefundServiceFee: false,
}

export const bookingPolicy = (b: Booking): BookingPolicy => b.policy ?? DEFAULT_POLICY

const sortTiers = (tiers: CancellationTier[]) => [...tiers].sort((a, b) => b.hoursBefore - a.hoursBefore)

export function bookingDeadlines(b: Booking): BookingDeadlineInfo {
  const checkIn = parseISO(b.checkIn)
  const hoursOf = (until: Date) => Math.round((checkIn.getTime() - until.getTime()) / 3_600_000)
  if (b.deadlines) {
    const tiers = b.deadlines.cancellationTiers.map((t) => ({ until: parseISO(t.until), penalty: t.penalty, hoursBefore: hoursOf(parseISO(t.until)) })).sort((a, c) => a.until.getTime() - c.until.getTime())
    return { changeUntil: parseISO(b.deadlines.changeUntil), tiers, lockedFrom: parseISO(b.deadlines.lockedFrom) }
  }
  const policy = bookingPolicy(b)
  const tiers = sortTiers(policy.clientCancellationTiers).map((t) => ({ until: subHours(checkIn, t.hoursBefore), hoursBefore: t.hoursBefore, penalty: t.penalty }))
  return { changeUntil: subHours(checkIn, policy.clientChangeUntilHours), tiers, lockedFrom: tiers.at(-1)?.until ?? checkIn }
}

export type BookingWindow = {
  /** Réservation confirmée dont l'arrivée n'est pas passée */
  active: boolean
  canChange: boolean
  canCancel: boolean
  /** Palier en cours (undefined = annulation verrouillée) */
  tier?: PolicyTier
  /** Pénalité estimée du palier en cours */
  penalty: number
  locked: boolean
  deadlines: BookingDeadlineInfo
}

const ACTIVE: Booking['status'][] = ['confirmed', 'modified']

/** Ce que le client peut faire maintenant sur sa réservation */
export function bookingWindow(b: Booking, now: Date = new Date()): BookingWindow {
  const deadlines = bookingDeadlines(b)
  const active = ACTIVE.includes(b.status) && parseISO(b.checkIn) > now
  const tier = deadlines.tiers.find((t) => now < t.until)
  const locked = !tier
  return {
    active,
    canChange: active && now < deadlines.changeUntil,
    canCancel: active && !locked,
    tier,
    penalty: tier ? penaltyAmount(tier.penalty, b) : b.stayAmount,
    locked,
    deadlines,
  }
}

/** Montant d'une règle appliquée à la réservation (plafonné au prix du séjour) */
export function penaltyAmount(a: Amount, b: Pick<Booking, 'stayAmount' | 'total' | 'serviceFee'>): number {
  const clamp = (v: number, min?: number, max?: number) => Math.min(max ?? Infinity, Math.max(min ?? 0, v))
  let v = 0
  switch (a.type) {
    case 'percentOfStay':
      v = clamp(Math.round((b.stayAmount * a.rate) / 10_000), a.min, a.max)
      break
    case 'percentOfTotal':
      v = clamp(Math.round((b.total * a.rate) / 10_000), a.min, a.max)
      break
    case 'fixed':
      v = a.amount
      break
    case 'serviceFee':
      v = clamp(b.serviceFee, a.min, a.max)
      break
    default:
      v = 0
  }
  return Math.min(v, b.stayAmount)
}

/** Libellé court d'une pénalité : « 50 % du séjour », « 10 000 FCFA », « gratuite » */
export function penaltyLabel(t: TFunction, a: Amount): string {
  switch (a.type) {
    case 'percentOfStay':
      return t('client:policy.penaltyOf.percentOfStay', { rate: formatNumber(a.rate / 100) })
    case 'percentOfTotal':
      return t('client:policy.penaltyOf.percentOfTotal', { rate: formatNumber(a.rate / 100) })
    case 'fixed':
      return t('client:policy.penaltyOf.fixed', { amount: formatAmount(a.amount) })
    case 'serviceFee':
      return t('client:policy.penaltyOf.serviceFee')
    default:
      return t('client:policy.penaltyOf.none')
  }
}
