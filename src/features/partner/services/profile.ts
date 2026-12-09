import { api } from '@/lib/api'
import { findUser } from '@/mocks/db'
import { mockError, mockResponse, USE_MOCKS } from '@/mocks/mock'
import { partnerProfile, setPartnerProfile } from '../mocks'
import type { PartnerProfileDetails, PayoutDetails } from '../types'

// Profil du partenaire et coordonnées de reversement FlexPay (CDC §15.5)

const OPERATORS: Record<string, string> = { mtn: 'MTN MoMo', moov: 'Moov Money', celtiis: 'Celtiis Cash' }

/** Libellé masqué affiché partout (« MTN MoMo •••• 0002 ») */
export function payoutLabel(p: PayoutDetails) {
  const digits = (p.kind === 'mobileMoney' ? p.number : p.iban).replace(/\D/g, '')
  return `${p.kind === 'mobileMoney' ? (OPERATORS[p.operator] ?? p.operator) : p.bank} •••• ${digits.slice(-4)}`
}

export const MOBILE_OPERATORS = Object.keys(OPERATORS)
export const operatorName = (key: string) => OPERATORS[key] ?? key

export async function fetchProfile(userId: string): Promise<PartnerProfileDetails> {
  if (USE_MOCKS) return mockResponse(partnerProfile(userId), 200)
  const { data } = await api.get<PartnerProfileDetails>('/partner/profile')
  return data
}

export async function saveProfile(userId: string, input: PartnerProfileDetails) {
  if (USE_MOCKS) {
    const u = findUser(userId)
    if (!u?.partner) return mockError('notFound')
    if (u.status === 'blocked') return mockError('readOnly')
    setPartnerProfile(userId, structuredClone(input))
    // Répercute sur le compte partagé (en-tête, back-office)
    u.firstName = input.firstName
    u.lastName = input.lastName
    u.phone = input.phone || undefined
    u.partner.companyName = input.companyName
    u.partner.payoutMethod = input.payout ? { kind: input.payout.kind, label: payoutLabel(input.payout) } : undefined
    return mockResponse(null)
  }
  const { payout, email: _email, phone, ...fields } = input
  await api.patch('/partner/profile', { ...fields, ...(phone ? { phone } : {}) })
  if (payout) await api.put('/partner/profile/payout-method', payout)
}

export async function changePassword(input: { current: string; next: string }) {
  if (USE_MOCKS) return input.current ? mockResponse(null) : mockError('invalidPassword')
  try {
    await api.post('/auth/change-password', { currentPassword: input.current, password: input.next })
  } catch (error) {
    // Même code que le mode démo pour l'écran
    if ((error as { code?: string }).code === 'invalidCredentials') throw Object.assign(error as object, { code: 'invalidPassword' })
    throw error
  }
}
