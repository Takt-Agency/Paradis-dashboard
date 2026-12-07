import type { IconDefinition } from '@fortawesome/fontawesome-svg-core'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { Accent } from '@/components/ui/Sparkline'
import { StatCard } from '@/components/ui/StatCard'
import { deltaOf, type Metric } from '../../services/stats'

export type StatItem = {
  key: string
  label: string
  value: ReactNode
  icon?: IconDefinition
  /** Indicateur sur période : variation vs période précédente + mini-courbe */
  metric?: Metric
  /** Mini-courbe pour un indicateur sans période (ex. inscrits cumulés) */
  trend?: number[]
  deltaInverted?: boolean
  hint?: ReactNode
  to?: string
  tone?: 'default' | 'warning' | 'danger'
  accent?: Accent
  visible?: boolean
}

// Couleurs alternées des cartes d'un bloc (charte : navy, turquoise, sable, corail)
const ACCENTS: Accent[] = ['navy', 'turquoise', 'amber', 'brand']

// Bloc thématique du tableau de bord : titre + grille de StatCard
export function StatSection({ title, icon, items }: { title: string; icon: IconDefinition; items: StatItem[] }) {
  const { t } = useTranslation()
  const shown = items.filter((i) => i.visible !== false)
  if (shown.length === 0) return null
  return (
    <section aria-label={title}>
      <h2 className="mb-4 flex items-center gap-3 font-display text-xl font-bold text-navy-700">
        <span aria-hidden className="grid size-9 place-items-center rounded-xl bg-brand-50 text-base text-brand-500">
          <FontAwesomeIcon icon={icon} />
        </span>
        {title}
      </h2>
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
        {shown.map((i, index) => {
          const delta = i.metric ? deltaOf(i.metric) : undefined
          return (
            <StatCard
              key={i.key}
              label={i.label}
              value={i.value}
              icon={i.icon}
              delta={delta}
              deltaInverted={i.deltaInverted}
              hint={i.hint ?? (delta !== undefined ? t('period.vsPrevious') : undefined)}
              to={i.to}
              tone={i.tone}
              accent={i.accent ?? ACCENTS[index % ACCENTS.length]}
              trend={i.metric?.trend ?? i.trend}
            />
          )
        })}
      </div>
    </section>
  )
}
