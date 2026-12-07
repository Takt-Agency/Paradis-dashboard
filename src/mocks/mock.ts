import { USE_MOCKS } from '@/lib/env'

export { USE_MOCKS }

/** Simule un appel réseau : renvoie une copie des données après un court délai */
export function mockResponse<T>(data: T, delay = 350): Promise<T> {
  return new Promise((resolve) => setTimeout(() => resolve(structuredClone(data)), delay))
}

/** Simule une erreur métier de l'API (code lisible côté écran) */
export function mockError(code: string, delay = 350): Promise<never> {
  return new Promise((_, reject) => setTimeout(() => reject(Object.assign(new Error(code), { code })), delay))
}

/** Pagination côté mock, même forme que l'API */
export function paginate<T>(items: T[], page = 1, pageSize = 10) {
  const start = (page - 1) * pageSize
  return { items: items.slice(start, start + pageSize), total: items.length, page, pageSize }
}

/** Date ISO décalée de N jours (et heures) par rapport à maintenant : données de démo toujours « fraîches » */
export function daysFromNow(days: number, hours = 0) {
  const d = new Date()
  d.setDate(d.getDate() + days)
  d.setHours(d.getHours() + hours, 0, 0, 0)
  return d.toISOString()
}

let seq = 1000
/** Identifiant unique pour les objets créés en mode démo */
export const mockId = (prefix: string) => `${prefix}-${++seq}`
