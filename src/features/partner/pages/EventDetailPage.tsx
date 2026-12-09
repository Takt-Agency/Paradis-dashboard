import { faBan, faCoins, faFileCsv, faLocationDot, faPen, faQrcode, faTicket, faUsers } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router-dom'
import { AUTH_QUERY_KEY } from '@/auth/AuthProvider'
import { Checkbox, TextArea } from '@/components/forms/inputs'
import { Alert } from '@/components/ui/Alert'
import { StatusBadge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { DataTable, type Column } from '@/components/ui/DataTable'
import { EmptyState } from '@/components/ui/EmptyState'
import { PageHeader } from '@/components/ui/PageHeader'
import { ProgressBar } from '@/components/ui/ProgressBar'
import { Skeleton } from '@/components/ui/Skeleton'
import { StatCard } from '@/components/ui/StatCard'
import { useToast } from '@/components/ui/Toast'
import type { Ticket } from '@/domain/types'
import { formatAmount, formatDate, formatDateRange, formatDateTime, formatNumber, formatPercent } from '@/lib/format'
import { AccessHint } from '../components/AccessHint'
import { LinkButton } from '../components/LinkButton'
import { NotFoundCard } from '../components/NotFoundCard'
import { usePartnerAccess } from '../hooks/usePartnerAccess'
import { downloadCsv } from '../lib/csv'
import { errorMessage } from '../lib/errors'
import { PARTNER_PATHS } from '../nav'
import { cancelEvent, eventTotals, fetchEvent, fetchEventTickets } from '../services/events'

// Détail d'un événement : ventes, jauge, participants (export CSV), annulation (CDC §11.4, §15.3)
export function EventDetailPage() {
  const { t } = useTranslation('partner')
  const { id = '' } = useParams()
  const toast = useToast()
  const queryClient = useQueryClient()
  const { user, canEdit, editHint } = usePartnerAccess()
  const [cancelOpen, setCancelOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [forceMajeure, setForceMajeure] = useState(false)
  const reasonValid = reason.trim().length >= 3
  const query = useQuery({ queryKey: ['partner', 'event', user.id, id], queryFn: () => fetchEvent(user.id, id) })
  const ticketsQuery = useQuery({ queryKey: ['partner', 'eventTickets', user.id, id], queryFn: () => fetchEventTickets(user.id, id), enabled: Boolean(query.data) })

  const cancel = useMutation({
    mutationFn: () => cancelEvent(user.id, id, { reason: reason.trim(), forceMajeure }),
    onSuccess: async (res) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['partner'] }),
        queryClient.invalidateQueries({ queryKey: ['notifications'] }),
        queryClient.invalidateQueries({ queryKey: AUTH_QUERY_KEY }),
      ])
      setCancelOpen(false)
      setReason('')
      setForceMajeure(false)
      toast.success(
        res.penalty > 0
          ? t('events.cancel.doneWithPenalty', { count: res.refunded, amount: formatAmount(res.amount), penalty: formatAmount(res.penalty) })
          : t('events.cancel.done', { count: res.refunded, amount: formatAmount(res.amount) }),
      )
      if (res.blocked) toast.error(t('events.cancel.blockedToast'))
    },
    onError: (err) => toast.error(errorMessage(t, err)),
  })

  if (query.isPending) return <Skeleton className="h-96 w-full" />
  const e = query.data
  if (!e) {
    return (
      <>
        <PageHeader title={t('events.title')} breadcrumb={[{ label: t('events.title'), to: PARTNER_PATHS.events }]} />
        <NotFoundCard backTo={PARTNER_PATHS.events} />
      </>
    )
  }

  const totals = eventTotals(e)
  const tickets = ticketsQuery.data ?? []
  const valid = tickets.filter((tk) => tk.status === 'valid')
  const refundTotal = valid.reduce((s, tk) => s + tk.total, 0)
  const cancellable = !['cancelled', 'ended'].includes(e.status)
  const editable = cancellable

  function exportCsv() {
    downloadCsv(
      `participants-${e!.title.toLowerCase().replace(/[^a-z0-9]+/gi, '-')}.csv`,
      [t('events.participants.reference'), t('events.participants.holder'), t('events.participants.type'), t('events.participants.quantity'), t('events.participants.total'), t('events.participants.status'), t('events.participants.purchasedAt')],
      tickets.map((tk) => [tk.reference, tk.holderName, tk.ticketTypeName, tk.quantity, tk.total, t(`common:status.ticket.${tk.status}`), formatDateTime(tk.purchasedAt)]),
    )
  }

  const columns: Column<Ticket>[] = [
    { key: 'reference', header: t('events.participants.reference'), sortValue: (tk) => tk.reference, cell: (tk) => <span className="font-semibold text-navy-700">{tk.reference}</span> },
    { key: 'holder', header: t('events.participants.holder'), sortValue: (tk) => tk.holderName, cell: (tk) => tk.holderName },
    { key: 'type', header: t('events.participants.type'), cell: (tk) => tk.ticketTypeName, hideBelow: 'md' },
    { key: 'quantity', header: t('events.participants.quantity'), cell: (tk) => tk.quantity, align: 'center', hideBelow: 'sm' },
    { key: 'total', header: t('events.participants.total'), cell: (tk) => formatAmount(tk.total), align: 'right', hideBelow: 'lg' },
    { key: 'purchasedAt', header: t('events.participants.purchasedAt'), sortValue: (tk) => tk.purchasedAt, cell: (tk) => formatDate(tk.purchasedAt), hideBelow: 'lg' },
    { key: 'status', header: t('events.participants.status'), cell: (tk) => <StatusBadge family="ticket" status={tk.status} /> },
  ]

  return (
    <>
      <PageHeader
        title={e.title}
        breadcrumb={[{ label: t('events.title'), to: PARTNER_PATHS.events }, { label: e.title }]}
        subtitle={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <StatusBadge family="event" status={e.status} />
            <span>{formatDateRange(e.startAt, e.endAt)}</span>
            <span>
              <FontAwesomeIcon icon={faLocationDot} className="mr-1 text-xs" />
              {e.venue}, {e.city}
            </span>
          </span>
        }
        actions={
          <>
            {editable && (
              <LinkButton to={PARTNER_PATHS.editEvent(e.id)} variant="outline" icon={faPen} disabled={!canEdit} title={editHint}>
                {t('common:actions.edit')}
              </LinkButton>
            )}
            {e.status === 'published' && (
              <LinkButton to={PARTNER_PATHS.ticketControl} variant="outline" icon={faQrcode} disabled={!canEdit} title={editHint}>
                {t('nav.ticketControl')}
              </LinkButton>
            )}
            {cancellable && (
              <Button variant="danger" icon={faBan} onClick={() => setCancelOpen(true)} disabled={!canEdit} title={editHint}>
                {t('events.cancel.button')}
              </Button>
            )}
          </>
        }
      />

      <div className="mb-6 space-y-3">
        {e.reviewNote && (
          <Alert tone="danger" title={t('form.reviewNoteTitle')}>
            {e.reviewNote}
          </Alert>
        )}
        {e.status === 'cancelled' && <Alert tone="danger">{t('events.cancel.cancelledNotice')}</Alert>}
        <AccessHint>{editHint}</AccessHint>
      </div>

      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <StatCard
            label={t('events.stats.sold')}
            value={`${formatNumber(totals.sold)} / ${formatNumber(totals.capacity)}`}
            icon={faTicket}
            hint={formatPercent(totals.capacity ? totals.sold / totals.capacity : 0)}
          />
          <StatCard label={t('events.stats.revenue')} value={e.isFree ? t('events.free') : formatAmount(totals.revenue)} icon={faCoins} hint={t('events.stats.revenueHint')} />
          <StatCard label={t('events.stats.orders')} value={tickets.length} icon={faUsers} hint={t('events.stats.salesEnd', { date: formatDateTime(e.salesEndAt) })} />
        </div>

        <Card>
          <CardHeader title={t('events.sales.title')} />
          <CardBody className="space-y-5">
            <div>
              <div className="mb-1.5 flex justify-between text-sm">
                <span className="font-semibold text-navy-700">{t('events.sales.gauge')}</span>
                <span className="text-navy-500">{t('events.sold', { sold: formatNumber(totals.sold), capacity: formatNumber(totals.capacity) })}</span>
              </div>
              <ProgressBar value={totals.sold} max={totals.capacity} tone={totals.sold >= totals.capacity ? 'brand' : 'navy'} className="h-3" label={t('events.sales.gauge')} />
            </div>
            <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {e.ticketTypes.map((tt) => (
                <li key={tt.id} className="rounded-2xl bg-surface p-4">
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="font-semibold text-navy-700">{tt.name}</p>
                    <p className="text-sm text-navy-500">{tt.price ? formatAmount(tt.price) : t('events.free')}</p>
                  </div>
                  <p className="mt-2 text-xs text-navy-400">{t('events.sold', { sold: formatNumber(tt.sold), capacity: formatNumber(tt.capacity) })}</p>
                  <ProgressBar value={tt.sold} max={tt.capacity} tone={tt.sold >= tt.capacity ? 'brand' : 'navy'} className="mt-1.5" label={tt.name} />
                  <p className="mt-2 text-sm font-semibold text-navy-700">{formatAmount(tt.sold * tt.price)}</p>
                </li>
              ))}
            </ul>
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title={t('events.participants.title')}
            subtitle={t('events.participants.subtitle', { count: tickets.length })}
            action={
              <Button size="sm" variant="outline" icon={faFileCsv} onClick={exportCsv} disabled={tickets.length === 0}>
                {t('common:actions.export')}
              </Button>
            }
          />
          <div className="mt-4">
            <DataTable rows={ticketsQuery.data} loading={ticketsQuery.isPending} columns={columns} rowKey={(tk) => tk.id} empty={<EmptyState icon={faUsers} title={t('events.participants.empty')} />} />
          </div>
        </Card>
      </div>

      <ConfirmDialog
        open={cancelOpen}
        onClose={() => setCancelOpen(false)}
        onConfirm={() => reasonValid && cancel.mutate()}
        loading={cancel.isPending}
        disabled={!reasonValid}
        tone="danger"
        title={t('events.cancel.title', { title: e.title })}
        confirmLabel={t('events.cancel.confirm')}
      >
        <div className="space-y-3 text-sm text-navy-600">
          <p>{t('events.cancel.body')}</p>
          <p className="text-xs text-navy-500">{t('events.cancel.penaltyNotice')}</p>
          <dl className="space-y-2 rounded-2xl bg-surface p-4">
            <div className="flex justify-between gap-3">
              <dt>{t('events.cancel.tickets')}</dt>
              <dd className="font-semibold text-navy-700">{valid.length}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt>{t('events.cancel.refundTotal')}</dt>
              <dd className="font-semibold text-navy-700">{formatAmount(refundTotal)}</dd>
            </div>
          </dl>
          <TextArea
            label={t('events.cancel.reason')}
            required
            rows={3}
            maxLength={500}
            value={reason}
            onChange={(ev) => setReason(ev.target.value)}
            hint={t('events.cancel.reasonHint')}
          />
          <Checkbox
            label={t('events.cancel.forceMajeure')}
            description={t('events.cancel.forceMajeureHint')}
            checked={forceMajeure}
            onChange={(ev) => setForceMajeure(ev.target.checked)}
            className="rounded-xl bg-surface px-3 py-2"
          />
          <Alert tone="warning">{t('events.cancel.irreversible')}</Alert>
        </div>
      </ConfirmDialog>
    </>
  )
}
