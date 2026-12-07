import type { IconDefinition } from '@fortawesome/fontawesome-svg-core'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import type { HTMLAttributes, ReactNode } from 'react'
import { cn } from '@/lib/cn'

// Carte blanche à grands arrondis et ombre douce
export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('min-w-0 rounded-3xl bg-white shadow-card ring-1 ring-navy-100/40', className)} {...props} />
}

/** En-tête de carte : pictogramme (carré navy), titre, sous-titre et action à droite (ex. « Tout voir ») */
export function CardHeader({
  title,
  subtitle,
  action,
  icon,
  className,
}: {
  title: ReactNode
  subtitle?: ReactNode
  action?: ReactNode
  icon?: IconDefinition
  className?: string
}) {
  return (
    <div className={cn('flex flex-wrap items-start justify-between gap-x-4 gap-y-3 px-5 pt-5 sm:px-6 sm:pt-6', className)}>
      <div className="flex min-w-0 items-center gap-4">
        {icon && (
          <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-navy-700 text-lg text-white shadow-md shadow-navy-700/25">
            <FontAwesomeIcon icon={icon} />
          </span>
        )}
        <div className="min-w-0">
          <h2 className="font-display text-lg font-bold text-navy-700 sm:text-xl">{title}</h2>
          {subtitle && <p className="mt-0.5 text-sm text-navy-400">{subtitle}</p>}
        </div>
      </div>
      {action}
    </div>
  )
}

export function CardBody({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('p-5 sm:p-6', className)} {...props} />
}
