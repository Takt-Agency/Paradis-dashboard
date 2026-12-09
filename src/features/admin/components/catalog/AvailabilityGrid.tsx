import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { StatusBadge } from '@/components/ui/Badge'
import { cn } from '@/lib/cn'
import { ADMIN_PATHS } from '../../nav'
import type { AvailabilityRow } from '../../services/catalog'

/** Jours (yyyy-MM-dd) de la plage [from, to] incluse */
export function daysBetween(from: string, to: string): string[] {
  const out: string[] = []
  const d = new Date(`${from}T00:00:00`)
  const end = new Date(`${to}T00:00:00`)
  for (; d <= end && out.length <= 62; d.setDate(d.getDate() + 1)) out.push(d.toLocaleDateString('en-CA'))
  return out
}

type CellState = 'free' | 'partial' | 'full' | 'closed' | 'unknown'

const CELL: Record<CellState, string> = {
  free: 'bg-emerald-50 text-emerald-800 ring-emerald-200 hover:bg-emerald-100',
  partial: 'bg-amber-50 text-amber-800 ring-amber-200 hover:bg-amber-100',
  full: 'bg-red-50 text-red-800 ring-red-200 hover:bg-red-100',
  closed: 'bg-navy-50 text-navy-400 ring-navy-100 hover:bg-navy-100',
  unknown: 'bg-white text-navy-300 ring-navy-100',
}

const stateOf = (day: { available: number; booked: number; closed: boolean } | undefined, units: number): CellState => {
  if (!day) return 'unknown'
  if (day.closed) return 'closed'
  if (day.available <= 0) return 'full'
  return day.available < units ? 'partial' : 'free'
}

/** Légende des couleurs de la grille */
export function AvailabilityLegend() {
  const { t } = useTranslation('admin')
  return (
    <ul className="flex flex-wrap gap-3 text-xs text-navy-500">
      {(['free', 'partial', 'full', 'closed'] as const).map((s) => (
        <li key={s} className="flex items-center gap-1.5">
          <span aria-hidden className={cn('size-3 rounded-sm ring-1 ring-inset', CELL[s])} />
          {t(`establishments.availability.legend.${s}`)}
        </li>
      ))}
    </ul>
  )
}

// Grille compacte d'un établissement : lignes = types de chambre, colonnes = jours, cellule = disponibles / unités
export function AvailabilityGrid({ row, days }: { row: AvailabilityRow; days: string[] }) {
  const { t, i18n } = useTranslation('admin')
  const [selected, setSelected] = useState<string | null>(null)
  const locale = i18n.resolvedLanguage === 'en' ? 'en-GB' : 'fr-FR'
  const dayLabel = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString(locale, { weekday: 'narrow', day: 'numeric' })
  const monthLabel = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString(locale, { month: 'short' })

  return (
    <section className="rounded-2xl bg-white ring-1 ring-navy-100/60">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-navy-50 px-4 py-3">
        <div className="min-w-0">
          <Link to={ADMIN_PATHS.establishment(row.id)} className="font-semibold text-navy-700 hover:text-brand-600 hover:underline">
            {row.name}
          </Link>
          <p className="text-xs text-navy-400">
            {row.city} ·{' '}
            <Link to={ADMIN_PATHS.partner(row.partnerId)} className="hover:text-navy-600 hover:underline">
              {row.partnerName}
            </Link>
          </p>
        </div>
        <StatusBadge family="establishment" status={row.status} />
      </header>
      {row.roomTypes.length === 0 ? (
        <p className="px-4 py-4 text-sm text-navy-400">{t('establishments.rooms.empty')}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-separate border-spacing-0.5 text-xs">
            <thead>
              <tr>
                <th scope="col" className="sticky left-0 z-10 bg-white px-3 py-1.5 text-left font-medium text-navy-400">
                  {t('establishments.rooms.title')}
                </th>
                {days.map((d, i) => (
                  <th key={d} scope="col" className="min-w-9 px-0.5 py-1 text-center font-medium text-navy-400">
                    {(i === 0 || d.endsWith('-01')) && <span className="block text-[0.6rem] uppercase text-navy-300">{monthLabel(d)}</span>}
                    {dayLabel(d)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {row.roomTypes.map((room) => (
                <tr key={room.roomTypeId}>
                  <th scope="row" className="sticky left-0 z-10 bg-white px-3 py-1 text-left font-semibold whitespace-nowrap text-navy-700">
                    {room.name}
                    <span className="ml-1 font-normal text-navy-400">× {room.units}</span>
                    {!room.active && <span className="ml-1 font-normal text-navy-300">({t('establishments.rooms.inactive')})</span>}
                  </th>
                  {days.map((d) => {
                    const day = room.days[d]
                    const state = stateOf(day, room.units)
                    const key = `${room.roomTypeId}|${d}`
                    const open = selected === key
                    return (
                      <td key={d} className="relative p-0">
                        <button
                          type="button"
                          onClick={() => setSelected(open ? null : key)}
                          aria-expanded={open}
                          aria-label={`${room.name} ${d} : ${day ? `${day.available}/${room.units}` : '—'}`}
                          className={cn('h-8 w-full min-w-9 rounded-md font-semibold ring-1 ring-inset transition-colors', CELL[state])}
                        >
                          {day ? `${day.available}/${room.units}` : '—'}
                        </button>
                        {open && day && (
                          <div role="tooltip" className="absolute top-full left-1/2 z-20 mt-1 w-40 -translate-x-1/2 rounded-xl bg-navy-800 p-2.5 text-left text-white shadow-xl">
                            <p className="font-semibold">{new Date(`${d}T00:00:00`).toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
                            <p className="mt-1 text-navy-100">{t('establishments.availability.tooltipAvailable', { count: day.available, units: room.units })}</p>
                            <p className="text-navy-100">{t('establishments.availability.tooltipBooked', { count: day.booked })}</p>
                            <p className="text-navy-100">{day.closed ? t('establishments.availability.legend.closed') : t('establishments.availability.open')}</p>
                          </div>
                        )}
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
