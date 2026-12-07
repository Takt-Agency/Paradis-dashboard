import { differenceInMinutes, parseISO } from 'date-fns'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/cn'

/** Découpe une durée en jours / heures / minutes */
export function splitDuration(target: string | Date, now: Date) {
  const total = Math.max(0, differenceInMinutes(typeof target === 'string' ? parseISO(target) : target, now))
  return { days: Math.floor(total / 1440), hours: Math.floor((total % 1440) / 60), minutes: total % 60, past: total <= 0 }
}

// Compte à rebours (avant l'arrivée, avant la fin de l'annulation gratuite…)
export function Countdown({ target, now, variant = 'inline', className }: { target: string | Date; now: Date; variant?: 'inline' | 'blocks'; className?: string }) {
  const { t } = useTranslation('client')
  const d = splitDuration(target, now)
  const text = d.past ? t('countdown.past') : t('countdown.inline', d)

  if (variant === 'inline') {
    return (
      <span role="timer" aria-live="off" className={className}>
        {text}
      </span>
    )
  }
  const parts = [
    { value: d.days, label: t('countdown.days', { count: d.days }) },
    { value: d.hours, label: t('countdown.hours', { count: d.hours }) },
    { value: d.minutes, label: t('countdown.minutes', { count: d.minutes }) },
  ]
  return (
    <div role="timer" aria-label={text} className={cn('flex gap-2', className)}>
      {parts.map((p) => (
        <div key={p.label} aria-hidden className="min-w-16 rounded-2xl bg-white/15 px-3 py-2 text-center backdrop-blur">
          <p className="font-display text-2xl leading-none font-bold tabular-nums">{String(p.value).padStart(2, '0')}</p>
          <p className="mt-1 text-[0.6875rem] font-medium tracking-wide uppercase opacity-80">{p.label}</p>
        </div>
      ))}
    </div>
  )
}
