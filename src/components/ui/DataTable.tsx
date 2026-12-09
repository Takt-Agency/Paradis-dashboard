import { faSort, faSortDown, faSortUp } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useMemo, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { cn } from '@/lib/cn'
import { EmptyState } from './EmptyState'
import { Pagination } from './Pagination'
import { Skeleton } from './Skeleton'

export type Column<T> = {
  key: string
  header: string
  cell: (row: T) => ReactNode
  /** Valeur de tri (mode client) ; colonne triable si fournie */
  sortValue?: (row: T) => string | number
  /** Clé de tri acceptée par l'API (mode serveur : ?sort=-key) ; colonne triable si fournie */
  sortKey?: string
  align?: 'left' | 'right' | 'center'
  className?: string
  /** Masquée sous ce point de rupture (mobile) */
  hideBelow?: 'sm' | 'md' | 'lg'
}

/** Tri côté serveur : 'key' (croissant) ou '-key' (décroissant) */
export type ServerSort = string | undefined

type ServerProps = {
  /** Nombre total de lignes côté serveur : active le mode serveur (pagination et tri délégués) */
  total?: number
  page?: number
  onPageChange?: (page: number) => void
  onPageSizeChange?: (pageSize: number) => void
  sort?: ServerSort
  onSortChange?: (sort: ServerSort) => void
  /** Rechargement en cours avec des lignes déjà affichées : le tableau reste visible, légèrement estompé */
  fetching?: boolean
}

type Props<T> = ServerProps & {
  rows: T[] | undefined
  columns: Column<T>[]
  rowKey: (row: T) => string
  loading?: boolean
  /** Ligne cliquable → navigation */
  rowHref?: (row: T) => string
  empty?: ReactNode
  /** Taille de page (client : par défaut 10, 0 = pas de pagination ; serveur : taille courante) */
  pageSize?: number
  className?: string
}

const HIDE = { sm: 'hidden sm:table-cell', md: 'hidden md:table-cell', lg: 'hidden lg:table-cell' }
const ALIGN = { left: 'text-left', right: 'text-right', center: 'text-center' }

// Tableau générique : tri par colonne, pagination, lignes cliquables, état vide et chargement.
// Deux modes : client (petites listes, tri et pagination en mémoire) ou serveur (`total` fourni :
// la page, la taille de page et le tri remontent à l'appelant qui interroge l'API — Paginated<T>).
export function DataTable<T>({
  rows,
  columns,
  rowKey,
  loading,
  rowHref,
  empty,
  pageSize = 10,
  className,
  total,
  page: serverPage,
  onPageChange,
  onPageSizeChange,
  sort: serverSort,
  onSortChange,
  fetching,
}: Props<T>) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const server = total !== undefined
  const [sort, setSort] = useState<{ key: string; dir: 'asc' | 'desc' } | null>(null)
  const [page, setPage] = useState(1)
  // Taille de page modifiable depuis le pied du tableau (« Afficher par »)
  const [perPageState, setPerPage] = useState(pageSize)
  const perPage = server ? pageSize : perPageState
  const perPageOptions = [...new Set([pageSize, 10, 20, 50])].filter((n) => n > 0).sort((a, b) => a - b)

  const sorted = useMemo(() => {
    if (!rows) return []
    if (server) return rows
    const col = sort && columns.find((c) => c.key === sort.key)
    if (!col?.sortValue) return rows
    const factor = sort?.dir === 'asc' ? 1 : -1
    return [...rows].sort((a, b) => {
      const va = col.sortValue!(a)
      const vb = col.sortValue!(b)
      return (va > vb ? 1 : va < vb ? -1 : 0) * factor
    })
  }, [rows, sort, columns, server])

  const count = server ? total : sorted.length
  const pageCount = perPage ? Math.max(1, Math.ceil(count / perPage)) : 1
  const current = server ? Math.min(Math.max(1, serverPage ?? 1), pageCount) : Math.min(page, pageCount)
  const visible = server || !perPage ? sorted : sorted.slice((current - 1) * perPage, current * perPage)
  const from = count ? (current - 1) * perPage + 1 : 0
  const to = server ? Math.min(from + visible.length - 1, count) : perPage ? Math.min(current * perPage, count) : count

  // Tri serveur : état « clé » (croissant) / « -clé » (décroissant) / aucun
  const serverDir = (key: string): 'asc' | 'desc' | null => (serverSort === key ? 'asc' : serverSort === `-${key}` ? 'desc' : null)
  const toggleSort = (c: Column<T>) => {
    if (server) {
      const key = c.sortKey!
      const dir = serverDir(key)
      onSortChange?.(dir === null ? key : dir === 'asc' ? `-${key}` : undefined)
      return
    }
    setSort((s) => (s?.key !== c.key ? { key: c.key, dir: 'asc' } : s.dir === 'asc' ? { key: c.key, dir: 'desc' } : null))
  }
  const sortState = (c: Column<T>): 'asc' | 'desc' | null => (server ? (c.sortKey ? serverDir(c.sortKey) : null) : sort?.key === c.key ? sort.dir : null)
  const sortable = (c: Column<T>) => (server ? Boolean(c.sortKey && onSortChange) : Boolean(c.sortValue))

  const changePage = (n: number) => (server ? onPageChange?.(n) : setPage(n))
  const changePerPage = (n: number) => {
    if (server) return onPageSizeChange?.(n)
    setPerPage(n)
    setPage(1)
  }

  const showSkeleton = loading && !(server && rows && rows.length > 0)
  if (!showSkeleton && rows && rows.length === 0) return <>{empty ?? <EmptyState title={t('states.empty')} />}</>

  return (
    <div className={className}>
      <div className={cn('overflow-x-auto transition-opacity', fetching && 'opacity-60')} aria-busy={fetching || undefined}>
        <table className="w-full text-[0.9375rem] font-medium text-navy-700">
          <thead>
            <tr className="border-y border-navy-100/60 bg-mist-blue/70 text-[0.8125rem] tracking-wide text-navy-600 uppercase">
              {columns.map((c) => {
                const dir = sortState(c)
                return (
                  <th
                    key={c.key}
                    scope="col"
                    aria-sort={dir ? (dir === 'asc' ? 'ascending' : 'descending') : undefined}
                    className={cn('px-4 py-3.5 font-semibold whitespace-nowrap first:pl-6 last:pr-6', ALIGN[c.align ?? 'left'], c.hideBelow && HIDE[c.hideBelow])}
                  >
                    {sortable(c) ? (
                      <button type="button" onClick={() => toggleSort(c)} className="inline-flex items-center gap-1.5 uppercase hover:text-navy-700">
                        {c.header}
                        <FontAwesomeIcon icon={dir ? (dir === 'asc' ? faSortUp : faSortDown) : faSort} className={cn('text-[0.7rem]', !dir && 'opacity-40')} />
                      </button>
                    ) : (
                      c.header
                    )}
                  </th>
                )
              })}
            </tr>
          </thead>
          <tbody>
            {showSkeleton
              ? Array.from({ length: 4 }, (_, i) => (
                  <tr key={i} className="border-b border-navy-50">
                    {columns.map((c) => (
                      <td key={c.key} className={cn('px-4 py-4.5 first:pl-6 last:pr-6', c.hideBelow && HIDE[c.hideBelow])}>
                        <Skeleton className="h-4 w-full max-w-40" />
                      </td>
                    ))}
                  </tr>
                ))
              : visible.map((row) => {
                  const href = rowHref?.(row)
                  return (
                    <tr
                      key={rowKey(row)}
                      onClick={href ? (e) => !(e.target as HTMLElement).closest('a,button,input,select,label') && navigate(href) : undefined}
                      className={cn('border-b border-navy-100/50 transition-colors last:border-0', href && 'cursor-pointer hover:bg-mist-blue/60')}
                    >
                      {columns.map((c) => (
                        <td key={c.key} className={cn('px-4 py-4 align-middle first:pl-6 last:pr-6', ALIGN[c.align ?? 'left'], c.hideBelow && HIDE[c.hideBelow], c.className)}>
                          {c.cell(row)}
                        </td>
                      ))}
                    </tr>
                  )
                })}
          </tbody>
        </table>
      </div>
      {perPage > 0 && !showSkeleton && count > 0 && (
        <div className="flex flex-col gap-3 border-t border-navy-100/50 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
          <span className="text-sm text-navy-500">{t('table.showing', { from, to, count })}</span>
          <div className="flex flex-wrap items-center gap-4">
            <Pagination page={current} pageCount={pageCount} onChange={changePage} alwaysShow />
            <label className="flex items-center gap-2 text-sm text-navy-500">
              {t('table.perPage')}
              <select
                value={perPage}
                onChange={(e) => changePerPage(Number(e.target.value))}
                className="select-chevron h-9 rounded-full bg-white bg-[length:0.85rem] bg-[position:right_0.75rem_center] pr-9 pl-3.5 text-sm font-semibold text-navy-700 ring-1 ring-navy-100 outline-none ring-inset focus:ring-2 focus:ring-turquoise-500"
              >
                {perPageOptions.map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>
      )}
    </div>
  )
}

/** Pied de liste paginée côté serveur, pour les listes qui ne sont pas des tableaux (cartes) */
export function ListFooter({
  total,
  page,
  pageSize,
  onPageChange,
  onPageSizeChange,
  count,
  className,
}: {
  total: number
  page: number
  pageSize: number
  onPageChange: (page: number) => void
  onPageSizeChange?: (pageSize: number) => void
  /** Lignes affichées sur la page courante */
  count: number
  className?: string
}) {
  const { t } = useTranslation()
  if (total === 0) return null
  const pageCount = Math.max(1, Math.ceil(total / pageSize))
  const current = Math.min(Math.max(1, page), pageCount)
  const from = (current - 1) * pageSize + 1
  const to = Math.min(from + count - 1, total)
  return (
    <div className={cn('flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between', className)}>
      <span className="text-sm text-navy-500">{t('table.showing', { from, to, count: total })}</span>
      <div className="flex flex-wrap items-center gap-4">
        <Pagination page={current} pageCount={pageCount} onChange={onPageChange} alwaysShow />
        {onPageSizeChange && (
          <label className="flex items-center gap-2 text-sm text-navy-500">
            {t('table.perPage')}
            <select
              value={pageSize}
              onChange={(e) => onPageSizeChange(Number(e.target.value))}
              className="select-chevron h-9 rounded-full bg-white bg-[length:0.85rem] bg-[position:right_0.75rem_center] pr-9 pl-3.5 text-sm font-semibold text-navy-700 ring-1 ring-navy-100 outline-none ring-inset focus:ring-2 focus:ring-turquoise-500"
            >
              {[...new Set([pageSize, 10, 20, 50])].sort((a, b) => a - b).map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
    </div>
  )
}
