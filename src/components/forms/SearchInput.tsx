import { faMagnifyingGlass, faXmark } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/cn'

// Recherche plein texte des listes
export function SearchInput({ value, onChange, placeholder, className }: { value: string; onChange: (v: string) => void; placeholder?: string; className?: string }) {
  const { t } = useTranslation()
  return (
    <div className={cn('flex h-11 items-center gap-2.5 rounded-full bg-white px-4.5 shadow-card ring-1 ring-navy-100/60 ring-inset focus-within:ring-2 focus-within:ring-turquoise-500', className)}>
      <FontAwesomeIcon icon={faMagnifyingGlass} className="text-sm text-navy-300" />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder ?? t('actions.search')}
        aria-label={placeholder ?? t('actions.search')}
        className="h-full min-w-0 flex-1 bg-transparent text-sm text-navy-700 outline-none placeholder:text-navy-300 [&::-webkit-search-cancel-button]:hidden"
      />
      {value && (
        <button type="button" onClick={() => onChange('')} aria-label={t('actions.reset')} className="text-navy-300 hover:text-navy-600">
          <FontAwesomeIcon icon={faXmark} />
        </button>
      )}
    </div>
  )
}
