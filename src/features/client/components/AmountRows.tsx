import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { formatAmount } from '@/lib/format'

export type AmountRow = { label: ReactNode; amount: number; tone?: 'default' | 'success' | 'danger' | 'muted'; strong?: boolean; sign?: '+' | '−' }

const TONES = { default: 'text-navy-700', success: 'text-emerald-700', danger: 'text-red-600', muted: 'text-navy-400' }

// Décompte de montants (prix du séjour, frais, total, remboursement…)
export function AmountRows({ rows, className }: { rows: AmountRow[]; className?: string }) {
  return (
    <dl className={cn('space-y-2.5 text-sm', className)}>
      {rows.map((r, i) => (
        <div key={i} className={cn('flex items-baseline justify-between gap-4', r.strong && 'border-t border-navy-100 pt-2.5')}>
          <dt className={cn(r.strong ? 'font-semibold text-navy-700' : 'text-navy-500')}>{r.label}</dt>
          <dd className={cn('text-right tabular-nums', r.strong ? 'font-display text-base font-bold' : 'font-semibold', TONES[r.tone ?? 'default'])}>
            {r.sign && `${r.sign} `}
            {formatAmount(r.amount)}
          </dd>
        </div>
      ))}
    </dl>
  )
}
