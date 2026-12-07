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

/** Réponse paginée standard de l'API */
export type Paginated<T> = { items: T[]; total: number; page: number; pageSize: number }
