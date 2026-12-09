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
  /** Valeur de tri ; colonne triable si fournie */
  sortValue?: (row: T) => string | number
  align?: 'left' | 'right' | 'center'
  className?: string
  /** Masquée sous ce point de rupture (mobile) */
  hideBelow?: 'sm' | 'md' | 'lg'
}

type Props<T> = {
  rows: T[] | undefined
  columns: Column<T>[]
  rowKey: (row: T) => string
  loading?: boolean
  /** Ligne cliquable → navigation */
  rowHref?: (row: T) => string
  empty?: ReactNode
  /** Pagination côté client (par défaut 10) ; 0 = pas de pagination */
  pageSize?: number
  className?: string
}

const HIDE = { sm: 'hidden sm:table-cell', md: 'hidden md:table-cell', lg: 'hidden lg:table-cell' }
const ALIGN = { left: 'text-left', right: 'text-right', center: 'text-center' }

// Tableau générique : tri par colonne, pagination, lignes cliquables, état vide et chargement.
// Pour de grands volumes, passer à la pagination serveur (Paginated<T> de l'API).
export function DataTable<T>({ rows, columns, rowKey, loading, rowHref, empty, pageSize = 10, className }: Props<T>) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [sort, setSort] = useState<{ key: string; dir: 'asc' | 'desc' } | null>(null)
  const [page, setPage] = useState(1)
  // Taille de page modifiable depuis le pied du tableau (« Afficher par »)
  const [perPage, setPerPage] = useState(pageSize)
  const perPageOptions = [...new Set([pageSize, 10, 20, 50])].filter((n) => n > 0).sort((a, b) => a - b)

  const sorted = useMemo(() => {
    if (!rows) return []
    const col = sort && columns.find((c) => c.key === sort.key)
    if (!col?.sortValue) return rows
    const factor = sort?.dir === 'asc' ? 1 : -1
    return [...rows].sort((a, b) => {
      const va = col.sortValue!(a)
      const vb = col.sortValue!(b)
      return (va > vb ? 1 : va < vb ? -1 : 0) * factor
    })
  }, [rows, sort, columns])

  const pageCount = perPage ? Math.max(1, Math.ceil(sorted.length / perPage)) : 1
  const current = Math.min(page, pageCount)
  const visible = perPage ? sorted.slice((current - 1) * perPage, current * perPage) : sorted
  const from = sorted.length ? (current - 1) * perPage + 1 : 0
  const to = perPage ? Math.min(current * perPage, sorted.length) : sorted.length

  const toggleSort = (key: string) =>
    setSort((s) => (s?.key !== key ? { key, dir: 'asc' } : s.dir === 'asc' ? { key, dir: 'desc' } : null))

  if (!loading && rows && rows.length === 0) return <>{empty ?? <EmptyState title={t('states.empty')} />}</>

  return (
    <div className={className}>
      <div className="overflow-x-auto">
        <table className="w-full text-[0.9375rem] font-medium text-navy-700">
          <thead>
            <tr className="border-y border-navy-100/60 bg-mist-blue/70 text-[0.8125rem] tracking-wide text-navy-600 uppercase">
              {columns.map((c) => {
                const active = sort?.key === c.key
                return (
                  <th
                    key={c.key}
                    scope="col"
                    aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : undefined}
                    className={cn('px-4 py-3.5 font-semibold whitespace-nowrap first:pl-6 last:pr-6', ALIGN[c.align ?? 'left'], c.hideBelow && HIDE[c.hideBelow])}
                  >
                    {c.sortValue ? (
                      <button type="button" onClick={() => toggleSort(c.key)} className="inline-flex items-center gap-1.5 uppercase hover:text-navy-700">
                        {c.header}
                        <FontAwesomeIcon icon={active ? (sort.dir === 'asc' ? faSortUp : faSortDown) : faSort} className={cn('text-[0.7rem]', !active && 'opacity-40')} />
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
            {loading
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
      {perPage > 0 && !loading && sorted.length > 0 && (
        <div className="flex flex-col gap-3 border-t border-navy-100/50 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
          <span className="text-sm text-navy-500">{t('table.showing', { from, to, count: sorted.length })}</span>
          <div className="flex flex-wrap items-center gap-4">
            <Pagination page={current} pageCount={pageCount} onChange={setPage} alwaysShow />
            <label className="flex items-center gap-2 text-sm text-navy-500">
              {t('table.perPage')}
              <select
                value={perPage}
                onChange={(e) => {
                  setPerPage(Number(e.target.value))
                  setPage(1)
                }}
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
