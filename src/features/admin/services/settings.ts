import { api } from '@/lib/api'
import { mockResponse, USE_MOCKS } from '@/mocks/mock'
import { platformSettings } from '../mocks'
import type { Actor, PlatformSettings } from '../types'
import { logAudit } from './audit'

// Paramètres de la plateforme : délais, pénalités, frais de service, seuil de double validation (CDC §10, §17)

export async function fetchSettings(): Promise<PlatformSettings> {
  if (USE_MOCKS) return mockResponse(platformSettings, 200)
  const { data } = await api.get<PlatformSettings>('/settings')
  return data
}

export async function saveSettings(values: PlatformSettings, actor: Actor): Promise<PlatformSettings> {
  if (USE_MOCKS) {
    Object.assign(platformSettings, values)
    logAudit(actor, 'settingsUpdate', { type: 'settings', id: 'platform', label: 'Paramètres de la plateforme' })
    return mockResponse(platformSettings)
  }
  const { data } = await api.put<PlatformSettings>('/settings', values)
  return data
}

/** Lecture synchrone en démo (seuil de double validation, taux de pénalité…) */
export const currentSettings = () => platformSettings
