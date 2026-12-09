import { useCallback, useMemo, useRef } from 'react'
import { useSearchParams } from 'react-router-dom'
import type { ListParams } from '@/lib/api'
import { useDebouncedValue } from './useDebouncedValue'

export type SortValue = `-${string}` | string | undefined

type Options<K extends string> = {
  /** Filtres du module et leur valeur par défaut (vide = « tous ») ; conservés dans l'URL */
  filters?: Record<K, string>
  /** Taille de page par défaut (20) */
  pageSize?: number
  /** Tri par défaut, forme API : 'key' ou '-key' */
  sort?: string
  /** Délai de la recherche avant l'appel API (300 ms) */
  searchDelay?: number
}

const RESERVED = ['page', 'pageSize', 'sort', 'q'] as const

/**
 * Pagination, tri, recherche et filtres d'une liste conservés dans l'URL (?page=2&pageSize=50&sort=-createdAt&q=…&status=…).
 * Tout changement de filtre, de recherche, de tri ou de taille de page revient à la première page.
 * `params` est prêt pour l'API (recherche retardée de 300 ms, valeurs vides retirées).
 */
export function useListParams<K extends string = never>(options: Options<K> = {}) {
  const [searchParams, setSearchParams] = useSearchParams()
  const defaultsRef = useRef(options.filters ?? ({} as Record<K, string>))
  const defaultPageSize = options.pageSize ?? 20
  const defaultSort = options.sort
  const keys = Object.keys(defaultsRef.current) as K[]

  const page = Math.max(1, Number(searchParams.get('page')) || 1)
  const pageSize = Math.min(100, Math.max(1, Number(searchParams.get('pageSize')) || defaultPageSize))
  const sort = searchParams.get('sort') ?? defaultSort
  const q = searchParams.get('q') ?? ''
  const filters = useMemo(
    () => Object.fromEntries(keys.map((k) => [k, searchParams.get(k) ?? defaultsRef.current[k]])) as Record<K, string>,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [searchParams, keys.join(',')],
  )

  const update = useCallback(
    (patch: Record<string, string | number | undefined>, resetPage = true) =>
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev)
          for (const [key, value] of Object.entries(patch)) {
            const isDefault =
              value === undefined ||
              value === '' ||
              (key === 'page' && value === 1) ||
              (key === 'pageSize' && value === defaultPageSize) ||
              (key === 'sort' && value === defaultSort) ||
              (key in defaultsRef.current && value === defaultsRef.current[key as K])
            if (isDefault) next.delete(key)
            else next.set(key, String(value))
          }
          if (resetPage) next.delete('page')
          return next
        },
        { replace: true },
      ),
    [setSearchParams, defaultPageSize, defaultSort],
  )

  const setPage = useCallback((n: number) => update({ page: n }, false), [update])
  const setPageSize = useCallback((n: number) => update({ pageSize: n }), [update])
  const setSort = useCallback((s: SortValue) => update({ sort: s }), [update])
  const setQ = useCallback((value: string) => update({ q: value }), [update])
  const setFilter = useCallback((key: K, value: string) => update({ [key]: value }), [update])
  /** Plusieurs clés en une seule mise à jour de l'URL (filtres, et au besoin `q` / `sort`) : React Router ne cumule pas deux setSearchParams du même événement */
  const setFilters = useCallback((patch: Partial<Record<K | 'q' | 'sort', string | undefined>>) => update(patch), [update])
  const reset = useCallback(() => update(Object.fromEntries([...RESERVED, ...keys].map((k) => [k, undefined]))), [update, keys.join(',')])

  const debouncedQ = useDebouncedValue(q, options.searchDelay ?? 300)
  const activeCount = keys.filter((k) => filters[k] !== defaultsRef.current[k]).length + (q ? 1 : 0)

  const params = useMemo<ListParams>(() => {
    const out: ListParams = { page, pageSize, sort, q: debouncedQ.trim() || undefined }
    // Les filtres non vides sont envoyés même s'ils valent leur défaut (ex. onglet « à venir »)
    for (const k of keys) if (filters[k]) out[k] = filters[k]
    return out
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, pageSize, sort, debouncedQ, filters])

  return { page, pageSize, sort, q, filters, params, activeCount, setPage, setPageSize, setSort, setQ, setFilter, setFilters, reset }
}

export type ListState<K extends string = never> = ReturnType<typeof useListParams<K>>
