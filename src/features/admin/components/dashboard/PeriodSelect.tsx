import { faCalendar } from '@fortawesome/free-regular-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/cn'
import type { StatsPeriod } from '../../types'

export const PERIODS: StatsPeriod[] = ['today', '7d', '30d', '90d', '12m']

// Sélecteur de période en pilule (groupe radio accessible) : actif en navy souligné de corail
export function PeriodSelect({ value, onChange }: { value: StatsPeriod; onChange: (p: StatsPeriod) => void }) {
  const { t } = useTranslation()
  return (
    <div
      role="radiogroup"
      aria-label={t('period.label')}
      className="no-scrollbar flex max-w-full items-center gap-1 overflow-x-auto rounded-full bg-white p-1.5 shadow-card ring-1 ring-navy-100/50"
    >
      <FontAwesomeIcon icon={faCalendar} aria-hidden className="mx-2.5 shrink-0 text-navy-400" />
      {PERIODS.map((p) => {
        const active = value === p
        return (
          <button
            key={p}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(p)}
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
  )
}
