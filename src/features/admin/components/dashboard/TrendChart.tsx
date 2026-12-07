import { format, parseISO } from 'date-fns'
import { enGB, fr } from 'date-fns/locale'
import { useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { formatAmount, formatNumber } from '@/lib/format'
import type { SeriesPoint } from '../../services/stats'

// Graphique d'évolution en SVG maison : barres = réservations (axe gauche), courbe = encaissements (axe droit)

const HEIGHT = 300
const PAD = { top: 16, right: 56, bottom: 30, left: 40 }

/** Graduation « ronde » au-dessus du maximum */
function niceMax(value: number) {
  if (value <= 0) return 1
  const pow = 10 ** Math.floor(Math.log10(value))
  const n = value / pow
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * pow
}

/** Largeur réelle du conteneur (le SVG est dessiné au pixel près, textes non déformés) */
function useWidth() {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(720)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(([entry]) => setWidth(Math.max(280, entry.contentRect.width)))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return { ref, width }
}

/** Légende du graphique, placée dans l'en-tête de la carte */
export function TrendLegend() {
  const { t } = useTranslation('admin')
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs font-medium text-navy-500">
      <span className="inline-flex items-center gap-2">
        <span aria-hidden className="size-2.5 rounded-full bg-navy-700" />
        {t('dashboard.chart.bookings')}
      </span>
      <span className="inline-flex items-center gap-2">
        <span aria-hidden className="size-2.5 rounded-full bg-brand-500" />
        {t('dashboard.chart.collected')}
      </span>
    </div>
  )
}

export function TrendChart({ data, granularity }: { data: SeriesPoint[]; granularity: 'day' | 'month' }) {
  const { t, i18n } = useTranslation('admin')
  const { ref, width } = useWidth()
  const [hover, setHover] = useState<number | null>(null)
  const lang = i18n.resolvedLanguage === 'en' ? 'en-GB' : 'fr-FR'
  const locale = i18n.resolvedLanguage === 'en' ? enGB : fr
  const compact = new Intl.NumberFormat(lang, { notation: 'compact', maximumFractionDigits: 1 })
  const label = (d: string) => format(parseISO(d), granularity === 'month' ? 'MMM yy' : 'd MMM', { locale })
  const fullLabel = (d: string) => format(parseISO(d), granularity === 'month' ? 'MMMM yyyy' : 'EEEE d MMMM', { locale })

  const innerW = width - PAD.left - PAD.right
  const innerH = HEIGHT - PAD.top - PAD.bottom
  const maxB = niceMax(Math.max(...data.map((d) => d.bookings), 1))
  const maxC = niceMax(Math.max(...data.map((d) => d.collected), 1))
  const step = innerW / Math.max(data.length, 1)
  const barW = Math.max(2, Math.min(28, step * 0.62))
  const x = (i: number) => PAD.left + step * i + step / 2
  const yB = (v: number) => PAD.top + innerH - (v / maxB) * innerH
  const yC = (v: number) => PAD.top + innerH - (v / maxC) * innerH
  const ticks = [0, 0.25, 0.5, 0.75, 1]
  const labelEvery = Math.max(1, Math.ceil(data.length / Math.max(2, Math.floor(innerW / 70))))
  const line = data.map((d, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${yC(d.collected).toFixed(1)}`).join(' ')
  const baseY = PAD.top + innerH
  const area = data.length > 1 ? `${line} L${x(data.length - 1).toFixed(1)},${baseY} L${x(0).toFixed(1)},${baseY} Z` : ''
  const showDots = data.length <= 45
  const totalB = data.reduce((a, d) => a + d.bookings, 0)
  const totalC = data.reduce((a, d) => a + d.collected, 0)
  const point = hover !== null ? data[hover] : null

  return (
    <div>
      <div ref={ref} className="relative">
        <svg
          width={width}
          height={HEIGHT}
          role="img"
          aria-label={t('dashboard.chart.aria', { bookings: formatNumber(totalB), amount: formatAmount(totalC) })}
          className="block select-none"
          onMouseLeave={() => setHover(null)}
        >
          {/* Grille et axes */}
          {ticks.map((tk) => {
            const y = PAD.top + innerH - tk * innerH
            return (
              <g key={tk}>
                <line x1={PAD.left} x2={width - PAD.right} y1={y} y2={y} className="stroke-navy-100" strokeDasharray={tk === 0 ? undefined : '3 4'} />
                <text x={PAD.left - 8} y={y + 4} textAnchor="end" className="fill-navy-400 text-[11px]">
                  {formatNumber(Math.round(maxB * tk))}
                </text>
                <text x={width - PAD.right + 8} y={y + 4} textAnchor="start" className="fill-brand-500 text-[11px] font-semibold">
                  {compact.format(maxC * tk)}
                </text>
              </g>
            )
          })}
          {/* Barres : réservations */}
          {data.map((d, i) => (
            <rect
              key={d.date}
              x={x(i) - barW / 2}
              y={yB(d.bookings)}
              width={barW}
              height={Math.max(0, PAD.top + innerH - yB(d.bookings))}
              rx={Math.min(5, barW / 2.5)}
              className={hover === i ? 'fill-navy-900' : 'fill-navy-700'}
            />
          ))}
          {/* Courbe : encaissements */}
          <defs>
            <linearGradient id="trend-area" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="#ec615c" stopOpacity="0.2" />
              <stop offset="100%" stopColor="#ec615c" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d={area} fill="url(#trend-area)" />
          <path d={line} fill="none" className="stroke-brand-500" strokeWidth={2.75} strokeLinejoin="round" strokeLinecap="round" />
          {showDots &&
            data.map((d, i) => <circle key={d.date} cx={x(i)} cy={yC(d.collected)} r={3.25} className="fill-white stroke-brand-500" strokeWidth={2} />)}
          {point && hover !== null && (
            <>
              <line x1={x(hover)} x2={x(hover)} y1={PAD.top} y2={PAD.top + innerH} className="stroke-navy-200" />
              <circle cx={x(hover)} cy={yC(point.collected)} r={4.5} className="fill-white stroke-brand-500" strokeWidth={2} />
            </>
          )}
          {/* Libellés de l'axe des dates */}
          {data.map((d, i) =>
            i % labelEvery === 0 ? (
              <text key={d.date} x={x(i)} y={HEIGHT - 8} textAnchor="middle" className="fill-navy-400 text-[11px]">
                {label(d.date)}
              </text>
            ) : null,
          )}
          {/* Zones de survol */}
          {data.map((d, i) => (
            <rect key={d.date} x={PAD.left + step * i} y={PAD.top} width={step} height={innerH} fill="transparent" onMouseEnter={() => setHover(i)} />
          ))}
        </svg>

        {point && hover !== null && (
          <div
            aria-hidden
            className="pointer-events-none absolute top-2 z-10 w-max max-w-56 -translate-x-1/2 rounded-xl bg-navy-800 px-3 py-2 text-xs text-white shadow-lg"
            style={{ left: Math.min(Math.max(x(hover), 90), width - 90) }}
          >
            <p className="font-semibold first-letter:uppercase">{fullLabel(point.date)}</p>
            <p className="mt-1 flex justify-between gap-4 text-navy-100">
              {t('dashboard.chart.bookings')}
              <span className="font-semibold text-white">{formatNumber(point.bookings)}</span>
            </p>
            <p className="flex justify-between gap-4 text-navy-100">
              {t('dashboard.chart.collected')}
              <span className="font-semibold text-white">{formatAmount(point.collected)}</span>
            </p>
          </div>
        )}
      </div>

      {/* Données du graphique pour les lecteurs d'écran */}
      <table className="sr-only">
        <caption>{t('dashboard.chart.title')}</caption>
        <thead>
          <tr>
            <th scope="col">{t('common.date')}</th>
            <th scope="col">{t('dashboard.chart.bookings')}</th>
            <th scope="col">{t('dashboard.chart.collected')}</th>
          </tr>
        </thead>
        <tbody>
          {data.map((d) => (
            <tr key={d.date}>
              <th scope="row">{fullLabel(d.date)}</th>
              <td>{formatNumber(d.bookings)}</td>
              <td>{formatAmount(d.collected)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
