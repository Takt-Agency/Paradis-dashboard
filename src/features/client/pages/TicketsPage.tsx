import { faCalendarPlus } from '@fortawesome/free-regular-svg-icons'
import { faBan, faCalendarCheck, faClockRotateLeft, faFilePdf, faLocationDot, faTicket, faXmark } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useCurrentUser } from '@/auth/AuthProvider'
import { StatusBadge } from '@/components/ui/Badge'
import { Button, buttonClass } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { ListFooter } from '@/components/ui/DataTable'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { EmptyState } from '@/components/ui/EmptyState'
import { PageHeader } from '@/components/ui/PageHeader'
import { QueryState } from '@/components/ui/QueryState'
import { Skeleton } from '@/components/ui/Skeleton'
import { StatCard, StatGrid } from '@/components/ui/StatCard'
import { Tabs } from '@/components/ui/Tabs'
import { useToast } from '@/components/ui/Toast'
import { useListParams } from '@/hooks/useListParams'
import { cn } from '@/lib/cn'
import { SITE_URL, USE_MOCKS } from '@/lib/env'
import { formatAmount, formatDateTime, formatNumber } from '@/lib/format'
import { SearchInput } from '@/components/forms/SearchInput'
import { AmountRows } from '../components/AmountRows'
import { Cover } from '../components/Cover'
import { QrCode } from '../components/QrCode'
import { buildIcs, downloadFile } from '../lib/download'
import { clientKeys, notificationsKey } from '../services/keys'
import { errorCode } from '../services/notify'
import { canCancelTicket, cancelTicket, downloadTicketReceipt, fetchMyTicketsPage, fetchMyTicketsSummary, hasTicketReceipt, ticketRefundAmount, type MyTicket } from '../services/tickets'

type TicketTab = 'upcoming' | 'past' | 'cancelled'
const TABS: TicketTab[] = ['upcoming', 'past', 'cancelled']

/** Onglet → filtres de l'API (/me/tickets?when=&status=) */
const TAB_PARAMS: Record<TicketTab, { when?: 'upcoming' | 'past'; status: string }> = {
  upcoming: { when: 'upcoming', status: 'valid' },
  past: { when: 'past', status: 'valid,used' },
  cancelled: { status: 'cancelled,refunded' },
}

// Mes billets (CDC §11.3, §13.3) : e-billets avec code QR, ajout au calendrier, annulation
export function TicketsPage() {
  const { t } = useTranslation('client')
  const user = useCurrentUser()
  const toast = useToast()
  const queryClient = useQueryClient()
  const [toCancel, setToCancel] = useState<MyTicket | null>(null)
  const closeCancel = useCallback(() => setToCancel(null), [])
  // Onglet, recherche et page dans l'URL (?onglet=past&q=…&page=2) ; la liste est paginée par l'API
  const list = useListParams({ filters: { onglet: 'upcoming' }, pageSize: 10 })
  const tab = (TABS.includes(list.filters.onglet as TicketTab) ? list.filters.onglet : 'upcoming') as TicketTab
  const apiParams = { ...list.params, onglet: undefined, ...TAB_PARAMS[tab] }
  const query = useQuery({
    queryKey: [...clientKeys.tickets(user.id), 'page', apiParams],
    queryFn: () => fetchMyTicketsPage(user.id, apiParams),
    placeholderData: keepPreviousData,
  })

  // Total + répartition par onglet (à venir / passés / annulés), sur tous les billets
  const summary = useQuery({ queryKey: [...clientKeys.tickets(user.id), 'summary'], queryFn: () => fetchMyTicketsSummary(user.id) })
  const stats = summary.data
    ? (() => {
        const s = summary.data
        const cancelled = (s.byStatus.cancelled ?? 0) + (s.byStatus.refunded ?? 0)
        return { total: s.total, upcoming: s.upcoming, past: Math.max(0, s.total - cancelled - s.upcoming), used: s.byStatus.used ?? 0, cancelled }
      })()
    : null
  const counts: Record<TicketTab, number | undefined> = { upcoming: stats?.upcoming, past: stats?.past, cancelled: stats?.cancelled }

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

  // Reçu de la commande : PDF du back-end (/me/ticket-orders/:id/receipt.pdf) ; fichier texte en démo
  const [receiptFor, setReceiptFor] = useState<string | null>(null)
  const downloadReceipt = async (tk: MyTicket) => {
    if (USE_MOCKS) {
      downloadFile(
        `recu-${tk.reference}.txt`,
        [
          t('documents.receiptTitle'),
          '',
          `${t('tickets.ticketLabel', { event: tk.eventTitle })} : ${tk.reference}`,
          `${t('tickets.category')} : ${tk.ticketTypeName} × ${tk.quantity}`,
          `${t('common:domain.serviceFee')} : ${formatAmount(tk.serviceFee)}`,
          `${t('common:domain.total')} : ${formatAmount(tk.total)}`,
          '',
          t('documents.demoNotice'),
        ].join('\n'),
      )
      toast.success(t('documents.downloaded'))
      return
    }
    setReceiptFor(tk.id)
    try {
      await downloadTicketReceipt(tk)
    } catch (error) {
      toast.error(errorCode(error) === 'invalidState' ? t('documents.notAvailable') : t('errors.generic'))
    } finally {
      setReceiptFor(null)
    }
  }

  return (
    <>
      <PageHeader title={t('tickets.title')} subtitle={t('tickets.subtitle')} />
      <StatGrid>
        <StatCard
          label={t('tickets.stats.total')}
          value={stats ? formatNumber(stats.total) : '—'}
          icon={faTicket}
          accent="navy"
        />
        <StatCard
          label={t('tickets.stats.upcoming')}
          value={stats ? formatNumber(stats.upcoming) : '—'}
          icon={faCalendarCheck}
          hint={stats && !stats.upcoming ? t('tickets.stats.noUpcoming') : undefined}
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
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Tabs value={tab} onChange={(k) => list.setFilter('onglet', k)} items={TABS.map((k) => ({ key: k, label: t(`tickets.tabs.${k}`), count: counts[k] }))} />
        <SearchInput value={list.q} onChange={list.setQ} placeholder={t('tickets.search')} className="sm:w-72" />
      </div>
      <QueryState query={query} skeleton={<Skeleton className="h-64 w-full rounded-2xl" />}>
        {(page) => {
          const now = new Date()
          return page.items.length === 0 ? (
            <Card>
              <EmptyState
                icon={faTicket}
                title={list.q ? t('common:states.noResults') : t(`tickets.empty.${tab}`)}
                action={
                  tab === 'upcoming' &&
                  !list.q && (
                    <a href={`${SITE_URL}/evenements`} className={buttonClass({})}>
                      {t('tickets.browse')}
                    </a>
                  )
                }
              />
            </Card>
          ) : (
            <>
              <ul className={cn('space-y-5 transition-opacity', query.isFetching && 'opacity-60')} aria-busy={query.isFetching || undefined}>
                {page.items.map((tk) => (
                  <li key={tk.id}>
                    <TicketCard
                      ticket={tk}
                      onCalendar={() => addToCalendar(tk)}
                      onCancel={canCancelTicket(tk, now) ? () => setToCancel(tk) : undefined}
                      onReceipt={hasTicketReceipt(tk) ? () => downloadReceipt(tk) : undefined}
                      receiptLoading={receiptFor === tk.id}
                    />
                  </li>
                ))}
              </ul>
              <ListFooter className="mt-5" total={page.total} page={list.page} pageSize={list.pageSize} onPageChange={list.setPage} onPageSizeChange={list.setPageSize} count={page.items.length} />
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

function TicketCard({ ticket: tk, onCalendar, onCancel, onReceipt, receiptLoading }: { ticket: MyTicket; onCalendar: () => void; onCancel?: () => void; onReceipt?: () => void; receiptLoading?: boolean }) {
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
        {(valid || onCancel || onReceipt) && (
          <div className="mt-auto flex flex-wrap gap-2 border-t border-navy-50 px-4 py-3 sm:px-5">
            {valid && (
              <Button size="sm" variant="outline" icon={faCalendarPlus} onClick={onCalendar}>
                {t('tickets.addToCalendar')}
              </Button>
            )}
            {onReceipt && (
              <Button size="sm" variant="outline" icon={faFilePdf} onClick={onReceipt} loading={receiptLoading}>
                {t('tickets.receiptPdf')}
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
