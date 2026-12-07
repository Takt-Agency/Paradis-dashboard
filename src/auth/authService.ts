import { isAxiosError } from 'axios'
import type { AuthUser } from '@/domain/types'
import { api } from '@/lib/api'
import { DEMO_PASSWORD, users } from '@/mocks/db'
import { mockError, mockResponse, USE_MOCKS } from '@/mocks/mock'

// En mode démo, la session est simulée dans le localStorage ; en production, elle est portée
// par un cookie sécurisé posé par l'API (jamais de jeton lisible par le navigateur).
const DEMO_SESSION_KEY = 'paradis-dashboard-demo-user'

export type LoginError = 'invalidCredentials' | 'tooManyAttempts' | 'disabled' | 'unavailable'

export async function fetchMe(): Promise<AuthUser | null> {
  if (USE_MOCKS) {
    const id = localStorage.getItem(DEMO_SESSION_KEY)
    return mockResponse(users.find((u) => u.id === id) ?? null, 150)
  }
  try {
    const { data } = await api.get<{ user: AuthUser }>('/auth/me')
    return data.user
  } catch (error) {
    if (isAxiosError(error) && error.response?.status === 401) return null
    throw error
  }
}

export async function login(credentials: { email: string; password: string }): Promise<AuthUser> {
  if (USE_MOCKS) {
    const user = users.find((u) => u.email === credentials.email.trim().toLowerCase())
    if (!user || credentials.password !== DEMO_PASSWORD) return mockError('invalidCredentials')
    if (user.status === 'disabled') return mockError('disabled')
    localStorage.setItem(DEMO_SESSION_KEY, user.id)
    return mockResponse(user)
  }
  const { data } = await api.post<{ user: AuthUser }>('/auth/login', credentials)
  return data.user
}

/** Connexion directe à un compte de démo (page de connexion, mode démo uniquement) */
export async function loginAsDemo(userId: string): Promise<AuthUser> {
  const user = users.find((u) => u.id === userId)
  if (!user) return mockError('invalidCredentials')
  localStorage.setItem(DEMO_SESSION_KEY, user.id)
  return mockResponse(user, 200)
}

export async function logout() {
  if (USE_MOCKS) {
    localStorage.removeItem(DEMO_SESSION_KEY)
    return mockResponse(null, 100)
  }
  await api.post('/auth/logout')
}

/** Traduit l'erreur de l'API en cause lisible — codes à aligner avec le back-end */
export function loginErrorCode(error: unknown): LoginError {
  const code = (error as { code?: string })?.code
  if (code === 'invalidCredentials' || code === 'disabled') return code
  if (!isAxiosError(error) || !error.response) return 'unavailable'
  if (error.response.status === 429) return 'tooManyAttempts'
  if (error.response.status === 401 || error.response.status === 400) return 'invalidCredentials'
  return 'unavailable'
}
