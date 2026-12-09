import { faCreditCard } from '@fortawesome/free-regular-svg-icons'
import { faFileSignature, faReceipt } from '@fortawesome/free-solid-svg-icons'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { parseISO } from 'date-fns'
import { useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { USE_MOCKS } from '@/lib/env'
import { useCurrentUser } from '@/auth/AuthProvider'
import { StatusBadge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { DataTable } from '@/components/ui/DataTable'
import { EmptyState } from '@/components/ui/EmptyState'
import { useToast } from '@/components/ui/Toast'
import type { Lease, RentInstallment } from '@/domain/types'
import i18n from '@/i18n'
import { formatAmount, formatDate } from '@/lib/format'
import { downloadFile } from '../lib/download'
import { clientKeys, notificationsKey } from '../services/keys'
import { payRent, requestSignatureCode, signLease, type Receipt } from '../services/rentals'
import { PaymentModal } from './PaymentModal'
import { SignatureModal } from './SignatureModal'

/** « 2026-12 » → « décembre 2026 » */
export const formatPeriod = (period: string) =>
  new Intl.DateTimeFormat(i18n.resolvedLanguage === 'en' ? 'en-GB' : 'fr-FR', { month: 'long', year: 'numeric' }).format(parseISO(`${period}-01`))

/** Signature et paiement de loyer : état des modales partagé par « Mes locations » et le détail d'un contrat */
export function useLeaseActions() {
  const { t } = useTranslation('client')
  const user = useCurrentUser()
  const toast = useToast()
  const queryClient = useQueryClient()
  const [signing, setSigning] = useState<Lease | null>(null)
  const [paying, setPaying] = useState<{ rent: RentInstallment; lease?: Lease } | null>(null)
  const closeSign = useCallback(() => setSigning(null), [])
  const closePay = useCallback(() => setPaying(null), [])
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: clientKeys.all(user.id) })
    void queryClient.invalidateQueries({ queryKey: notificationsKey(user.id) })
  }

  const sign = useMutation({
    mutationFn: ({ id, code }: { id: string; code: string }) => signLease(user.id, id, code),
    onSuccess: () => {
      refresh()
      toast.success(t('signature.toast'))
    },
  })
  const pay = useMutation({
    mutationFn: ({ rentId, details }: { rentId: string; details: Parameters<typeof payRent>[2] }) => payRent(user.id, rentId, details),
    onSuccess: () => {
      refresh()
      toast.success(t('rentals.paidToast'))
    },
  })

  const modals = (
    <>
      <SignatureModal
        lease={signing}
        onClose={closeSign}
        onRequestCode={() => requestSignatureCode(user.id, signing!.id)}
        onSign={(code) => sign.mutateAsync({ id: signing!.id, code })}
      />
      <PaymentModal
        open={Boolean(paying)}
        onClose={closePay}
        title={t('rentals.payTitle')}
        description={paying ? `${paying.lease?.number ?? ''} · ${formatPeriod(paying.rent.period)}` : undefined}
        rows={paying ? [
          { label: t('rentals.rentAndCharges'), amount: paying.rent.amount },
          { label: t('common:domain.serviceFee'), amount: paying.rent.serviceFee },
        ] : []}
        total={paying ? paying.rent.amount + paying.rent.serviceFee : 0}
        defaultPhone={user.phone}
        onPay={(details) => pay.mutateAsync({ rentId: paying!.rent.id, details })}
      />
    </>
  )

  return { openSign: setSigning, openPay: (rent: RentInstallment, lease?: Lease) => setPaying({ rent, lease }), modals }
}

/** Téléchargement factice d'une quittance de loyer */
export function useDownloadReceipt() {
  const { t } = useTranslation('client')
  const user = useCurrentUser()
  const toast = useToast()
  return (r: Receipt) => {
    // Mode API : quittance officielle générée par le back-end (page imprimable)
    if (!USE_MOCKS && r.url.startsWith('http')) {
      window.open(r.url, '_blank', 'noopener')
      return
    }
    downloadFile(
      `quittance-${r.leaseNumber}-${r.period}.txt`,
      [
        t('documents.rentReceiptTitle'),
        '',
        `${t('rentals.contract')} : ${r.leaseNumber}`,
        `${t('rentals.tenant')} : ${user.firstName} ${user.lastName}`,
        `${t('rentals.periodLabel')} : ${formatPeriod(r.period)}`,
        `${t('rentals.amountPaid')} : ${formatAmount(r.amount)}`,
        `${t('rentals.paidOn')} : ${formatDate(r.paidAt)}`,
        '',
        t('documents.demoNotice'),
      ].join('\n'),
    )
    toast.success(t('documents.downloaded'))
  }
}

// Échéancier des loyers avec paiement de l'échéance due
export function RentSchedule({ rents, leases, onPay, onReceipt, receipts }: { rents: RentInstallment[]; leases: Lease[]; onPay: (r: RentInstallment, l?: Lease) => void; onReceipt: (r: Receipt) => void; receipts: Receipt[] }) {
  const { t } = useTranslation('client')
  const multiple = new Set(rents.map((r) => r.leaseId)).size > 1
  return (
    <DataTable
      rows={rents}
      rowKey={(r) => r.id}
      pageSize={0}
      empty={<EmptyState title={t('rentals.noRents')} />}
      columns={[
        {
          key: 'period',
          header: t('rentals.periodLabel'),
          cell: (r) => (
            <span>
              <span className="font-semibold text-navy-700 capitalize">{formatPeriod(r.period)}</span>
              {multiple && <span className="block text-xs text-navy-400">{leases.find((l) => l.id === r.leaseId)?.number}</span>}
            </span>
          ),
        },
        { key: 'due', header: t('rentals.dueDate'), cell: (r) => formatDate(r.dueDate), hideBelow: 'sm' },
        { key: 'amount', header: t('rentals.amount'), align: 'right', cell: (r) => <span className="font-semibold tabular-nums">{formatAmount(r.amount + r.serviceFee)}</span> },
        { key: 'status', header: t('rentals.status'), cell: (r) => <StatusBadge family="rent" status={r.status} />, hideBelow: 'md' },
        {
          key: 'action',
          header: t('common:table.actions'),
          align: 'right',
          cell: (r) => {
            if (r.status === 'due' || r.status === 'late')
              return (
                <Button size="sm" icon={faCreditCard} onClick={() => onPay(r, leases.find((l) => l.id === r.leaseId))}>
                  {t('rentals.pay')}
                </Button>
              )
            const receipt = receipts.find((rc) => rc.rentId === r.id)
            if (receipt)
              return (
                <Button size="sm" variant="ghost" icon={faReceipt} onClick={() => onReceipt(receipt)}>
                  <span className="max-sm:sr-only">{t('rentals.receipt')}</span>
                </Button>
              )
            return <span className="text-xs text-navy-300 md:hidden"><StatusBadge family="rent" status={r.status} /></span>
          },
        },
      ]}
    />
  )
}

/** Bouton « Signer » d'un contrat en attente de signature */
export function SignButton({ lease, onSign, className }: { lease: Lease; onSign: (l: Lease) => void; className?: string }) {
  const { t } = useTranslation('client')
  return (
    <Button size="sm" icon={faFileSignature} onClick={() => onSign(lease)} className={className}>
      {t('rentals.sign')}
    </Button>
  )
}

