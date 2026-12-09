import axios from 'axios'
import i18n from '@/i18n'
import { API_URL } from './env'

// Client HTTP du back-end. La session est portée par un cookie sécurisé (withCredentials).
export const api = axios.create({ baseURL: API_URL, withCredentials: true })

// Transmet la langue courante au back-end (contenus FR / EN)
api.interceptors.request.use((config) => {
  config.headers['Accept-Language'] = i18n.resolvedLanguage ?? 'fr'
  return config
})

// Les erreurs de l'API ({ code, message, fields }) exposent leur code métier comme les erreurs du mode démo :
// les écrans lisent `error.code` (invalidCredentials, readOnly, notEnoughPhotos…) quel que soit le mode.
api.interceptors.response.use(undefined, (error) => {
  const data = error?.response?.data
  if (data && typeof data === 'object' && typeof data.code === 'string') {
    error.code = data.code
    error.fields = data.fields
    if (data.message) error.message = data.message
  }
  // Session expirée pendant la navigation → page de connexion (sauf l'appel /auth/me du démarrage)
  const url: string = error?.config?.url ?? ''
  if (error?.response?.status === 401 && !url.startsWith('/auth/') && !window.location.pathname.startsWith('/connexion')) {
    window.location.assign(`/connexion?redirection=${encodeURIComponent(window.location.pathname + window.location.search)}`)
  }
  return Promise.reject(error)
})

/** Liste complète d'une ressource paginée (écrans qui filtrent encore côté navigateur) — 100 lignes par page */
export async function fetchAll<T>(url: string, params: Record<string, unknown> = {}, maxPages = 20): Promise<T[]> {
  const items: T[] = []
  for (let page = 1; page <= maxPages; page++) {
    const { data } = await api.get<Paginated<T>>(url, { params: { ...params, page, pageSize: 100 } })
    items.push(...data.items)
    if (items.length >= data.total || data.items.length === 0) break
  }
  return items
}

/** Réponse paginée standard de l'API */
export type Paginated<T> = { items: T[]; total: number; page: number; pageSize: number }

/** Paramètres d'une liste paginée côté serveur : ?page=1&pageSize=20&sort=-createdAt&q=… + filtres du module (énumérations séparées par des virgules) */
export type ListParams = { page?: number; pageSize?: number; sort?: string; q?: string } & Record<string, string | number | boolean | undefined>

/** Retire les paramètres vides avant l'appel (l'API refuse les énumérations vides) */
export const cleanParams = (params: Record<string, unknown>) =>
  Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '' && v !== false))

/** Une page d'une ressource (`{ items, total, page, pageSize }`) */
export async function fetchPage<T>(url: string, params: ListParams = {}): Promise<Paginated<T>> {
  const { data } = await api.get<Paginated<T>>(url, { params: cleanParams(params) })
  return data
}
