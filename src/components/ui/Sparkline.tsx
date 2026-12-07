import { useId } from 'react'
import { cn } from '@/lib/cn'

export type Accent = 'navy' | 'turquoise' | 'brand' | 'amber'

// Couleurs des accents (charte Paradis : navy, turquoise, corail + sable pour les alertes)
export const ACCENT_STROKE: Record<Accent, string> = {
  navy: '#2e4f70',
  turquoise: '#00a4a6',
  brand: '#ec615c',
  amber: '#f59e0b',
}

/** Courbe lissée (Catmull-Rom → Bézier) passant par les points */
function smoothPath(points: [number, number][]) {
  if (points.length < 2) return ''
  let d = `M${points[0][0]},${points[0][1]}`
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i - 1] ?? points[i]
    const p1 = points[i]
    const p2 = points[i + 1]
    const p3 = points[i + 2] ?? p2
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6]
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6]
    d += ` C${c1[0].toFixed(2)},${c1[1].toFixed(2)} ${c2[0].toFixed(2)},${c2[1].toFixed(2)} ${p2[0].toFixed(2)},${p2[1].toFixed(2)}`
  }
  return d
}

// Mini-courbe de tendance avec aire dégradée (décorative : la valeur est lue dans la carte)
export function Sparkline({ data, accent = 'navy', className }: { data: number[]; accent?: Accent; className?: string }) {
  const id = useId()
  if (data.length < 2) return null
  const W = 120
  const H = 48
  const min = Math.min(...data)
  const max = Math.max(...data)
  const range = max - min || 1
  const points = data.map((v, i): [number, number] => [(i / (data.length - 1)) * W, H - 4 - ((v - min) / range) * (H - 10)])
  const line = smoothPath(points)
  const color = ACCENT_STROKE[accent]
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden className={cn('overflow-visible', className)}>
      <defs>
        <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.28" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${line} L${W},${H} L0,${H} Z`} fill={`url(#${id})`} />
      <path d={line} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}
