import type { Amount, CancellationTier } from '@/domain/types'
import { api } from '@/lib/api'
import { mockResponse, USE_MOCKS } from '@/mocks/mock'
import { platformSettings } from '../mocks'
import type { Actor, PlatformSettings } from '../types'
import { logAudit } from './audit'

// Paramètres de la plateforme (CDC §6, §10, §17) : mêmes groupes que l'API (`GET/PUT /admin/settings`).
// Chaque groupe est édité tel quel ; les règles financières (moneyGroups) exigent un super-administrateur.

export type { Amount, CancellationTier }

export type AmountType = Amount['type']

export type Settings = {
  fees: { stay: Amount; ticket: Amount; rent: Amount }
  booking: {
    clientChangeUntilHours: number
    clientCancellationTiers: CancellationTier[]
    clientRefundServiceFee: boolean
    partnerCancelUntilHours: number
    partnerPenalty: Amount
    partnerCancelRefundsServiceFee: boolean
  }
  partners: {
    cancellationTolerance: number
    cancellationWindowMonths: number
    toleranceAction: 'block' | 'warn'
    countEventCancellations: boolean
  }
  tickets: { clientCancelUntilHours: number | null; clientRefundServiceFee: boolean }
  payments: { pendingExpiryMinutes: number }
  payouts: { delayHoursAfterArrival: number; delayHoursAfterEvent: number; delayHoursAfterRent: number; approvalThreshold: number }
  claims: {
    firstResponseHours: number
    businessHoursOnly: boolean
    attachments: {
      photoTypes: string[]
      photoMaxBytes: number
      videoTypes: string[]
      videoMaxBytes: number
      videoMaxSeconds: number
      documentTypes: string[]
      documentMaxBytes: number
      maxPerMessage: number
    }
  }
  support: {
    timezone: string
    /** Jours ISO ouverts (1 = lundi … 7 = dimanche) */
    days: number[]
    /** HH:mm */
    open: string
    close: string
    /** yyyy-MM-dd */
    holidays: string[]
    email?: string
    phone?: string
  }
  rentals: {
    signatureCodeMinutes: number
    signatureCodeAttempts: number
    reminderDaysBefore: number
    reminderOnDueDate: boolean
    reminderDaysAfter: number[]
  }
  media: {
    photoTypes: string[]
    photoMaxBytes: number
    photoMinWidth: number
    photoMinHeight: number
    videoTypes: string[]
    videoMaxBytes: number
    documentTypes: string[]
    documentMaxBytes: number
    minPhotosToSubmit: number
  }
}

export type SettingsGroup = keyof Settings

export type SettingsResponse = { settings: Settings; moneyGroups: SettingsGroup[] }

export const SETTING_GROUPS: SettingsGroup[] = ['fees', 'booking', 'partners', 'tickets', 'payments', 'payouts', 'claims', 'support', 'rentals', 'media']

/** Groupes dont la modification exige un super-administrateur (valeur de repli : celle de l'API) */
export const MONEY_GROUPS: SettingsGroup[] = ['fees', 'booking', 'partners', 'tickets', 'payouts']

const MB = 1024 * 1024

/** Valeurs par défaut (identiques à celles de l'API) */
export const DEFAULT_API_SETTINGS: Settings = {
  fees: {
    stay: { type: 'percentOfStay', rate: 500 },
    ticket: { type: 'percentOfStay', rate: 1000 },
    rent: { type: 'percentOfStay', rate: 200 },
  },
  booking: {
    clientChangeUntilHours: 72,
    clientCancellationTiers: [
      { hoursBefore: 72, penalty: { type: 'none' } },
      { hoursBefore: 48, penalty: { type: 'percentOfStay', rate: 5000 } },
    ],
    clientRefundServiceFee: false,
    partnerCancelUntilHours: 48,
    partnerPenalty: { type: 'serviceFee' },
    partnerCancelRefundsServiceFee: true,
  },
  partners: { cancellationTolerance: 3, cancellationWindowMonths: 12, toleranceAction: 'block', countEventCancellations: true },
  tickets: { clientCancelUntilHours: 72, clientRefundServiceFee: false },
  payments: { pendingExpiryMinutes: 30 },
  payouts: { delayHoursAfterArrival: 24, delayHoursAfterEvent: 24, delayHoursAfterRent: 24, approvalThreshold: 5_000_000 },
  claims: {
    firstResponseHours: 48,
    businessHoursOnly: true,
    attachments: {
      photoTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/heic'],
      photoMaxBytes: 10 * MB,
      videoTypes: ['video/mp4', 'video/quicktime', 'video/webm'],
      videoMaxBytes: 200 * MB,
      videoMaxSeconds: 180,
      documentTypes: [
        'application/pdf',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'text/plain',
      ],
      documentMaxBytes: 20 * MB,
      maxPerMessage: 10,
    },
  },
  support: { timezone: 'Africa/Porto-Novo', days: [1, 2, 3, 4, 5], open: '08:00', close: '18:00', holidays: [], email: 'support@paradis-direct.com', phone: '+229 00 00 00 00' },
  rentals: { signatureCodeMinutes: 10, signatureCodeAttempts: 5, reminderDaysBefore: 5, reminderOnDueDate: true, reminderDaysAfter: [3] },
  media: {
    photoTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/heic'],
    photoMaxBytes: 15 * MB,
    photoMinWidth: 1920,
    photoMinHeight: 1080,
    videoTypes: ['video/mp4', 'video/quicktime'],
    videoMaxBytes: 300 * MB,
    documentTypes: ['application/pdf', 'image/jpeg', 'image/png'],
    documentMaxBytes: 10 * MB,
    minPhotosToSubmit: 8,
  },
}

export const cloneSettings = (s: Settings): Settings => JSON.parse(JSON.stringify(s)) as Settings

/** Paliers triés de l'arrivée la plus lointaine à la plus proche (ordre d'application) */
export const sortTiers = (tiers: CancellationTier[]) => [...tiers].sort((a, b) => b.hoursBefore - a.hoursBefore)

/** Taux d'une règle en ratio (0.05 = 5 %) ; une règle « frais de service » vaut le taux des frais de séjour */
export const rateOf = (a: Amount, serviceFeeRate = 0) =>
  a.type === 'percentOfStay' || a.type === 'percentOfTotal' ? a.rate / 10_000 : a.type === 'serviceFee' ? serviceFeeRate : 0

/* ---------- Vue « à plat » lue de façon synchrone par d'autres écrans (seuil de double validation, tolérance…) ---------- */

export function toPlatformSettings(s: Settings): PlatformSettings {
  const tiers = sortTiers(s.booking.clientCancellationTiers)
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

/** État local en démo */
let demoSettings: Settings = cloneSettings(DEFAULT_API_SETTINGS)

const remember = (s: Settings) => {
  Object.assign(platformSettings, toPlatformSettings(s))
  return s
}

export async function fetchSettings(): Promise<SettingsResponse> {
  if (USE_MOCKS) return mockResponse({ settings: remember(cloneSettings(demoSettings)), moneyGroups: MONEY_GROUPS }, 200)
  const { data } = await api.get<SettingsResponse>('/admin/settings')
  remember(data.settings)
  return { settings: data.settings, moneyGroups: data.moneyGroups ?? MONEY_GROUPS }
}

export type SaveSettingsInput = { settings: Partial<Settings>; reason?: string }

/** Seuls les groupes transmis sont modifiés (PUT /admin/settings { settings: { <groupe>: {...} }, reason }) */
export async function saveSettings(input: SaveSettingsInput, actor: Actor): Promise<SettingsResponse> {
  const groups = Object.keys(input.settings) as SettingsGroup[]
  if (USE_MOCKS) {
    demoSettings = { ...demoSettings, ...cloneSettings(input.settings as Settings) }
    logAudit(actor, 'settingsUpdate', { type: 'settings', id: groups.join(','), label: 'Paramètres de la plateforme' })
    return mockResponse({ settings: remember(cloneSettings(demoSettings)), moneyGroups: MONEY_GROUPS })
  }
  const { data } = await api.put<{ settings: Settings }>('/admin/settings', { settings: input.settings, reason: input.reason || undefined })
  remember(data.settings)
  return { settings: data.settings, moneyGroups: MONEY_GROUPS }
}

/** Groupes dont la valeur diffère de la version chargée */
export function changedGroups(next: Settings, initial: Settings): Partial<Settings> {
  const changed: Partial<Settings> = {}
  for (const g of SETTING_GROUPS) {
    if (JSON.stringify(next[g]) !== JSON.stringify(initial[g])) (changed as Record<string, unknown>)[g] = next[g]
  }
  return changed
}

/** Lecture synchrone (seuil de double validation, taux de pénalité…) : valeurs du dernier chargement */
export const currentSettings = () => platformSettings
