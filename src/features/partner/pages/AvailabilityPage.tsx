import { faBuilding, faChevronLeft, faChevronRight, faDoorClosed, faDoorOpen, faLock, faTag, faXmark } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { addMonths, eachDayOfInterval, endOfMonth, endOfWeek, format, isSameMonth, parseISO, startOfDay, startOfMonth, startOfWeek } from 'date-fns'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { FilterSelect, TextField } from '@/components/forms/inputs'
import { Button, IconButton } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/EmptyState'
import { PageHeader } from '@/components/ui/PageHeader'
import { QueryState } from '@/components/ui/QueryState'
import { useToast } from '@/components/ui/Toast'
import { cn } from '@/lib/cn'
import { formatAmount, formatDate, formatNumber } from '@/lib/format'
import { AccessHint } from '../components/AccessHint'
import { LinkButton } from '../components/LinkButton'
import { usePartnerAccess } from '../hooks/usePartnerAccess'
import { dateLocale, dayKey, formatMonth } from '../lib/dates'
import { errorMessage } from '../lib/errors'
import { PARTNER_PATHS } from '../nav'
import { bookedNights, fetchAvailability, updateAvailability } from '../services/availability'
import { fetchMyEstablishments } from '../services/establishments'
import type { AvailabilityData, AvailabilityUpdate, BookedStay } from '../types'

// Calendrier des disponibilités : ouvrir / fermer des périodes, prix spécifiques, nuits réservées verrouillées (CDC §15.2)
export function AvailabilityPage() {
  const { t } = useTranslation('partner')
  const { user, canEdit } = usePartnerAccess()
  const list = useQuery({ queryKey: ['partner', 'establishments', user.id], queryFn: () => fetchMyEstablishments(user.id) })
  const [selectedId, setSelectedId] = useState<string>()
  const current = selectedId ?? list.data?.[0]?.id

  return (
    <>
      <PageHeader
        title={t('availability.title')}
        subtitle={t('availability.subtitle')}
        actions={
          list.data &&
          list.data.length > 0 && (
            <FilterSelect
              label={t('availability.establishment')}
              value={current}
              onChange={(e) => setSelectedId(e.target.value)}
              options={list.data.map((e) => ({ value: e.id, label: e.name }))}
              className="min-w-60"
            />
          )
        }
      />
      <QueryState query={list}>
        {(establishments) =>
          establishments.length === 0 || !current ? (
            <Card>
              <EmptyState
                icon={faBuilding}
                title={t('establishments.empty')}
                action={
                  <LinkButton to={PARTNER_PATHS.newEstablishment} disabled={!canEdit}>
                    {t('establishments.new')}
                  </LinkButton>
                }
              />
            </Card>
          ) : (
            <AvailabilityCalendar key={current} establishmentId={current} />
          )
        }
      </QueryState>
    </>
  )
}

function AvailabilityCalendar({ establishmentId }: { establishmentId: string }) {
  const { user } = usePartnerAccess()
  const query = useQuery({ queryKey: ['partner', 'availability', user.id, establishmentId], queryFn: () => fetchAvailability(user.id, establishmentId) })
  return <QueryState query={query}>{(data) => <CalendarView data={data} />}</QueryState>
}

type Range = { start: string; end?: string }

function CalendarView({ data }: { data: AvailabilityData }) {
  const { t } = useTranslation('partner')
  const toast = useToast()
  const queryClient = useQueryClient()
  const { user, canEdit, editHint } = usePartnerAccess()
  const [month, setMonth] = useState(() => startOfMonth(new Date()))
  const [range, setRange] = useState<Range | null>(null)
  const [price, setPrice] = useState('')
  const today = dayKey(startOfDay(new Date()))

  const booked = useMemo(() => {
    const map = new Map<string, BookedStay>()
    for (const b of data.booked) for (const night of bookedNights(b.checkIn, b.checkOut)) map.set(night, b)
    return map
  }, [data.booked])

  const days = eachDayOfInterval({ start: startOfWeek(month, { weekStartsOn: 1 }), end: endOfWeek(endOfMonth(month), { weekStartsOn: 1 }) })
  const weekdays = days.slice(0, 7).map((d) => ({ short: format(d, 'EEEEEE', { locale: dateLocale() }), long: format(d, 'EEEE', { locale: dateLocale() }) }))

  const [from, to] = range ? [range.start, range.end ?? range.start].toSorted() : []
  const inRange = (key: string) => Boolean(from && to && key >= from && key <= to)
  const lockedInRange = from && to ? eachDayOfInterval({ start: parseISO(from), end: parseISO(to) }).filter((d) => booked.has(dayKey(d))).length : 0

  const mutation = useMutation({
    mutationFn: (update: AvailabilityUpdate) => updateAvailability(user.id, data.establishmentId, update),
    onSuccess: async (res) => {
      await queryClient.invalidateQueries({ queryKey: ['partner', 'availability'] })
      toast.success(t('availability.updated', { count: res.changed }))
      setRange(null)
      setPrice('')
    },
    onError: (err) => toast.error(errorMessage(t, err)),
  })

  function pick(key: string) {
    if (!canEdit) return
    if (!range || range.end) setRange({ start: key })
    else setRange({ start: range.start, end: key })
  }

  const apply = (update: Omit<AvailabilityUpdate, 'from' | 'to'>) => from && to && mutation.mutate({ from, to, ...update })

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
      <Card className="xl:col-span-2">
        <div className="flex items-center justify-between gap-3 px-5 pt-5 sm:px-6">
          <h2 className="font-display text-lg font-bold text-navy-700 capitalize">{formatMonth(month, 'MMMM yyyy')}</h2>
          <div className="flex items-center gap-1">
            <IconButton icon={faChevronLeft} label={t('availability.previousMonth')} onClick={() => setMonth((m) => addMonths(m, -1))} disabled={isSameMonth(month, new Date())} />
            <Button size="sm" variant="ghost" onClick={() => setMonth(startOfMonth(new Date()))}>
              {t('common:period.today')}
            </Button>
            <IconButton icon={faChevronRight} label={t('availability.nextMonth')} onClick={() => setMonth((m) => addMonths(m, 1))} />
          </div>
        </div>
        <CardBody>
          <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
            {weekdays.map((w) => (
              <div key={w.long} aria-hidden title={w.long} className="pb-1 text-center text-xs font-semibold text-navy-400 uppercase">
                {w.short}
              </div>
            ))}
            {days.map((d) => {
              const key = dayKey(d)
              const outside = !isSameMonth(d, month)
              const past = key < today
              const stay = booked.get(key)
              const override = data.overrides[key]
              const closed = Boolean(override?.closed)
              const selected = inRange(key)
              const dayPrice = override?.price ?? data.pricePerNight
              const label = [
                formatDate(d),
                stay ? t('availability.legend.booked') + ` (${stay.reference})` : closed ? t('availability.legend.closed') : t('availability.legend.open'),
                formatAmount(dayPrice),
              ].join(' · ')
              return (
                <button
                  key={key}
                  type="button"
                  aria-label={label}
                  aria-pressed={selected}
                  disabled={outside || past || Boolean(stay) || !canEdit}
                  onClick={() => pick(key)}
                  title={stay ? `${stay.reference} · ${stay.clientName}` : undefined}
                  className={cn(
                    'relative flex min-h-14 flex-col items-start justify-between rounded-xl p-1.5 text-left text-xs transition-colors sm:min-h-20 sm:p-2',
                    outside && 'invisible',
                    !stay && !closed && 'bg-white ring-1 ring-navy-100 ring-inset hover:ring-turquoise-500',
                    closed && !stay && 'bg-[repeating-linear-gradient(135deg,var(--color-navy-50),var(--color-navy-50)_6px,white_6px,white_12px)] ring-1 ring-navy-200 ring-inset',
                    stay && 'cursor-not-allowed bg-navy-700 text-white',
                    past && !stay && 'opacity-40',
                    selected && 'bg-turquoise-50 ring-2 ring-turquoise-500',
                    !canEdit && !stay && 'cursor-default',
                  )}
                >
                  <span className={cn('font-semibold', key === today && 'grid size-6 place-items-center rounded-full bg-brand-500 text-white')}>{format(d, 'd')}</span>
                  {stay ? (
                    <span className="flex w-full items-center gap-1 truncate text-[0.625rem] sm:text-[0.6875rem]">
                      <FontAwesomeIcon icon={faLock} className="text-[0.55rem]" />
                      <span className="hidden truncate sm:inline">{stay.reference}</span>
                    </span>
                  ) : closed ? (
                    <span className="text-[0.625rem] font-semibold text-navy-500 sm:text-[0.6875rem]">{t('availability.closedShort')}</span>
                  ) : (
                    <span className={cn('hidden text-[0.6875rem] sm:block', override?.price ? 'font-semibold text-brand-600' : 'text-navy-400')}>{formatNumber(dayPrice)}</span>
                  )}
                </button>
              )
            })}
          </div>

          <ul className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-xs text-navy-500">
            <li className="flex items-center gap-2">
              <span className="size-3.5 rounded bg-white ring-1 ring-navy-200" /> {t('availability.legend.open')}
            </li>
            <li className="flex items-center gap-2">
              <span className="size-3.5 rounded bg-[repeating-linear-gradient(135deg,var(--color-navy-100),var(--color-navy-100)_3px,white_3px,white_6px)] ring-1 ring-navy-200" />
              {t('availability.legend.closed')}
            </li>
            <li className="flex items-center gap-2">
              <span className="size-3.5 rounded bg-navy-700" /> {t('availability.legend.booked')}
            </li>
            <li className="flex items-center gap-2">
              <span className="font-semibold text-brand-600">{formatNumber(data.pricePerNight)}</span> {t('availability.legend.customPrice')}
            </li>
          </ul>
        </CardBody>
      </Card>

      <div className="space-y-6">
        <Card>
          <CardHeader title={t('availability.selection.title')} subtitle={canEdit ? t('availability.selection.hint') : undefined} />
          <CardBody className="space-y-4">
            <AccessHint>{editHint}</AccessHint>
            {from && to ? (
              <>
                <div className="flex items-start justify-between gap-3 rounded-xl bg-mist-blue p-3">
                  <div>
                    <p className="text-sm font-semibold text-navy-700">{from === to ? formatDate(from) : `${formatDate(from)} → ${formatDate(to)}`}</p>
                    {!range?.end && <p className="text-xs text-navy-400">{t('availability.selection.pickEnd')}</p>}
                    {lockedInRange > 0 && <p className="mt-1 text-xs text-amber-700">{t('availability.selection.lockedDays', { count: lockedInRange })}</p>}
                  </div>
                  <IconButton icon={faXmark} label={t('availability.selection.clear')} onClick={() => setRange(null)} className="size-8" />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <Button variant="outline" icon={faDoorClosed} onClick={() => apply({ closed: true })} loading={mutation.isPending} disabled={!canEdit}>
                    {t('availability.actions.close')}
                  </Button>
                  <Button variant="outline" icon={faDoorOpen} onClick={() => apply({ closed: false })} loading={mutation.isPending} disabled={!canEdit}>
                    {t('availability.actions.open')}
                  </Button>
                </div>
                <div className="flex items-end gap-2">
                  <div className="flex-1">
                    <TextField
                      label={t('availability.actions.priceLabel')}
                      type="number"
                      inputMode="numeric"
                      min={0}
                      step={500}
                      value={price}
                      placeholder={String(data.pricePerNight)}
                      onChange={(e) => setPrice(e.target.value)}
                      disabled={!canEdit}
                    />
                  </div>
                  <Button icon={faTag} onClick={() => apply({ price: Number(price) })} disabled={!canEdit || !(Number(price) > 0)} loading={mutation.isPending}>
                    {t('availability.actions.applyPrice')}
                  </Button>
                </div>
                <button type="button" className="text-xs font-semibold text-turquoise-600 hover:underline disabled:opacity-50" onClick={() => apply({ price: null })} disabled={!canEdit}>
                  {t('availability.actions.resetPrice')}
                </button>
              </>
            ) : (
              <p className="text-sm text-navy-400">{t('availability.selection.none')}</p>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader title={t('availability.summary.title')} />
          <CardBody className="space-y-3 text-sm">
            <p className="flex justify-between gap-3">
              <span className="text-navy-400">{t('availability.summary.basePrice')}</span>
              <span className="font-semibold">{formatAmount(data.pricePerNight)}</span>
            </p>
            <p className="flex justify-between gap-3">
              <span className="text-navy-400">{t('availability.summary.capacity')}</span>
              <span className="font-semibold">{t('common:domain.guests', { count: data.capacity })}</span>
            </p>
            <div className="border-t border-navy-50 pt-3">
              <p className="mb-2 text-xs font-semibold tracking-wide text-navy-400 uppercase">{t('availability.summary.bookings')}</p>
              {data.booked.filter((b) => b.checkOut >= new Date().toISOString()).length === 0 ? (
                <p className="text-navy-400">{t('availability.summary.noBookings')}</p>
              ) : (
                <ul className="space-y-2">
                  {data.booked
                    .filter((b) => b.checkOut >= new Date().toISOString())
                    .toSorted((a, b) => a.checkIn.localeCompare(b.checkIn))
                    .map((b) => (
                      <li key={b.bookingId}>
                        <Link to={PARTNER_PATHS.booking(b.bookingId)} className="block rounded-xl px-2 py-1.5 hover:bg-mist-blue">
                          <span className="font-semibold text-navy-700">{b.reference}</span> · {b.clientName}
                          <span className="block text-xs text-navy-400">
                            {formatDate(b.checkIn)} → {formatDate(b.checkOut)}
                          </span>
                        </Link>
                      </li>
                    ))}
                </ul>
              )}
            </div>
          </CardBody>
        </Card>
      </div>
    </div>
  )
}
