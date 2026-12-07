import { faCalendar } from '@fortawesome/free-regular-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/cn'
import type { PeriodKey } from '../types'

const PERIODS: PeriodKey[] = ['7d', '30d', '90d', '12m']

// Sélecteur de période en pilule : actif en navy souligné de corail (même style que le back-office)
export function PeriodSelector({ value, onChange }: { value: PeriodKey; onChange: (p: PeriodKey) => void }) {
  const { t } = useTranslation('partner')
  return (
    <div
      role="group"
      aria-label={t('common:period.label')}
      className="no-scrollbar flex max-w-full items-center gap-1 overflow-x-auto rounded-full bg-white p-1.5 shadow-card ring-1 ring-navy-100/50"
    >
      <FontAwesomeIcon icon={faCalendar} aria-hidden className="mx-2.5 shrink-0 text-navy-400" />
      {PERIODS.map((p) => {
        const active = p === value
        return (
          <button
            key={p}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(p)}
            className={cn(
              'relative h-10 rounded-full px-4 text-sm font-semibold whitespace-nowrap transition-colors',
              active ? 'bg-navy-700 text-white shadow-md shadow-navy-700/25' : 'text-navy-600 hover:bg-navy-50 hover:text-navy-700',
            )}
          >
            {t(`common:period.${p}`)}
            {active && <span aria-hidden className="absolute -bottom-0.5 left-1/2 h-1 w-6 -translate-x-1/2 rounded-full bg-brand-500" />}
          </button>
        )
      })}
    </div>
  )
}
