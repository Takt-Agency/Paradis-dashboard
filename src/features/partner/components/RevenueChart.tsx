import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { formatAmount } from '@/lib/format'
import { formatMonth } from '../lib/dates'

type Point = { month: string; net: number }

const W = 640
const H = 220
const PAD = { top: 16, right: 8, bottom: 28, left: 8 }

/** Graduation « ronde » au-dessus du maximum */
function niceMax(value: number) {
  if (value <= 0) return 1
  const pow = 10 ** Math.floor(Math.log10(value))
  const step = [1, 2, 2.5, 5, 10].find((s) => s * pow >= value) ?? 10
  return step * pow
}

// Revenus nets par mois — barres SVG maison (une seule série : pas de légende, infobulle au survol, tableau pour lecteurs d'écran)
export function RevenueChart({ data }: { data: Point[] }) {
  const { t } = useTranslation('partner')
  const [active, setActive] = useState<number | null>(null)
  const max = niceMax(Math.max(...data.map((d) => d.net)))
  const innerW = W - PAD.left - PAD.right
  const innerH = H - PAD.top - PAD.bottom
  const slot = innerW / data.length
  const barW = Math.min(28, slot - 6)
  const y = (v: number) => PAD.top + innerH - (v / max) * innerH
  const label = (m: string) => formatMonth(`${m}-01`, 'MMM')
  const current = active !== null ? data[active] : null

  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={t('dashboard.revenueChart.aria')}>
        {/* Grille discrète */}
        {[0, 0.5, 1].map((r) => (
          <line key={r} x1={PAD.left} x2={W - PAD.right} y1={y(max * r)} y2={y(max * r)} stroke="currentColor" className="text-navy-100" strokeDasharray={r ? '3 4' : undefined} />
        ))}
        {data.map((d, i) => {
          const x = PAD.left + slot * i + (slot - barW) / 2
          const h = Math.max(0, PAD.top + innerH - y(d.net))
          const r = Math.min(4, h / 2)
          const top = PAD.top + innerH - h
          return (
            <g
              key={d.month}
              tabIndex={0}
              aria-label={`${formatMonth(`${d.month}-01`)} : ${formatAmount(d.net)}`}
              onMouseEnter={() => setActive(i)}
              onMouseLeave={() => setActive(null)}
              onFocus={() => setActive(i)}
              onBlur={() => setActive(null)}
              className="cursor-default outline-none"
            >
              {/* Zone de survol plus large que la barre */}
              <rect x={PAD.left + slot * i} y={PAD.top} width={slot} height={innerH} fill="transparent" />
              {h > 0 && (
                <path
                  d={`M${x},${top + h} V${top + r} Q${x},${top} ${x + r},${top} H${x + barW - r} Q${x + barW},${top} ${x + barW},${top + r} V${top + h} Z`}
                  className={active === i ? 'fill-brand-500' : 'fill-navy-600'}
                />
              )}
              <text x={x + barW / 2} y={H - 8} textAnchor="middle" className="fill-navy-400 text-[11px]">
                {label(d.month)}
              </text>
            </g>
          )
        })}
      </svg>
      {current && active !== null && (
        <div
          className="pointer-events-none absolute top-0 -translate-x-1/2 rounded-xl bg-navy-800 px-3 py-2 text-xs whitespace-nowrap text-white shadow-lg"
          style={{ left: `${((PAD.left + slot * active + slot / 2) / W) * 100}%` }}
        >
          <p className="text-navy-200">{formatMonth(`${current.month}-01`)}</p>
          <p className="font-semibold">{formatAmount(current.net)}</p>
        </div>
      )}
      <table className="sr-only">
        <caption>{t('dashboard.revenueChart.aria')}</caption>
        <tbody>
          {data.map((d) => (
            <tr key={d.month}>
              <th scope="row">{formatMonth(`${d.month}-01`)}</th>
              <td>{formatAmount(d.net)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
