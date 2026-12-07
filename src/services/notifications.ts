import type { AppNotification } from '@/domain/types'
import { api } from '@/lib/api'
import { notifications } from '@/mocks/db'
import { mockResponse, USE_MOCKS } from '@/mocks/mock'

// Notifications in-app (CDC §13.7, §18) — partagées par les trois espaces
export async function fetchNotifications(userId: string): Promise<AppNotification[]> {
  if (USE_MOCKS) {
    const list = notifications.filter((n) => n.userId === userId).sort((a, b) => b.at.localeCompare(a.at))
    return mockResponse(list, 200)
  }
  const { data } = await api.get<AppNotification[]>('/notifications')
  return data
}

export async function markAllNotificationsRead(userId: string) {
  if (USE_MOCKS) {
    notifications.filter((n) => n.userId === userId).forEach((n) => (n.read = true))
    return mockResponse(null, 150)
  }
  await api.patch('/notifications/read')
}

export async function markNotificationRead(id: string) {
  if (USE_MOCKS) {
    const n = notifications.find((x) => x.id === id)
    if (n) n.read = true
    return mockResponse(null, 100)
  }
  await api.patch(`/notifications/${id}/read`)
}
