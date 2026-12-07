import type { IconDefinition } from '@fortawesome/fontawesome-svg-core'
import { faCircleCheck, faCircleExclamation, faCircleInfo, faTriangleExclamation } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'

type Tone = 'info' | 'success' | 'warning' | 'danger'

const STYLES: Record<Tone, { box: string; icon: IconDefinition; iconColor: string }> = {
  info: { box: 'bg-sky-50 ring-sky-200 text-sky-900', icon: faCircleInfo, iconColor: 'text-sky-600' },
  success: { box: 'bg-emerald-50 ring-emerald-200 text-emerald-900', icon: faCircleCheck, iconColor: 'text-emerald-600' },
  warning: { box: 'bg-amber-50 ring-amber-200 text-amber-900', icon: faTriangleExclamation, iconColor: 'text-amber-600' },
  danger: { box: 'bg-red-50 ring-red-200 text-red-900', icon: faCircleExclamation, iconColor: 'text-red-600' },
}

// Bandeau d'information (compte en attente, bloqué, règle d'annulation…)
export function Alert({ tone = 'info', title, children, action, className }: { tone?: Tone; title?: ReactNode; children?: ReactNode; action?: ReactNode; className?: string }) {
  const s = STYLES[tone]
  return (
    <div role={tone === 'danger' ? 'alert' : 'status'} className={cn('flex gap-3 rounded-2xl p-4 ring-1 ring-inset', s.box, className)}>
      <FontAwesomeIcon icon={s.icon} className={cn('mt-0.5 shrink-0', s.iconColor)} />
      <div className="min-w-0 flex-1 text-sm">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div className={cn(title && 'mt-1', 'opacity-90')}>{children}</div>}
      </div>
      {action && <div className="shrink-0 self-center">{action}</div>}
    </div>
  )
}
