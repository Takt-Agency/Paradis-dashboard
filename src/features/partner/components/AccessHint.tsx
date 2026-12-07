import { faLock } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { cn } from '@/lib/cn'

// Explique pourquoi une action est désactivée (compte bloqué ou en attente)
export function AccessHint({ children, className }: { children?: string; className?: string }) {
  if (!children) return null
  return (
    <p className={cn('flex items-center gap-1.5 text-xs text-navy-400', className)}>
      <FontAwesomeIcon icon={faLock} className="text-[0.65rem]" />
      {children}
    </p>
  )
}
