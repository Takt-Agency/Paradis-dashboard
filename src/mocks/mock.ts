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

/** Simule une erreur métier portant des champs (`error.fields`, comme un 409 `datesBooked` ou un 422 `validation` de l'API) */
export function mockFieldsError(code: string, fields: Record<string, string>, delay = 350): Promise<never> {
  return new Promise((_, reject) => setTimeout(() => reject(Object.assign(new Error(code), { code, fields })), delay))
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

/** Paramètres de liste acceptés par les mocks (même forme que l'API) */
export type MockListParams = { page?: number; pageSize?: number; sort?: string; q?: string } & Record<string, unknown>

type MockPageOptions<T> = {
  /** Champs texte où chercher `q` (insensible aux accents) */
  search?: (item: T) => (string | undefined)[]
  /** Valeur de tri par clé de l'API (?sort=-createdAt → sorters.createdAt) */
  sorters?: Record<string, (item: T) => string | number>
  /** Tri par défaut, forme API ('-createdAt') */
  defaultSort?: string
}

const normalize = (value: string) => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim()

/** `?status=a,b` → ['a', 'b'] ; valeur vide → undefined */
export const csvValues = (value: unknown): string[] | undefined => {
  if (value === undefined || value === null || value === '') return undefined
  return String(value).split(',').filter(Boolean)
}

/** Le champ de la ligne fait-il partie du filtre `?status=a,b` ? (filtre vide = tout) */
export const inFilter = (value: unknown, field: string | undefined) => {
  const list = csvValues(value)
  return !list || (field !== undefined && list.includes(field))
}

/**
 * Recherche, tri et pagination en mémoire d'une liste de démo, avec les mêmes paramètres que l'API.
 * Les filtres du module sont appliqués par l'appelant avant (`items.filter(...)`).
 */
export function mockPage<T>(items: T[], params: MockListParams, options: MockPageOptions<T> = {}, delay = 250) {
  const q = typeof params.q === 'string' ? normalize(params.q) : ''
  let list = q && options.search ? items.filter((item) => options.search!(item).some((f) => f && normalize(f).includes(q))) : [...items]
  const sort = (typeof params.sort === 'string' && params.sort) || options.defaultSort
  if (sort && options.sorters) {
    const key = sort.replace(/^[-+]/, '')
    const factor = sort.startsWith('-') ? -1 : 1
    const get = options.sorters[key]
    if (get) list = list.toSorted((a, b) => (get(a) > get(b) ? 1 : get(a) < get(b) ? -1 : 0) * factor)
  }
  const page = Math.max(1, Number(params.page) || 1)
  const pageSize = Math.max(1, Number(params.pageSize) || 20)
  return mockResponse(paginate(list, page, pageSize), delay)
}
