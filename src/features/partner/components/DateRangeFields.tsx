import { useTranslation } from 'react-i18next'
import { TextField } from '@/components/forms/inputs'
import { cn } from '@/lib/cn'
import type { DateRange } from '../types'

// Deux champs « du / au » (jours locaux yyyy-MM-dd) : relevés, période personnalisée du tableau de bord
export function DateRangeFields({ value, onChange, error, disabled, className }: { value: DateRange; onChange: (range: DateRange) => void; error?: string; disabled?: boolean; className?: string }) {
  const { t } = useTranslation('partner')
  return (
    <div className={cn('grid grid-cols-2 gap-3', className)}>
      <TextField label={t('common:period.from')} type="date" value={value.from} max={value.to || undefined} onChange={(e) => onChange({ ...value, from: e.target.value })} disabled={disabled} required />
      <TextField label={t('common:period.to')} type="date" value={value.to} min={value.from || undefined} onChange={(e) => onChange({ ...value, to: e.target.value })} disabled={disabled} error={error} required />
    </div>
  )
}
