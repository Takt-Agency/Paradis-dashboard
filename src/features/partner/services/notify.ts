import i18n from '@/i18n'
import { notifications } from '@/mocks/db'
import { mockId } from '@/mocks/mock'

// Démo : notification in-app envoyée par une action du partenaire (texte traduit dans la langue courante)
export function pushDemoNotification(userId: string, key: string, params: Record<string, string | number> = {}, to?: string) {
  notifications.unshift({
    id: mockId('n'),
    userId,
    title: i18n.t(`partner:demoNotifications.${key}.title`, params),
    body: i18n.t(`partner:demoNotifications.${key}.body`, params),
    at: new Date().toISOString(),
    read: false,
    to,
  })
}
