import { faEllipsis } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/cn'
import { Menu } from './Menu'

// Bouton « ⋯ » rond en fin de ligne de tableau : ouvre un menu d'actions (MenuItem)
export function RowActions({ children, className }: { children: (close: () => void) => ReactNode; className?: string }) {
  const { t } = useTranslation()
  // Le tableau défile horizontalement (overflow) : près de son bas, le menu s'ouvre vers le haut pour ne pas être rogné
  const [up, setUp] = useState(false)
  return (
    <div className={cn('inline-flex', className)}>
      <Menu
        className="min-w-48"
        up={up}
        trigger={({ toggle, open }) => (
          <button
            type="button"
            onClick={(e) => {
              const box = (e.currentTarget.closest('.overflow-x-auto') ?? document.documentElement).getBoundingClientRect()
              setUp(Math.min(box.bottom, window.innerHeight) - e.currentTarget.getBoundingClientRect().bottom < 180)
              toggle()
            }}
            aria-expanded={open}
            aria-label={t('table.actions')}
            title={t('table.actions')}
            className={cn(
              'grid size-10 place-items-center rounded-full bg-white text-navy-600 ring-1 ring-navy-100 transition-colors ring-inset hover:bg-navy-50 hover:text-navy-700',
              open && 'bg-navy-50 text-navy-700',
            )}
          >
            <FontAwesomeIcon icon={faEllipsis} />
          </button>
        )}
      >
        {children}
      </Menu>
    </div>
  )
}
