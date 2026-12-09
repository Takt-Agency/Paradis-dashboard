import { api } from '@/lib/api'
import { mockResponse, USE_MOCKS } from '@/mocks/mock'
import type { Actor } from '../types'
import { logAudit } from './audit'

// Profil de l'administrateur connecté

export async function changePassword(values: { current: string; next: string }, actor: Actor) {
  if (USE_MOCKS) {
    logAudit(actor, 'profileUpdate', { type: 'user', id: actor.id, label: actor.name })
    return mockResponse(null, 400)
  }
  await api.post('/auth/change-password', { currentPassword: values.current, password: values.next })
}
