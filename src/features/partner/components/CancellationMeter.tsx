import { useTranslation } from 'react-i18next'
import { ProgressBar } from '@/components/ui/ProgressBar'
import { cn } from '@/lib/cn'

/** Niveau du compteur : orange dès l'avant-dernière annulation tolérée, rouge si bloqué */
export function cancellationTone(count: number, tolerance: number, blocked: boolean) {
  if (blocked || count > tolerance) return 'danger' as const
  if (count >= tolerance - 1 && count > 0) return 'warning' as const
  return 'success' as const
}

const TEXT = { success: 'text-emerald-700', warning: 'text-amber-700', danger: 'text-red-700' }
const DOT = { success: 'bg-emerald-500', warning: 'bg-amber-500', danger: 'bg-red-500' }

// Compteur d'annulations sur 12 mois glissants (CDC §10.5)
export function CancellationMeter({ count, tolerance, blocked, className }: { count: number; tolerance: number; blocked: boolean; className?: string }) {
  const { t } = useTranslation('partner')
  const tone = cancellationTone(count, tolerance, blocked)
  return (
    <div className={className}>
      <p className={cn('font-display text-2xl font-bold', TEXT[tone])}>{t('cancellations.counter', { count, tolerance })}</p>
      <div className="mt-3 flex items-center gap-1.5" aria-hidden>
        {Array.from({ length: tolerance + 1 }, (_, i) => (
          <span key={i} className={cn('h-2 flex-1 rounded-full', i < count ? DOT[tone] : 'bg-navy-50', i === tolerance && 'ring-1 ring-red-200 ring-inset')} />
        ))}
      </div>
      <ProgressBar value={count} max={tolerance + 1} tone={tone} label={t('cancellations.counter', { count, tolerance })} className="sr-only" />
      <p className="mt-2 text-xs text-navy-400">
        {blocked || count > tolerance ? t('cancellations.blockedHint') : t('cancellations.remaining', { count: Math.max(0, tolerance - count) })}
      </p>
    </div>
  )
}
