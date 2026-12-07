import type { AuthUser, Language } from '@/domain/types'
import { api } from '@/lib/api'
import { DEMO_PASSWORD, users } from '@/mocks/db'
import { mockError, mockResponse, USE_MOCKS } from '@/mocks/mock'
import { refundMethods, type RefundMethod } from '../mocks'

// Profil du client : informations, langue, moyen de remboursement, mot de passe (CDC §13.2)

export type ProfilePatch = Partial<Pick<AuthUser, 'firstName' | 'lastName' | 'email' | 'phone'>> & { language?: Language }

export async function updateProfile(userId: string, patch: ProfilePatch): Promise<AuthUser> {
  if (USE_MOCKS) {
    const user = users.find((u) => u.id === userId)
    if (!user) return mockError('notFound')
    const email = patch.email?.trim().toLowerCase()
    if (email && users.some((u) => u.id !== userId && u.email === email)) return mockError('emailTaken')
    Object.assign(user, { ...patch, ...(email ? { email } : {}) })
    return mockResponse(user)
  }
  const { data } = await api.patch<AuthUser>('/users/me', patch)
  return data
}

export async function fetchRefundMethod(userId: string): Promise<RefundMethod | null> {
  if (USE_MOCKS) return mockResponse(refundMethods[userId] ?? null, 200)
  const { data } = await api.get<RefundMethod | null>('/users/me/refund-method')
  return data
}

export async function updateRefundMethod(userId: string, method: RefundMethod): Promise<RefundMethod> {
  if (USE_MOCKS) {
    refundMethods[userId] = method
    return mockResponse(method)
  }
  const { data } = await api.put<RefundMethod>('/users/me/refund-method', method)
  return data
}

export async function changePassword(input: { current: string; next: string }): Promise<null> {
  // Démo : le mot de passe actuel est celui des comptes de démo ; il n'est pas réellement changé
  if (USE_MOCKS) return input.current === DEMO_PASSWORD ? mockResponse(null, 500) : mockError('wrongPassword', 500)
  await api.post('/users/me/password', input)
  return null
}
