import { cn } from '@/lib/cn'

// Jauge (billets vendus / capacité, compteur d'annulations…)
export function ProgressBar({ value, max, tone = 'navy', className, label }: { value: number; max: number; tone?: 'navy' | 'brand' | 'warning' | 'danger' | 'success'; className?: string; label?: string }) {
  const ratio = max > 0 ? Math.min(1, value / max) : 0
  const colors = { navy: 'bg-navy-600', brand: 'bg-brand-500', warning: 'bg-amber-500', danger: 'bg-red-500', success: 'bg-emerald-500' }
  return (
    <div role="progressbar" aria-valuemin={0} aria-valuemax={max} aria-valuenow={value} aria-label={label} className={cn('h-2 w-full overflow-hidden rounded-full bg-navy-50', className)}>
      <div className={cn('h-full rounded-full transition-[width] duration-500', colors[tone])} style={{ width: `${ratio * 100}%` }} />
    </div>
  )
}
