import { useMemo } from 'react'

const SIZE = 29

// Générateur pseudo-aléatoire déterministe (même code → même motif)
function seeded(text: string) {
  let h = 2166136261
  for (const ch of text) h = Math.imul(h ^ ch.charCodeAt(0), 16777619)
  let x = h >>> 0 || 1
  return () => {
    x ^= x << 13
    x ^= x >>> 17
    x ^= x << 5
    return (x >>> 0) / 4294967296
  }
}

const inFinder = (r: number, c: number) => {
  const corners = [
    [0, 0],
    [0, SIZE - 7],
    [SIZE - 7, 0],
  ]
  return corners.some(([y, x]) => r >= y - 1 && r <= y + 7 && c >= x - 1 && c <= x + 7)
}

/** Motif façon QR code dessiné en SVG à partir du code du billet (rendu visuel, non lisible par un scanner) */
export function QrCode({ value, label, className }: { value: string; label: string; className?: string }) {
  const path = useMemo(() => {
    const rand = seeded(value)
    const cells: string[] = []
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        if (inFinder(r, c)) continue
        // Motifs de synchronisation, comme un vrai QR
        const timing = (r === 6 || c === 6) && (r + c) % 2 === 0
        if (timing || rand() > 0.52) cells.push(`M${c} ${r}h1v1h-1z`)
      }
    }
    return cells.join('')
  }, [value])

  const finder = (x: number, y: number) => (
    <g key={`${x}-${y}`}>
      <rect x={x} y={y} width={7} height={7} fill="currentColor" />
      <rect x={x + 1} y={y + 1} width={5} height={5} fill="white" />
      <rect x={x + 2} y={y + 2} width={3} height={3} fill="currentColor" />
    </g>
  )

  return (
    <svg viewBox={`-2 -2 ${SIZE + 4} ${SIZE + 4}`} role="img" aria-label={label} className={className} shapeRendering="crispEdges">
      <rect x={-2} y={-2} width={SIZE + 4} height={SIZE + 4} fill="white" />
      <path d={path} fill="currentColor" />
      {finder(0, 0)}
      {finder(SIZE - 7, 0)}
      {finder(0, SIZE - 7)}
    </svg>
  )
}
