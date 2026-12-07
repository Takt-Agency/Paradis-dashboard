// Export CSV (séparateur « ; » et BOM UTF-8 : s'ouvre directement dans Excel en français)
type Cell = string | number | boolean | null | undefined

const escape = (value: Cell) => {
  const s = value === null || value === undefined ? '' : String(value)
  return /[";\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function downloadCsv(filename: string, header: string[], rows: Cell[][]) {
  const csv = '﻿' + [header, ...rows].map((r) => r.map(escape).join(';')).join('\r\n')
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename.endsWith('.csv') ? filename : `${filename}.csv`
  document.body.append(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}

/** Nom de fichier daté : paiements-2026-12-07.csv */
export const datedName = (base: string) => `${base}-${new Date().toISOString().slice(0, 10)}.csv`
