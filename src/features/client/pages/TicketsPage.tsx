import { faCalendarPlus } from '@fortawesome/free-regular-svg-icons'
import { faBan, faCalendarCheck, faClockRotateLeft, faLocationDot, faTicket, faXmark } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useCurrentUser } from '@/auth/AuthProvider'
import { StatusBadge } from '@/components/ui/Badge'
import { Button, buttonClass } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { EmptyState } from '@/components/ui/EmptyState'
import { PageHeader } from '@/components/ui/PageHeader'
import { QueryState } from '@/components/ui/QueryState'
import { Skeleton } from '@/components/ui/Skeleton'
import { StatCard, StatGrid } from '@/components/ui/StatCard'
import { Tabs } from '@/components/ui/Tabs'
import { useToast } from '@/components/ui/Toast'
import { cn } from '@/lib/cn'
import { SITE_URL } from '@/lib/env'
import { formatAmount, formatDateTime, formatNumber } from '@/lib/format'
import { AmountRows } from '../components/AmountRows'
import { Cover } from '../components/Cover'
import { QrCode } from '../components/QrCode'
import { buildIcs, downloadFile } from '../lib/download'
import { clientKeys, notificationsKey } from '../services/keys'
import { canCancelTicket, cancelTicket, fetchMyTickets, ticketRefundAmount, type MyTicket } from '../services/tickets'

type TicketTab = 'upcoming' | 'past' | 'cancelled'

const ticketTab = (tk: MyTicket, now: Date): TicketTab =>
  tk.status === 'cancelled' || tk.status === 'refunded' ? 'cancelled' : tk.status === 'used' || new Date(tk.eventEndAt ?? tk.eventStartAt) < now ? 'past' : 'upcoming'

// Mes billets (CDC §11.3, §13.3) : e-billets avec code QR, ajout au calendrier, annulation
export function TicketsPage() {
  const { t } = useTranslation('client')
  const user = useCurrentUser()
  const toast = useToast()
  const queryClient = useQueryClient()
  const [tab, setTab] = useState<TicketTab>('upcoming')
  const [toCancel, setToCancel] = useState<MyTicket | null>(null)
  const closeCancel = useCallback(() => setToCancel(null), [])
  const query = useQuery({ queryKey: clientKeys.tickets(user.id), queryFn: () => fetchMyTickets(user.id) })

  // Total + répartition par onglet (à venir / passés / annulés), sur tous les billets
  const stats = useMemo(() => {
    if (!query.data) return null
    const now = new Date()
    const byTab = (k: TicketTab) => query.data.filter((tk) => ticketTab(tk, now) === k)
    const upcoming = byTab('upcoming')
    const past = byTab('past')
    return {
      total: query.data.length,
      spent: query.data.filter((tk) => tk.status === 'valid' || tk.status === 'used').reduce((s, tk) => s + tk.total, 0),
      upcoming: upcoming.length,
      nextEvent: upcoming.reduce<string | undefined>((min, tk) => (!min || tk.eventStartAt < min ? tk.eventStartAt : min), undefined),
      past: past.length,
      used: past.filter((tk) => tk.status === 'used').length,
      cancelled: byTab('cancelled').length,
    }
  }, [query.data])

  const cancel = useMutation({
    mutationFn: (id: string) => cancelTicket(user.id, id),
    onSuccess: () => {
      setToCancel(null)
      void queryClient.invalidateQueries({ queryKey: clientKeys.all(user.id) })
      void queryClient.invalidateQueries({ queryKey: notificationsKey(user.id) })
      toast.success(t('tickets.cancelled'))
    },
    onError: () => toast.error(t('errors.generic')),
  })

  const addToCalendar = (tk: MyTicket) => {
    const ics = buildIcs({
      uid: tk.reference,
      title: tk.eventTitle,
      start: tk.eventStartAt,
      end: tk.eventEndAt,
      location: `${tk.venue}, ${tk.city}`,
      description: t('tickets.icsDescription', { type: tk.ticketTypeName, quantity: tk.quantity, reference: tk.reference }),
    })
    downloadFile(`${tk.reference}.ics`, ics, 'text/calendar;charset=utf-8')
    toast.success(t('tickets.calendarDownloaded'))
  }

  return (
    <>
      <PageHeader title={t('tickets.title')} subtitle={t('tickets.subtitle')} />
      <StatGrid>
        <StatCard
          label={t('tickets.stats.total')}
          value={stats ? formatNumber(stats.total) : '—'}
          icon={faTicket}
          hint={stats && t('tickets.stats.totalHint', { amount: formatAmount(stats.spent) })}
          accent="navy"
        />
        <StatCard
          label={t('tickets.stats.upcoming')}
          value={stats ? formatNumber(stats.upcoming) : '—'}
          icon={faCalendarCheck}
          hint={stats && (stats.nextEvent ? t('tickets.stats.nextEvent', { date: formatDateTime(stats.nextEvent) }) : t('tickets.stats.noUpcoming'))}
          accent="turquoise"
        />
        <StatCard
          label={t('tickets.stats.past')}
          value={stats ? formatNumber(stats.past) : '—'}
          icon={faClockRotateLeft}
          hint={stats && t('tickets.stats.pastHint', { count: stats.used })}
          accent="amber"
        />
        <StatCard label={t('tickets.stats.cancelled')} value={stats ? formatNumber(stats.cancelled) : '—'} icon={faBan} hint={t('tickets.stats.cancelledHint')} accent="brand" />
      </StatGrid>
      <QueryState query={query} skeleton={<Skeleton className="h-64 w-full rounded-2xl" />}>
        {(list) => {
          const now = new Date()
          const visible = list.filter((tk) => ticketTab(tk, now) === tab)
          if (tab === 'upcoming') visible.reverse()
          return (
            <>
              <Tabs
                className="mb-5"
                value={tab}
                onChange={setTab}
                items={(['upcoming', 'past', 'cancelled'] as const).map((k) => ({ key: k, label: t(`tickets.tabs.${k}`), count: list.filter((tk) => ticketTab(tk, now) === k).length }))}
              />
              {visible.length === 0 ? (
                <Card>
                  <EmptyState
                    icon={faTicket}
                    title={t(`tickets.empty.${tab}`)}
                    action={
                      tab === 'upcoming' && (
                        <a href={`${SITE_URL}/evenements`} className={buttonClass({})}>
                          {t('tickets.browse')}
                        </a>
                      )
                    }
                  />
                </Card>
              ) : (
                <ul className="space-y-5">
                  {visible.map((tk) => (
                    <li key={tk.id}>
                      <TicketCard ticket={tk} onCalendar={() => addToCalendar(tk)} onCancel={canCancelTicket(tk, now) ? () => setToCancel(tk) : undefined} />
                    </li>
                  ))}
                </ul>
              )}
            </>
          )
        }}
      </QueryState>

      <ConfirmDialog
        open={Boolean(toCancel)}
        onClose={closeCancel}
        onConfirm={() => toCancel && cancel.mutate(toCancel.id)}
        title={t('tickets.cancelTitle')}
        confirmLabel={t('tickets.cancelConfirm')}
        tone="danger"
        loading={cancel.isPending}
      >
        {toCancel && (
          <div className="space-y-4">
            <p className="text-sm text-navy-500">{t('tickets.cancelIntro', { event: toCancel.eventTitle, count: toCancel.quantity })}</p>
            <AmountRows
              className="rounded-2xl bg-surface p-4"
              rows={[
                { label: t('cancel.paid'), amount: toCancel.total },
                { label: t('cancel.serviceFee'), amount: toCancel.serviceFee, sign: '−', tone: 'muted' },
                { label: t('cancel.refund'), amount: ticketRefundAmount(toCancel), strong: true, tone: 'success' },
              ]}
            />
            <p className="text-xs text-navy-400">{t('tickets.cancelNote')}</p>
          </div>
        )}
      </ConfirmDialog>
    </>
  )
}

function TicketCard({ ticket: tk, onCalendar, onCancel }: { ticket: MyTicket; onCalendar: () => void; onCancel?: () => void }) {
  const { t } = useTranslation('client')
  const valid = tk.status === 'valid'
  return (
    <article className="flex overflow-hidden rounded-3xl bg-white shadow-card ring-1 ring-navy-100/40 max-md:flex-col" aria-label={t('tickets.ticketLabel', { event: tk.eventTitle })}>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex gap-4 p-4 sm:p-5">
          <Cover src={tk.coverUrl} className="size-20 shrink-0 rounded-xl sm:size-24" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-xs font-semibold tracking-wide text-navy-400 uppercase">{tk.reference}</p>
              <StatusBadge family="ticket" status={tk.status} />
            </div>
            <h3 className="mt-1 font-display text-lg font-bold text-navy-700">{tk.eventTitle}</h3>
            <p className="mt-0.5 text-sm font-medium text-navy-600">{formatDateTime(tk.eventStartAt)}</p>
            <p className="mt-0.5 flex items-center gap-1.5 text-sm text-navy-400">
              <FontAwesomeIcon icon={faLocationDot} className="text-xs" />
              {tk.venue}, {tk.city}
            </p>
          </div>
        </div>
        <dl className="grid grid-cols-3 gap-3 border-t border-dashed border-navy-100 px-4 py-3 text-sm sm:px-5">
          <div>
            <dt className="text-xs text-navy-400">{t('tickets.category')}</dt>
            <dd className="font-semibold text-navy-700">{tk.ticketTypeName}</dd>
          </div>
          <div>
            <dt className="text-xs text-navy-400">{t('tickets.quantity')}</dt>
            <dd className="font-semibold text-navy-700">{tk.quantity}</dd>
          </div>
          <div>
            <dt className="text-xs text-navy-400">{t('common:domain.total')}</dt>
            <dd className="font-semibold text-navy-700">{formatAmount(tk.total)}</dd>
          </div>
        </dl>
        {(valid || onCancel) && (
          <div className="mt-auto flex flex-wrap gap-2 border-t border-navy-50 px-4 py-3 sm:px-5">
            {valid && (
              <Button size="sm" variant="outline" icon={faCalendarPlus} onClick={onCalendar}>
                {t('tickets.addToCalendar')}
              </Button>
            )}
            {onCancel && (
              <Button size="sm" variant="ghost" icon={faXmark} onClick={onCancel} className="text-red-600 hover:bg-red-50 hover:text-red-700">
                {t('tickets.cancel')}
              </Button>
            )}
          </div>
        )}
      </div>
      {/* Talon du billet : code QR à présenter à l'entrée */}
      <div
        className={cn(
          'flex shrink-0 flex-col items-center justify-center gap-2 border-navy-100 bg-mist-blue p-5 max-md:border-t max-md:border-dashed md:w-56 md:border-l md:border-dashed',
          !valid && 'opacity-50 grayscale',
        )}
      >
        <QrCode value={tk.qrCode} label={t('tickets.qrLabel', { code: tk.qrCode })} className="size-36 rounded-lg text-navy-800" />
        <p className="font-mono text-xs tracking-wider text-navy-500">{tk.qrCode}</p>
        {valid && <p className="text-center text-xs text-navy-400">{t('tickets.qrHint')}</p>}
      </div>
    </article>
  )
}
