import type { IconDefinition } from '@fortawesome/fontawesome-svg-core'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useTranslation } from 'react-i18next'
import { STATUS_TONES, type StatusFamily, type Tone } from '@/domain/statuses'
import { cn } from '@/lib/cn'

const TONES: Record<Tone, string> = {
  neutral: 'bg-navy-50 text-navy-500 ring-navy-100',
  info: 'bg-sky-50 text-sky-700 ring-sky-200',
  success: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  warning: 'bg-amber-50 text-amber-700 ring-amber-200',
  danger: 'bg-red-50 text-red-700 ring-red-200',
  brand: 'bg-brand-50 text-brand-700 ring-brand-200',
  violet: 'bg-violet-50 text-violet-700 ring-violet-200',
}

const DOTS: Record<Tone, string> = {
  neutral: 'bg-navy-300',
  info: 'bg-sky-500',
  success: 'bg-emerald-500',
  warning: 'bg-amber-500',
  danger: 'bg-red-500',
  brand: 'bg-brand-500',
  violet: 'bg-violet-500',
}

/** Pastille arrondie teintée ; `icon` remplace le point coloré (ex. rôles) */
export function Badge({
  tone = 'neutral',
  children,
  className,
  dot = true,
  icon,
}: {
  tone?: Tone
  children: React.ReactNode
  className?: string
  dot?: boolean
  icon?: IconDefinition
}) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[0.8125rem] font-semibold whitespace-nowrap ring-1 ring-inset', TONES[tone], className)}>
      {icon ? <FontAwesomeIcon icon={icon} className="text-[0.8em]" /> : dot && <span aria-hidden className={cn('size-2 rounded-full', DOTS[tone])} />}
      {children}
    </span>
  )
}

/** Badge de statut normalisé : <StatusBadge family="booking" status="confirmed" /> */
export function StatusBadge<F extends StatusFamily>({
  family,
  status,
  className,
}: {
  family: F
  status: keyof (typeof STATUS_TONES)[F] & string
  className?: string
}) {
  const { t } = useTranslation('common')
  const tone = (STATUS_TONES[family] as Record<string, Tone>)[status] ?? 'neutral'
  return (
    <Badge tone={tone} className={className}>
      {t(`status.${family}.${status}`)}
    </Badge>
  )
}
