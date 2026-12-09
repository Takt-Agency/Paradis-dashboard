import type { AppNotification } from '@/domain/types'
import { api, type Paginated } from '@/lib/api'
import { notificationPreferences, notifications } from '@/mocks/db'
import { mockResponse, USE_MOCKS } from '@/mocks/mock'

// Notifications in-app (CDC §13.7, §18) — partagées par les trois espaces
export async function fetchNotifications(userId: string): Promise<AppNotification[]> {
  if (USE_MOCKS) {
    const list = notifications.filter((n) => n.userId === userId).sort((a, b) => b.at.localeCompare(a.at))
    return mockResponse(list, 200)
  }
  const { data } = await api.get<Paginated<AppNotification>>('/me/notifications', { params: { pageSize: 50 } })
  return data.items
}

export async function markAllNotificationsRead(userId: string) {
  if (USE_MOCKS) {
    notifications.filter((n) => n.userId === userId).forEach((n) => (n.read = true))
    return mockResponse(null, 150)
  }
  await api.post('/me/notifications/read-all')
}

export async function markNotificationRead(id: string) {
  if (USE_MOCKS) {
    const n = notifications.find((x) => x.id === id)
    if (n) n.read = true
    return mockResponse(null, 100)
  }
  await api.post(`/me/notifications/${id}/read`)
}

/* ---------- Préférences par type de notification (CDC §4) ---------- */

export type NotificationCategory = 'account' | 'partner' | 'catalog' | 'booking' | 'payment' | 'event' | 'rental' | 'claim' | 'messaging'

/** Un type de notification que l'utilisateur peut régler : canal e-mail et/ou in-app */
export type NotificationPreference = {
  key: string
  category: NotificationCategory | string
  description: { fr: string; en: string }
  /** Le type existe sur ce canal (sinon l'interrupteur est masqué) */
  hasEmail: boolean
  hasNotif: boolean
  email: boolean
  inApp: boolean
}

/** Réglages envoyés à l'API : { [clé]: { email?, inApp? } } */
export type NotificationPrefsInput = Record<string, { email?: boolean; inApp?: boolean }>

export async function fetchNotificationPreferences(userId: string): Promise<NotificationPreference[]> {
  if (USE_MOCKS) return mockResponse(notificationPreferences[userId] ?? [], 200)
  const { data } = await api.get<{ items: NotificationPreference[] }>('/me/notification-preferences')
  return data.items
}

export async function updateNotificationPreferences(userId: string, prefs: NotificationPrefsInput): Promise<NotificationPreference[]> {
  if (USE_MOCKS) {
    const list = notificationPreferences[userId] ?? []
    for (const [key, v] of Object.entries(prefs)) {
      const item = list.find((p) => p.key === key)
      if (item) Object.assign(item, v)
    }
    return mockResponse(list, 200)
  }
  const { data } = await api.put<{ items: NotificationPreference[] }>('/me/notification-preferences', { prefs })
  return data.items
}
