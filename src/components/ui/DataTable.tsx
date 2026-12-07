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

  const pageCount = pageSize ? Math.max(1, Math.ceil(sorted.length / pageSize)) : 1
  const current = Math.min(page, pageCount)
  const visible = pageSize ? sorted.slice((current - 1) * pageSize, current * pageSize) : sorted

  const toggleSort = (key: string) =>
    setSort((s) => (s?.key !== key ? { key, dir: 'asc' } : s.dir === 'asc' ? { key, dir: 'desc' } : null))

  if (!loading && rows && rows.length === 0) return <>{empty ?? <EmptyState title={t('states.empty')} />}</>

  return (
    <div className={className}>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-navy-100 text-xs tracking-wide text-navy-400 uppercase">
              {columns.map((c) => {
                const active = sort?.key === c.key
                return (
                  <th
                    key={c.key}
                    scope="col"
                    aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : undefined}
                    className={cn('px-4 py-3 font-semibold whitespace-nowrap first:pl-5 last:pr-5', ALIGN[c.align ?? 'left'], c.hideBelow && HIDE[c.hideBelow])}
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
                      <td key={c.key} className={cn('px-4 py-4 first:pl-5 last:pr-5', c.hideBelow && HIDE[c.hideBelow])}>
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
                      className={cn('border-b border-navy-50 last:border-0', href && 'cursor-pointer hover:bg-mist-blue/60')}
                    >
                      {columns.map((c) => (
                        <td key={c.key} className={cn('px-4 py-3.5 align-middle first:pl-5 last:pr-5', ALIGN[c.align ?? 'left'], c.hideBelow && HIDE[c.hideBelow], c.className)}>
                          {c.cell(row)}
                        </td>
                      ))}
                    </tr>
                  )
                })}
          </tbody>
        </table>
      </div>
      {pageSize > 0 && !loading && sorted.length > pageSize && (
        <div className="flex items-center justify-between gap-4 border-t border-navy-50 px-5 py-3">
          <span className="text-xs text-navy-400">{t('table.rows', { count: sorted.length })}</span>
          <Pagination page={current} pageCount={pageCount} onChange={setPage} />
        </div>
      )}
    </div>
  )
}
