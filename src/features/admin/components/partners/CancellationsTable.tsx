import { faHandHoldingHeart, faScaleBalanced } from '@fortawesome/free-solid-svg-icons'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { DataTable, type Column } from '@/components/ui/DataTable'
import { EmptyState } from '@/components/ui/EmptyState'
import { cn } from '@/lib/cn'
import { formatAmount, formatDate } from '@/lib/format'
import { ReasonDialog } from '../Dialogs'
import { useAdminMutation, useCan, useDialog } from '../../hooks'
import { ADMIN_PATHS } from '../../nav'
import { qualifyForceMajeure, waivePenalty, type CancellationRow } from '../../services/partners'

export type PartnerCounter = { count: number; tolerance: number; blocked: boolean }

type Props = {
  rows: CancellationRow[] | undefined
  loading?: boolean
  /** Colonne « partenaire » (liste globale) */
  showPartner?: boolean
  /** Compteur actuel du partenaire, affiché dans la confirmation « force majeure » */
  counterOf: (partnerId: string) => PartnerCounter | undefined
  pageSize?: number
}

// Annulations partenaire : levée de pénalité et qualification en force majeure (CDC §10.4, §10.5)
export function CancellationsTable({ rows, loading, showPartner, counterOf, pageSize = 10 }: Props) {
  const { t } = useTranslation('admin')
  const can = useCan()
  const canManage = can('penalties', 'manage')
  const waiveDialog = useDialog<CancellationRow>()
  const forceDialog = useDialog<CancellationRow>()

  const waive = useAdminMutation(waivePenalty, { success: t('penalties.waived'), onSuccess: waiveDialog.close })
  const force = useAdminMutation(qualifyForceMajeure, { success: t('penalties.qualified'), onSuccess: forceDialog.close })

  const target = forceDialog.value
  const counter = target ? counterOf(target.partnerId) : undefined

  const columns: Column<CancellationRow>[] = [
    { key: 'at', header: t('common.date'), sortValue: (c) => c.at, cell: (c) => formatDate(c.at) },
    ...(showPartner
      ? [
          {
            key: 'partner',
            header: t('common.partner'),
            sortValue: (c: CancellationRow) => c.partnerName,
            cell: (c: CancellationRow) => (
              <Link to={ADMIN_PATHS.partner(c.partnerId)} className="font-semibold text-navy-700 hover:text-brand-600">
                {c.partnerName}
              </Link>
            ),
          },
        ]
      : []),
    {
      key: 'booking',
      header: t('penalties.columns.booking'),
      sortValue: (c) => c.bookingReference,
      cell: (c) =>
        c.bookingExists && can('bookings') ? (
          <Link to={ADMIN_PATHS.booking(c.bookingId)} className="font-mono text-sm font-semibold text-navy-700 hover:text-brand-600">
            {c.bookingReference}
          </Link>
        ) : (
          <span className="font-mono text-sm">{c.bookingReference}</span>
        ),
    },
    { key: 'reason', header: t('common.reason'), hideBelow: 'md', className: 'max-w-xs', cell: (c) => <span className="line-clamp-2 text-navy-500">{c.reason}</span> },
    {
      key: 'penalty',
      header: t('penalties.columns.penalty'),
      align: 'right',
      sortValue: (c) => c.penalty,
      cell: (c) => <span className={cn('font-semibold', c.penaltyWaived && 'text-navy-300 line-through')}>{formatAmount(c.penalty)}</span>,
    },
    {
      key: 'flags',
      header: t('penalties.columns.flags'),
      hideBelow: 'sm',
      cell: (c) => (
        <div className="flex flex-wrap gap-1.5">
          {c.forceMajeure && <Badge tone="info">{t('penalties.flags.forceMajeure')}</Badge>}
          {c.penaltyWaived && <Badge tone="success">{t('penalties.flags.waived')}</Badge>}
          {!c.inWindow && <Badge tone="neutral">{t('penalties.flags.outsideWindow')}</Badge>}
          {c.inWindow && !c.forceMajeure && <Badge tone="warning">{t('penalties.flags.counted')}</Badge>}
        </div>
      ),
    },
    ...(canManage
      ? [
          {
            key: 'actions',
            header: t('common.actions'),
            align: 'right' as const,
            cell: (c: CancellationRow) => (
              <div className="flex justify-end gap-2">
                {!c.penaltyWaived && c.penalty > 0 && (
                  <Button size="sm" variant="outline" icon={faHandHoldingHeart} onClick={() => waiveDialog.open(c)}>
                    {t('penalties.actions.waive')}
                  </Button>
                )}
                {!c.forceMajeure && (
                  <Button size="sm" variant="outline" icon={faScaleBalanced} onClick={() => forceDialog.open(c)}>
                    {t('penalties.actions.forceMajeure')}
                  </Button>
                )}
              </div>
            ),
          },
        ]
      : []),
  ]

  return (
    <>
      <DataTable
        rows={rows}
        columns={columns}
        rowKey={(c) => c.id}
        loading={loading}
        pageSize={pageSize}
        empty={<EmptyState title={t('penalties.noCancellations')} className="py-8" />}
      />

      <ReasonDialog
        open={waiveDialog.isOpen}
        onClose={waiveDialog.close}
        onConfirm={(reason) => waiveDialog.value && waive.mutate({ id: waiveDialog.value.id, reason })}
        title={t('penalties.dialogs.waiveTitle', { ref: waiveDialog.value?.bookingReference })}
        confirmLabel={t('penalties.actions.waive')}
        loading={waive.isPending}
      >
        {waiveDialog.value && t('penalties.dialogs.waiveBody', { amount: formatAmount(waiveDialog.value.penalty), partner: waiveDialog.value.partnerName })}
      </ReasonDialog>

      <ReasonDialog
        open={forceDialog.isOpen}
        onClose={forceDialog.close}
        onConfirm={(reason) => target && force.mutate({ id: target.id, reason })}
        title={t('penalties.dialogs.forceTitle', { ref: target?.bookingReference })}
        confirmLabel={t('penalties.actions.forceMajeure')}
        loading={force.isPending}
      >
        {target && (
          <div className="space-y-2">
            <p>{t('penalties.dialogs.forceBody', { amount: formatAmount(target.penalty) })}</p>
            {counter &&
              (target.inWindow ? (
                <p className="font-semibold text-navy-700">
                  {t('penalties.dialogs.forceCounter', {
                    partner: target.partnerName,
                    from: counter.count,
                    to: Math.max(0, counter.count - 1),
                    tolerance: counter.tolerance,
                  })}
                </p>
              ) : (
                <p>{t('penalties.dialogs.forceOutside')}</p>
              ))}
            {counter?.blocked && <p className="text-amber-700">{t('penalties.dialogs.forceBlockedHint')}</p>}
          </div>
        )}
      </ReasonDialog>
    </>
  )
}
