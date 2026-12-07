import { faFileCsv, faRotateLeft } from '@fortawesome/free-solid-svg-icons'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/Button'
import { cn } from '@/lib/cn'

// Barre de filtres au-dessus d'un DataTable (dans la Card de la liste) : recherche, selects, actions à droite
export function ListToolbar({
  children,
  actions,
  activeCount = 0,
  onReset,
  className,
}: {
  children: ReactNode
  actions?: ReactNode
  /** Nombre de filtres actifs : affiche « Réinitialiser » si > 0 */
  activeCount?: number
  onReset?: () => void
  className?: string
}) {
  const { t } = useTranslation()
  return (
    <div className={cn('flex flex-col gap-3 border-b border-navy-50 p-4 sm:px-5 lg:flex-row lg:items-center', className)}>
      <div className="flex flex-1 flex-wrap items-center gap-2 [&>*:first-child]:min-w-56 [&>*:first-child]:flex-1 lg:[&>*:first-child]:max-w-sm">
        {children}
        {activeCount > 0 && onReset && (
          <Button variant="ghost" size="sm" icon={faRotateLeft} onClick={onReset}>
            {t('actions.reset')}
          </Button>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

/** Bouton d'export CSV */
export function ExportButton({ onExport, label }: { onExport: () => void; label?: string }) {
  const { t } = useTranslation()
  return (
    <Button variant="outline" size="sm" icon={faFileCsv} onClick={onExport}>
      {label ?? t('actions.export')}
    </Button>
  )
}
