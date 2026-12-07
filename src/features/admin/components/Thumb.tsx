import { faImage } from '@fortawesome/free-regular-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'

// Vignette d'une fiche (établissement, événement, bien) avec repli si pas d'image
export function Thumb({ src, className }: { src?: string; className?: string }) {
  return src ? (
    <img src={src} alt="" loading="lazy" className={cn('size-12 shrink-0 rounded-xl bg-navy-50 object-cover', className)} />
  ) : (
    <span aria-hidden className={cn('grid size-12 shrink-0 place-items-center rounded-xl bg-navy-50 text-navy-300', className)}>
      <FontAwesomeIcon icon={faImage} />
    </span>
  )
}

/** Cellule « vignette + titre + sous-titre » des tableaux */
export function ThumbCell({ src, title, subtitle }: { src?: string; title: ReactNode; subtitle?: ReactNode }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <Thumb src={src} className="size-10" />
      <div className="min-w-0">
        <p className="truncate font-semibold text-navy-700">{title}</p>
        {subtitle && <p className="truncate text-xs text-navy-400">{subtitle}</p>}
      </div>
    </div>
  )
}

/** Cellule « titre + sous-titre » sans image */
export function TextCell({ title, subtitle }: { title: ReactNode; subtitle?: ReactNode }) {
  return (
    <div className="min-w-0">
      <p className="truncate font-semibold text-navy-700">{title}</p>
      {subtitle && <p className="truncate text-xs text-navy-400">{subtitle}</p>}
    </div>
  )
}
