import { faLocationDot, faPlus, faTicket } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { StatusBadge } from '@/components/ui/Badge'
import { Card } from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/EmptyState'
import { PageHeader } from '@/components/ui/PageHeader'
import { ProgressBar } from '@/components/ui/ProgressBar'
import { QueryState } from '@/components/ui/QueryState'
import { Skeleton } from '@/components/ui/Skeleton'
import { formatAmount, formatDateRange, formatNumber } from '@/lib/format'
import { LinkButton } from '../components/LinkButton'
import { usePartnerAccess } from '../hooks/usePartnerAccess'
import { PARTNER_PATHS } from '../nav'
import { eventTotals, fetchMyEvents } from '../services/events'

// Événements de l'organisateur (CDC §15.3)
export function EventsPage() {
  const { t } = useTranslation('partner')
  const { user, canEdit, editHint } = usePartnerAccess()
  const query = useQuery({ queryKey: ['partner', 'events', user.id], queryFn: () => fetchMyEvents(user.id) })

  return (
    <>
      <PageHeader
        title={t('events.title')}
        subtitle={t('events.subtitle')}
        actions={
          <LinkButton to={PARTNER_PATHS.newEvent} icon={faPlus} disabled={!canEdit} title={editHint}>
            {t('events.new')}
          </LinkButton>
        }
      />
      <QueryState
        query={query}
        skeleton={
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-80" />
            ))}
          </div>
        }
      >
        {(events) =>
          events.length === 0 ? (
            <Card>
              <EmptyState icon={faTicket} title={t('events.empty')} />
            </Card>
          ) : (
            <ul className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {events.map((e) => {
                const totals = eventTotals(e)
                return (
                  <li key={e.id}>
                    <Link to={PARTNER_PATHS.event(e.id)} className="group block overflow-hidden rounded-3xl bg-white shadow-card ring-1 ring-navy-100/40 transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-navy-700/10">
                      <div className="relative aspect-[16/9] bg-navy-50">
                        {e.coverUrl && <img src={e.coverUrl} alt="" className="size-full object-cover transition-transform duration-500 group-hover:scale-[1.03]" />}
                        <StatusBadge family="event" status={e.status} className="absolute top-3 left-3 bg-white/95" />
                      </div>
                      <div className="p-5">
                        <p className="text-xs font-semibold tracking-wide text-brand-600 uppercase">{t(`common:domain.eventCategories.${e.category}`)}</p>
                        <h2 className="mt-1 font-display text-lg font-bold text-navy-700">{e.title}</h2>
                        <p className="mt-1 text-sm text-navy-500">{formatDateRange(e.startAt, e.endAt)}</p>
                        <p className="mt-0.5 flex items-center gap-1.5 text-sm text-navy-400">
                          <FontAwesomeIcon icon={faLocationDot} className="text-xs" />
                          {e.venue}, {e.city}
                        </p>
                        <div className="mt-4">
                          <div className="mb-1.5 flex justify-between text-xs text-navy-500">
                            <span>{t('events.sold', { sold: formatNumber(totals.sold), capacity: formatNumber(totals.capacity) })}</span>
                            <span className="font-semibold">{e.isFree ? t('events.free') : formatAmount(totals.revenue)}</span>
                          </div>
                          <ProgressBar value={totals.sold} max={totals.capacity} tone={totals.sold >= totals.capacity ? 'brand' : 'navy'} label={e.title} />
                        </div>
                      </div>
                    </Link>
                  </li>
                )
              })}
            </ul>
          )
        }
      </QueryState>
    </>
  )
}
