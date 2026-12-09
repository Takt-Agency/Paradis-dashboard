import type { IconDefinition } from '@fortawesome/fontawesome-svg-core'
import { faArrowDown, faArrowUp } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { cn } from '@/lib/cn'
import { formatPercent } from '@/lib/format'
import { Sparkline, type Accent } from './Sparkline'

type Props = {
  label: string
  value: ReactNode
  icon?: IconDefinition
  /** Variation vs période précédente (0.12 = +12 %) */
  delta?: number
  /** Une hausse est-elle une mauvaise nouvelle ? (annulations, impayés…) */
  deltaInverted?: boolean
  hint?: ReactNode
  /** Ouvre la liste filtrée correspondante */
  to?: string
  /** warning / danger imposent un accent sable / corail */
  tone?: 'default' | 'warning' | 'danger'
  /** Couleur de l'icône et de la courbe */
  accent?: Accent
  /** Valeurs successives sur la période → mini-courbe de tendance */
  trend?: number[]
  className?: string
}

const ICON_BG: Record<Accent, string> = {
  navy: 'bg-navy-50 text-navy-600',
  turquoise: 'bg-turquoise-50 text-turquoise-600',
  brand: 'bg-brand-50 text-brand-600',
  amber: 'bg-amber-50 text-amber-600',
}

/** Rangée de KPI en tête de page (sous le PageHeader) : 2 colonnes sur tablette, 4 sur grand écran */
export function StatGrid({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4', className)}>{children}</div>
}

// Carte d'indicateur : icône ronde, valeur, variation et mini-courbe de tendance
export function StatCard({ label, value, icon, delta, deltaInverted, hint, to, tone = 'default', accent, trend, className }: Props) {
  const color: Accent = tone === 'danger' ? 'brand' : tone === 'warning' ? 'amber' : (accent ?? 'navy')
  const good = delta === undefined ? undefined : deltaInverted ? delta <= 0 : delta >= 0
  const hasTrend = Boolean(trend && trend.length > 1)

  const body = (
    <>
      {/* Mini-courbe à droite sur les cartes larges ; en bande sous le texte sinon (jamais sous le texte) */}
      {hasTrend && <Sparkline data={trend!} accent={color} className="pointer-events-none absolute top-6 right-5 hidden h-14 w-[30%] @[26rem]:block" />}
      <div className={cn('relative flex items-start gap-4', hasTrend && '@[26rem]:pr-[34%]')}>
        {icon && (
          <span className={cn('grid size-13 shrink-0 place-items-center rounded-full text-lg', ICON_BG[color])}>
            <FontAwesomeIcon icon={icon} />
          </span>
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-navy-500">{label}</p>
          <div className="mt-1.5 flex flex-wrap items-baseline gap-x-2 gap-y-1">
            <p className="font-display text-[1.75rem] leading-none font-extrabold tracking-tight text-navy-700">{value}</p>
            {delta !== undefined && (
              <span className={cn('inline-flex items-center gap-1 text-xs font-bold', good ? 'text-emerald-600' : 'text-red-600')}>
                <FontAwesomeIcon icon={delta >= 0 ? faArrowUp : faArrowDown} className="text-[0.65rem]" />
                {delta >= 0 ? '+' : '−'}
                {formatPercent(Math.abs(delta))}
              </span>
            )}
          </div>
          {hint && <p className="mt-2 text-xs text-navy-400">{hint}</p>}
        </div>
      </div>
      {hasTrend && <Sparkline data={trend!} accent={color} className="pointer-events-none mt-3 block h-10 w-full @[26rem]:hidden" />}
    </>
  )

  const classes = cn(
    '@container relative block min-h-32 overflow-hidden rounded-3xl bg-white p-5 shadow-card ring-1 ring-navy-100/40 transition-all duration-300',
    to && 'hover:-translate-y-0.5 hover:shadow-lg hover:shadow-navy-700/10',
    className,
  )
  return to ? (
    <Link to={to} className={classes}>
      {body}
    </Link>
  ) : (
    <div className={classes}>{body}</div>
  )
}
