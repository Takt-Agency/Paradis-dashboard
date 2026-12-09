import { faCalendar } from '@fortawesome/free-regular-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useTranslation } from 'react-i18next'
import { inputClass } from '@/components/forms/Field'
import { cn } from '@/lib/cn'
import type { StatsPeriod } from '../../types'
import { PERIODS } from './PeriodSelect'

export type PickerValue = { period: StatsPeriod | 'custom'; from: string; to: string }

/** Plage par défaut proposée quand on passe en « Personnalisée » : les 30 derniers jours */
export function defaultCustomRange(): { from: string; to: string } {
  const to = new Date()
  const from = new Date()
  from.setDate(to.getDate() - 29)
  return { from: from.toLocaleDateString('en-CA'), to: to.toLocaleDateString('en-CA') }
}

// Sélecteur de période du tableau de bord : préréglages en pilules + plage personnalisée (deux dates).
// Même rendu que PeriodSelect (groupe radio), étendu d'un choix « Personnalisée » qui révèle les dates.
export function DashboardPeriodPicker({ value, onChange, error }: { value: PickerValue; onChange: (next: PickerValue) => void; error?: string }) {
  const { t } = useTranslation()
  const options: (StatsPeriod | 'custom')[] = [...PERIODS, 'custom']
  const select = (p: StatsPeriod | 'custom') => {
    if (p === 'custom') onChange({ period: 'custom', ...(value.from && value.to ? { from: value.from, to: value.to } : defaultCustomRange()) })
    else onChange({ period: p, from: '', to: '' })
  }

  return (
    <div className="flex flex-col items-end gap-2">
      <div
        role="radiogroup"
        aria-label={t('period.label')}
        className="no-scrollbar flex max-w-full items-center gap-1 overflow-x-auto rounded-full bg-white p-1.5 shadow-card ring-1 ring-navy-100/50"
      >
        <FontAwesomeIcon icon={faCalendar} aria-hidden className="mx-2.5 shrink-0 text-navy-400" />
        {options.map((p) => {
          const active = value.period === p
          return (
            <button
              key={p}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => select(p)}
              className={cn(
                'relative h-10 rounded-full px-4 text-sm font-semibold whitespace-nowrap transition-colors',
                active ? 'bg-gradient-to-r from-brand-500 to-brand-400 text-white shadow-pill' : 'text-navy-600 hover:bg-navy-50 hover:text-navy-700',
              )}
            >
              {t(`period.${p}`)}
            </button>
          )
        })}
      </div>
      {value.period === 'custom' && (
        <div className="flex flex-wrap items-center justify-end gap-2 text-sm text-navy-500">
          <label className="flex items-center gap-2">
            {t('period.from')}
            <input
              type="date"
              value={value.from}
              max={value.to || undefined}
              onChange={(e) => onChange({ ...value, from: e.target.value })}
              className={cn(inputClass, 'h-10 w-auto px-3 text-sm')}
              aria-invalid={Boolean(error)}
            />
          </label>
          <label className="flex items-center gap-2">
            {t('period.to')}
            <input
              type="date"
              value={value.to}
              min={value.from || undefined}
              onChange={(e) => onChange({ ...value, to: e.target.value })}
              className={cn(inputClass, 'h-10 w-auto px-3 text-sm')}
              aria-invalid={Boolean(error)}
            />
          </label>
          {error && <p className="w-full text-right text-xs text-red-600">{error}</p>}
        </div>
      )}
    </div>
  )
}
