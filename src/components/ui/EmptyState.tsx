import type { IconDefinition } from '@fortawesome/fontawesome-svg-core'
import { faInbox } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'

// État vide explicite avec une action proposée (ex. « Aucune réservation — rechercher un séjour »)
export function EmptyState({
  icon = faInbox,
  title,
  description,
  action,
  className,
}: {
  icon?: IconDefinition
  title: string
  description?: ReactNode
  action?: ReactNode
  className?: string
}) {
  return (
    <div className={cn('flex flex-col items-center px-6 py-12 text-center', className)}>
      <span className="grid size-14 place-items-center rounded-2xl bg-navy-50 text-xl text-navy-400">
        <FontAwesomeIcon icon={icon} />
      </span>
      <p className="mt-4 font-semibold text-navy-700">{title}</p>
      {description && <p className="mt-1 max-w-md text-sm text-navy-400">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}
