import i18n from '@/i18n'
import { findUser, notifications } from '@/mocks/db'
import { mockId } from '@/mocks/mock'

/** Démo : ajoute une notification in-app, rédigée dans la langue du destinataire (clés `client:notify.<clé>`) */
export function pushNotification(userId: string, key: string, params: Record<string, string | number>, to?: string) {
  const lng = findUser(userId)?.language ?? 'fr'
  notifications.push({
    id: mockId('n'),
    userId,
    title: i18n.t(`client:notify.${key}.title`, { ...params, lng }),
    body: i18n.t(`client:notify.${key}.body`, { ...params, lng }),
    at: new Date().toISOString(),
    read: false,
    to,
  })
}

/** Code d'erreur métier renvoyé par l'API ou par la démo (mockError) */
export const errorCode = (error: unknown) => (error as { code?: string; response?: { data?: { code?: string } } })?.response?.data?.code ?? (error as { code?: string })?.code
