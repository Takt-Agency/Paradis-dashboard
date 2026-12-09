import { faCalendar, faUser } from '@fortawesome/free-regular-svg-icons'
import { faChevronRight, faClockRotateLeft, faLocationDot } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { StatusBadge } from '@/components/ui/Badge'
import type { Booking } from '@/domain/types'
import { formatAmount, formatDateRange, formatDateTime } from '@/lib/format'
import { nightsBetween } from '../lib/booking'
import { CLIENT_PATHS } from '../nav'
import { bookingWindow, penaltyLabel } from './bookingPolicy'
import { Cover } from './Cover'

// Carte cliquable d'une réservation (liste « Mes réservations ») : rappelle la prochaine échéance des règles de la réservation
export function BookingCard({ booking: b }: { booking: Booking }) {
  const { t } = useTranslation('client')
  const nights = nightsBetween(b.checkIn, b.checkOut)
  const win = bookingWindow(b)
  const deadline = !win.active
    ? undefined
    : win.canChange
      ? { text: t('bookingDetail.actions.changeUntil', { date: formatDateTime(win.deadlines.changeUntil) }), tone: 'text-turquoise-700' }
      : win.tier
        ? win.tier.penalty.type === 'none'
          ? { text: t('bookingDetail.actions.freeCancelUntil', { date: formatDateTime(win.tier.until) }), tone: 'text-emerald-700' }
          : { text: t('bookingDetail.actions.penaltyCancelUntil', { penalty: penaltyLabel(t, win.tier.penalty), date: formatDateTime(win.tier.until) }), tone: 'text-amber-700' }
        : { text: t('bookingDetail.actions.lockedTitle'), tone: 'text-navy-400' }
  return (
    <Link
      to={CLIENT_PATHS.booking(b.id)}
      className="group flex overflow-hidden rounded-3xl bg-white shadow-card ring-1 ring-navy-100/40 transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-navy-700/10 max-sm:flex-col"
    >
      <Cover src={b.coverUrl} className="h-40 w-full shrink-0 sm:h-auto sm:w-44" />
      <div className="flex min-w-0 flex-1 flex-col gap-3 p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold tracking-wide text-navy-400 uppercase">{b.reference}</p>
            <h3 className="mt-0.5 truncate font-display text-lg font-bold text-navy-700">{b.establishmentName}</h3>
            <p className="mt-0.5 flex items-center gap-1.5 text-sm text-navy-400">
              <FontAwesomeIcon icon={faLocationDot} className="text-xs" />
              {b.establishmentCity}
            </p>
          </div>
          <StatusBadge family="booking" status={b.status} />
        </div>
        <div className="flex flex-wrap gap-x-5 gap-y-1.5 text-sm text-navy-600">
          <span className="flex items-center gap-2">
            <FontAwesomeIcon icon={faCalendar} className="text-navy-300" />
            {formatDateRange(b.checkIn, b.checkOut)} · {t('common.nights', { count: nights })}
          </span>
          <span className="flex items-center gap-2">
            <FontAwesomeIcon icon={faUser} className="text-navy-300" />
            {t('common:domain.guests', { count: b.guests })} · {b.roomType}
          </span>
        </div>
        {deadline && (
          <p className={`flex items-center gap-2 text-xs font-medium ${deadline.tone}`}>
            <FontAwesomeIcon icon={faClockRotateLeft} />
            {deadline.text}
          </p>
        )}
        <div className="mt-auto flex items-center justify-between gap-3 border-t border-navy-50 pt-3">
          <span className="font-display text-base font-bold text-navy-700">{formatAmount(b.total)}</span>
          <span className="flex items-center gap-1.5 text-sm font-semibold text-turquoise-600 group-hover:underline">
            {t('common:actions.details')}
            <FontAwesomeIcon icon={faChevronRight} className="text-[0.65rem]" />
          </span>
        </div>
      </div>
    </Link>
  )
}
