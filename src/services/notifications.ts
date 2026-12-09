import type { AppNotification } from '@/domain/types'
import { api, type Paginated } from '@/lib/api'
import { notifications } from '@/mocks/db'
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
