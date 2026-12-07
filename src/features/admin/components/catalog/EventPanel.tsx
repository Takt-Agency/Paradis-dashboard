import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { PdEvent } from '@/domain/types'
import { Alert } from '@/components/ui/Alert'
import { StatusBadge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { DescriptionList } from '@/components/ui/DescriptionList'
import { ProgressBar } from '@/components/ui/ProgressBar'
import { Skeleton } from '@/components/ui/Skeleton'
import { formatAmount, formatDateTime, formatNumber, formatPercent } from '@/lib/format'
import { ADMIN_QK, useAdminMutation, useCan } from '../../hooks'
import { fetchEventQuotas, saveEventQuota, type EventQuotaRow } from '../../services/catalog'
import { AdminModal, NumberInput } from '../Dialogs'
import { Thumb } from '../Thumb'

/** Ventes cumulées d'un événement */
export function ticketTotals(ev: PdEvent) {
  const sold = ev.ticketTypes.reduce((s, tt) => s + tt.sold, 0)
  const capacity = ev.ticketTypes.reduce((s, tt) => s + tt.capacity, 0)
  const revenue = ev.ticketTypes.reduce((s, tt) => s + tt.sold * tt.price, 0)
  return { sold, capacity, revenue }
}

// Fiche événement en panneau : informations, billetterie, quotas d'hébergements dédiés
export function EventPanel({ event, open, onClose }: { event: PdEvent | undefined; open: boolean; onClose: () => void }) {
  return (
    <AdminModal open={open && Boolean(event)} onClose={onClose} title={event?.title ?? ''} description={event ? `${event.venue} · ${event.city}` : undefined} size="lg">
      {event && <EventPanelBody event={event} />}
    </AdminModal>
  )
}

function EventPanelBody({ event: ev }: { event: PdEvent }) {
  const { t } = useTranslation('admin')
  const totals = ticketTotals(ev)

  return (
    <div className="space-y-6">
      <div className="flex items-start gap-4">
        <Thumb src={ev.coverUrl} className="size-20" />
        <DescriptionList
          className="flex-1"
          items={[
            { label: t('common.status'), value: <StatusBadge family="event" status={ev.status} /> },
            { label: t('events.columns.category'), value: t(`common:domain.eventCategories.${ev.category}`) },
            { label: t('events.columns.start'), value: formatDateTime(ev.startAt) },
            { label: t('events.columns.end'), value: formatDateTime(ev.endAt) },
            { label: t('events.columns.organizer'), value: ev.organizerName },
            { label: t('events.columns.featured'), value: ev.featured ? t('common.yes') : t('common.no') },
          ]}
        />
      </div>

      {ev.reviewNote && (
        <Alert tone="warning" title={t('events.reviewNote')}>
          {ev.reviewNote}
        </Alert>
      )}

      <section>
        <h3 className="font-display text-base font-bold text-navy-700">{t('events.ticketing.title')}</h3>
        <p className="mt-1 text-sm text-navy-400">
          {t('events.ticketing.summary', { sold: formatNumber(totals.sold), capacity: formatNumber(totals.capacity), revenue: formatAmount(totals.revenue) })}
        </p>
        <ul className="mt-4 space-y-4">
          {ev.ticketTypes.map((tt) => (
            <li key={tt.id}>
              <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
                <span className="font-semibold text-navy-700">
                  {tt.name} <span className="font-normal text-navy-400">· {tt.price ? formatAmount(tt.price) : t('events.ticketing.free')}</span>
                </span>
                <span className="text-navy-500">
                  {formatNumber(tt.sold)} / {formatNumber(tt.capacity)} ({formatPercent(tt.capacity ? tt.sold / tt.capacity : 0)})
                </span>
              </div>
              <ProgressBar
                className="mt-2"
                value={tt.sold}
                max={tt.capacity}
                tone={tt.sold >= tt.capacity ? 'brand' : tt.sold / tt.capacity > 0.8 ? 'warning' : 'navy'}
                label={tt.name}
              />
              <p className="mt-1 text-xs text-navy-400">{t('events.ticketing.revenue', { amount: formatAmount(tt.sold * tt.price) })}</p>
            </li>
          ))}
        </ul>
      </section>

      <QuotasSection event={ev} />
    </div>
  )
}

function QuotasSection({ event: ev }: { event: PdEvent }) {
  const { t } = useTranslation('admin')
  const query = useQuery({ queryKey: [ADMIN_QK, 'events', ev.id, 'quotas'], queryFn: () => fetchEventQuotas(ev.id) })
  const total = query.data?.reduce((s, r) => s + r.rooms, 0) ?? 0

  return (
    <section>
      <h3 className="font-display text-base font-bold text-navy-700">{t('events.quotas.title')}</h3>
      <p className="mt-1 text-sm text-navy-400">{t('events.quotas.subtitle', { city: ev.city, count: total })}</p>
      {query.isPending ? (
        <Skeleton className="mt-4 h-24 w-full" />
      ) : !query.data?.length ? (
        <p className="mt-4 rounded-xl bg-surface p-4 text-sm text-navy-500">{t('events.quotas.empty', { city: ev.city })}</p>
      ) : (
        <ul className="mt-4 divide-y divide-navy-50 rounded-xl ring-1 ring-navy-100">
          {query.data.map((row) => (
            <QuotaRow key={row.establishmentId} eventId={ev.id} row={row} />
          ))}
        </ul>
      )}
      <p className="mt-2 text-xs text-navy-400">{t('common.demoLocal')}</p>
    </section>
  )
}

function QuotaRow({ eventId, row }: { eventId: string; row: EventQuotaRow }) {
  const { t } = useTranslation('admin')
  const can = useCan()
  const [value, setValue] = useState(String(row.rooms))
  const mutation = useAdminMutation(saveEventQuota, { success: t('events.quotas.saved', { name: row.establishmentName }) })
  const rooms = Number(value)
  const invalid = !Number.isFinite(rooms) || rooms < 0
  const changed = !invalid && rooms !== row.rooms

  return (
    <li className="flex flex-col gap-3 p-3 sm:flex-row sm:items-center">
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-navy-700">{row.establishmentName}</p>
        <p className="text-xs text-navy-400">{t('common:domain.guests', { count: row.capacity })}</p>
      </div>
      {can('catalog', 'manage') ? (
        <div className="flex items-center gap-2">
          <NumberInput
            min={0}
            step={1}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            aria-label={t('events.quotas.rooms', { name: row.establishmentName })}
            aria-invalid={invalid}
            className="h-9 w-24"
          />
          <Button size="sm" variant="outline" disabled={!changed} loading={mutation.isPending} onClick={() => mutation.mutate({ eventId, establishmentId: row.establishmentId, rooms })}>
            {t('common:actions.save')}
          </Button>
        </div>
      ) : (
        <span className="text-sm font-semibold text-navy-700">{t('events.quotas.roomsCount', { count: row.rooms })}</span>
      )}
    </li>
  )
}
