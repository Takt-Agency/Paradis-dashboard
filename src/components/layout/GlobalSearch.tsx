import { faMagnifyingGlass } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { useCurrentUser } from '@/auth/AuthProvider'
import { useDismiss } from '@/hooks/useDismiss'
import { cn } from '@/lib/cn'
import { matches } from '@/lib/text'
import type { NavSection } from './nav'

// Recherche rapide dans les écrans de l'espace (Ctrl+K / ⌘K) : n'affiche que les écrans autorisés
export function GlobalSearch({ nav, namespace, className }: { nav: NavSection[]; namespace: string; className?: string }) {
  const { t } = useTranslation(namespace)
  const user = useCurrentUser()
  const navigate = useNavigate()
  const listId = useId()
  const rootRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  useDismiss(rootRef, open, () => setOpen(false))

  const entries = useMemo(
    () =>
      nav.flatMap((section) =>
        section.items
          .filter((item) => !item.visible || item.visible(user))
          .map((item) => ({ ...item, text: t(item.label), section: section.title ? t(section.title) : undefined })),
      ),
    [nav, user, t],
  )
  const results = entries.filter((e) => matches(query, e.text, e.section)).slice(0, 8)

  // Raccourci clavier global
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        inputRef.current?.focus()
        setOpen(true)
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  const go = (to: string) => {
    navigate(to)
    setQuery('')
    setOpen(false)
    inputRef.current?.blur()
  }

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setOpen(true)
      setActive((i) => Math.min(i + 1, results.length - 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActive((i) => Math.max(i - 1, 0))
    } else if (e.key === 'Enter' && results[active]) {
      e.preventDefault()
      go(results[active].to)
    } else if (e.key === 'Escape') {
      setOpen(false)
    }
  }

  return (
    <div ref={rootRef} className={cn('relative', className)}>
      <div className="flex h-12 items-center gap-3 rounded-full bg-navy-50/70 px-5 ring-1 ring-navy-100/40 transition-shadow focus-within:bg-white focus-within:ring-2 focus-within:ring-turquoise-500">
        <FontAwesomeIcon icon={faMagnifyingGlass} className="text-navy-400" />
        <input
          ref={inputRef}
          type="search"
          role="combobox"
          aria-expanded={open && results.length > 0}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-label={t('common:app.search')}
          placeholder={t('common:app.search')}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setActive(0)
            setOpen(true)
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
          className="h-full min-w-0 flex-1 bg-transparent text-[0.9375rem] text-navy-700 outline-none placeholder:text-navy-300 [&::-webkit-search-cancel-button]:hidden"
        />
        <kbd className="hidden rounded-md bg-navy-50 px-1.5 py-0.5 font-sans text-[0.6875rem] font-semibold text-navy-400 xl:inline">Ctrl K</kbd>
      </div>
      {open && (
        <ul id={listId} role="listbox" className="absolute inset-x-0 top-full z-40 mt-2 max-h-96 overflow-y-auto rounded-2xl bg-white p-1.5 shadow-xl ring-1 shadow-navy-700/10 ring-navy-100">
          {results.length === 0 ? (
            <li className="px-4 py-6 text-center text-sm text-navy-400">{t('common:app.searchEmpty')}</li>
          ) : (
            results.map((r, i) => (
              <li key={r.to} role="option" aria-selected={i === active}>
                <button
                  type="button"
                  onMouseEnter={() => setActive(i)}
                  onClick={() => go(r.to)}
                  className={cn('flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left', i === active ? 'bg-navy-50' : 'hover:bg-navy-50')}
                >
                  <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-navy-50 text-navy-600">
                    <FontAwesomeIcon icon={r.icon} />
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold text-navy-700">{r.text}</span>
                    {r.section && <span className="block truncate text-xs text-navy-400">{r.section}</span>}
                  </span>
                </button>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  )
}
