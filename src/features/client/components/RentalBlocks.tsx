import { faCreditCard } from '@fortawesome/free-regular-svg-icons'
import { faArrowUpRightFromSquare, faCircleCheck, faClipboardCheck, faDoorClosed, faDoorOpen, faFilePdf, faFileSignature, faReceipt, faTriangleExclamation } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { parseISO } from 'date-fns'
import { useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { USE_MOCKS } from '@/lib/env'
import { useCurrentUser } from '@/auth/AuthProvider'
import { TextArea } from '@/components/forms/inputs'
import { Alert } from '@/components/ui/Alert'
import { Badge, StatusBadge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { DataTable } from '@/components/ui/DataTable'
import { DescriptionList } from '@/components/ui/DescriptionList'
import { EmptyState } from '@/components/ui/EmptyState'
import { useToast } from '@/components/ui/Toast'
import type { Tone } from '@/domain/statuses'
import type { Lease, LeaseAmendment, LeaseInspection, RentInstallment } from '@/domain/types'
import i18n from '@/i18n'
import { cn } from '@/lib/cn'
import { formatAmount, formatDate, formatDateTime } from '@/lib/format'
import { downloadFile } from '../lib/download'
import { clientKeys, notificationsKey } from '../services/keys'
import { errorCode } from '../services/notify'
import {
  acknowledgeInspection,
  canAcknowledgeInspection,
  canSignAmendment,
  fetchLeaseDocumentUrl,
  payRent,
  requestAmendmentSignatureCode,
  requestSignatureCode,
  signAmendment,
  signLease,
  type Receipt,
} from '../services/rentals'
import { PaymentModal } from './PaymentModal'
import { amendmentItems, SignatureModal } from './SignatureModal'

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
  const [signingAmendment, setSigningAmendment] = useState<{ lease: Lease; amendment: LeaseAmendment } | null>(null)
  const [paying, setPaying] = useState<{ rent: RentInstallment; lease?: Lease } | null>(null)
  const closeSign = useCallback(() => setSigning(null), [])
  const closeSignAmendment = useCallback(() => setSigningAmendment(null), [])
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
  const signAm = useMutation({
    mutationFn: ({ leaseId, amendmentId, code }: { leaseId: string; amendmentId: string; code: string }) => signAmendment(user.id, leaseId, amendmentId, code),
    onSuccess: () => {
      refresh()
      toast.success(t('signature.amendmentToast'))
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
      <SignatureModal
        lease={signingAmendment?.lease ?? null}
        amendment={signingAmendment?.amendment}
        onClose={closeSignAmendment}
        onRequestCode={() => requestAmendmentSignatureCode(user.id, signingAmendment!.lease.id, signingAmendment!.amendment.id)}
        onSign={(code) => signAm.mutateAsync({ leaseId: signingAmendment!.lease.id, amendmentId: signingAmendment!.amendment.id, code })}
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

  return {
    openSign: setSigning,
    openSignAmendment: (lease: Lease, amendment: LeaseAmendment) => setSigningAmendment({ lease, amendment }),
    openPay: (rent: RentInstallment, lease?: Lease) => setPaying({ rent, lease }),
    modals,
  }
}

/** Contrat PDF : mode API → URL temporaire du document généré par le back-end ; démo → fichier texte */
export function useDownloadContract() {
  const { t } = useTranslation('client')
  const user = useCurrentUser()
  const toast = useToast()
  return async (l: Lease) => {
    if (USE_MOCKS) {
      downloadFile(
        `${l.number}.txt`,
        [
          t('documents.leaseTitle'),
          '',
          `${t('rentals.contract')} : ${l.number}`,
          `${t('rentals.property')} : ${l.listingTitle}`,
          `${t('rentals.landlord')} : ${l.landlordName}`,
          `${t('rentals.tenant')} : ${l.tenantName}`,
          `${t('rentals.period')} : ${formatDate(l.startDate)} – ${formatDate(l.endDate)}`,
          `${t('rentals.rent')} : ${formatAmount(l.rent)}`,
          `${t('rentals.charges')} : ${formatAmount(l.charges)}`,
          `${t('rentals.deposit')} : ${formatAmount(l.deposit)}`,
          '',
          t('documents.demoNotice'),
        ].join('\n'),
      )
      toast.success(t('documents.downloaded'))
      return
    }
    try {
      const url = await fetchLeaseDocumentUrl(user.id, l.id)
      window.open(url, '_blank', 'noopener')
    } catch (error) {
      toast.error(errorCode(error) === 'notFound' ? t('rentals.contractNotReady') : t('errors.generic'))
    }
  }
}

/** Bouton « Contrat (PDF) » : le document n'existe qu'une fois le contrat envoyé à la signature */
export function ContractButton({ lease, size = 'sm', className }: { lease: Lease; size?: 'sm' | 'md'; className?: string }) {
  const { t } = useTranslation('client')
  const download = useDownloadContract()
  const [busy, setBusy] = useState(false)
  return (
    <Button
      size={size}
      variant="outline"
      icon={faFilePdf}
      loading={busy}
      className={className}
      onClick={async () => {
        setBusy(true)
        try {
          await download(lease)
        } finally {
          setBusy(false)
        }
      }}
    >
      {t('rentals.contractPdf')}
    </Button>
  )
}

/** Bandeau de résiliation anticipée (préavis donné par le bailleur ou l'agence) */
export function TerminationAlert({ lease, className }: { lease: Lease; className?: string }) {
  const { t } = useTranslation('client')
  const term = lease.termination
  if (!term) return null
  const effective = parseISO(term.effectiveDate) < new Date()
  return (
    <Alert tone={effective ? 'info' : 'warning'} title={t(effective ? 'rentals.termination.titleDone' : 'rentals.termination.title', { date: formatDate(term.effectiveDate) })} className={className}>
      {term.noticeAt && <p>{t('rentals.termination.notice', { date: formatDate(term.noticeAt) })}</p>}
      {term.reason && <p>{t('rentals.termination.reason', { reason: term.reason })}</p>}
      {!effective && <p className="mt-1 text-xs opacity-80">{t('rentals.termination.hint')}</p>}
    </Alert>
  )
}

/** Avenants du contrat : signature électronique par le locataire, document PDF une fois généré */
export function AmendmentsCard({ lease, amendments, onSign }: { lease: Lease; amendments: LeaseAmendment[]; onSign: (lease: Lease, a: LeaseAmendment) => void }) {
  const { t } = useTranslation('client')
  return (
    <Card>
      <CardHeader title={t('rentals.amendments.title')} subtitle={t('rentals.amendments.subtitle')} />
      <CardBody className="pt-4">
        {amendments.length === 0 ? (
          <p className="text-sm text-navy-400">{t('rentals.amendments.none')}</p>
        ) : (
          <ul className="divide-y divide-navy-50">
            {amendments.map((a) => (
              <li key={a.id} className="space-y-3 py-4 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold tracking-wide text-navy-400 uppercase">{a.number}</p>
                    <p className="font-semibold text-navy-700">{a.description}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone="neutral" dot={false}>
                      {t(`rentals.amendments.kinds.${a.kind}`)}
                    </Badge>
                    <StatusBadge family="signature" status={a.signatureStatus} />
                  </div>
                </div>
                <DescriptionList columns={3} items={amendmentItems(a, t)} />
                {a.appliedAt && (
                  <p className="flex items-center gap-2 text-sm text-emerald-700">
                    <FontAwesomeIcon icon={faCircleCheck} />
                    {t('rentals.amendments.appliedOn', { date: formatDate(a.appliedAt) })}
                  </p>
                )}
                <div className="flex flex-wrap gap-2">
                  {canSignAmendment(a) && (
                    <Button size="sm" icon={faFileSignature} onClick={() => onSign(lease, a)}>
                      {t('rentals.sign')}
                    </Button>
                  )}
                  {a.signatureStatus === 'partiallySigned' && !canSignAmendment(a) && <p className="self-center text-sm text-navy-400">{t('rentals.amendments.waitingLandlord')}</p>}
                  {a.documentUrl && (
                    <a href={a.documentUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 text-sm font-semibold text-turquoise-600 hover:underline">
                      <FontAwesomeIcon icon={faFilePdf} />
                      {t('rentals.amendments.document')}
                    </a>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardBody>
    </Card>
  )
}

const INSPECTION_TONE: Record<LeaseInspection['status'], Tone> = { toSchedule: 'neutral', scheduled: 'info', done: 'success', disputed: 'danger' }

/** États des lieux d'entrée et de sortie : fiche en lecture seule, accord ou désaccord du locataire une fois réalisé */
export function InspectionsCard({ leaseId, inspections, loading }: { leaseId: string; inspections: LeaseInspection[]; loading?: boolean }) {
  const { t } = useTranslation('client')
  const user = useCurrentUser()
  const toast = useToast()
  const queryClient = useQueryClient()
  const [disputing, setDisputing] = useState<LeaseInspection | null>(null)
  const [note, setNote] = useState('')
  const closeDispute = useCallback(() => setDisputing(null), [])

  const ack = useMutation({
    mutationFn: ({ kind, agreed, note }: { kind: LeaseInspection['kind']; agreed: boolean; note?: string }) => acknowledgeInspection(user.id, leaseId, kind, { agreed, note }),
    onSuccess: (_, vars) => {
      setDisputing(null)
      setNote('')
      void queryClient.invalidateQueries({ queryKey: clientKeys.rentals(user.id) })
      void queryClient.invalidateQueries({ queryKey: notificationsKey(user.id) })
      toast.success(t(vars.agreed ? 'rentals.inspections.agreedToast' : 'rentals.inspections.disputedToast'))
    },
    onError: () => toast.error(t('errors.generic')),
  })

  const byKind = (kind: LeaseInspection['kind']) => inspections.find((i) => i.kind === kind)
  const kinds: LeaseInspection['kind'][] = ['entry', 'exit']

  return (
    <Card>
      <CardHeader title={t('rentals.inspections.title')} subtitle={t('rentals.inspections.subtitle')} />
      <CardBody className={cn('grid gap-4 pt-4 lg:grid-cols-2', loading && 'opacity-60')} aria-busy={loading || undefined}>
        {kinds.map((kind) => {
          const i = byKind(kind)
          const status = i?.status ?? 'toSchedule'
          return (
            <section key={kind} className="rounded-2xl bg-surface p-4 ring-1 ring-navy-100/60" aria-label={t(`rentals.inspections.${kind}`)}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="flex items-center gap-2 font-semibold text-navy-700">
                  <FontAwesomeIcon icon={kind === 'entry' ? faDoorOpen : faDoorClosed} className="text-navy-300" />
                  {t(`rentals.inspections.${kind}`)}
                </h3>
                <Badge tone={INSPECTION_TONE[status]}>{t(`rentals.inspections.status.${status}`)}</Badge>
              </div>
              <dl className="mt-3 space-y-1 text-sm text-navy-500">
                {i?.scheduledAt && status === 'scheduled' && <div>{t('rentals.inspections.scheduledAt', { date: formatDateTime(i.scheduledAt) })}</div>}
                {i?.doneAt && <div>{t('rentals.inspections.doneAt', { date: formatDateTime(i.doneAt) })}</div>}
                {!i?.scheduledAt && status === 'toSchedule' && <div>{t('rentals.inspections.toScheduleHint')}</div>}
              </dl>
              {i && i.items.length > 0 && (
                <div className="mt-3 overflow-x-auto rounded-xl bg-white ring-1 ring-navy-100/60">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-left text-xs text-navy-400">
                        <th className="px-3 py-2 font-semibold">{t('rentals.inspections.room')}</th>
                        <th className="px-3 py-2 font-semibold">{t('rentals.inspections.item')}</th>
                        <th className="px-3 py-2 font-semibold">{t('rentals.inspections.condition')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-navy-50">
                      {i.items.map((it, idx) => (
                        <tr key={`${it.room}-${it.item}-${idx}`}>
                          <td className="px-3 py-2 text-navy-500">{it.room}</td>
                          <td className="px-3 py-2 font-medium text-navy-700">
                            {it.item}
                            {it.comment && <span className="block text-xs font-normal text-navy-400">{it.comment}</span>}
                          </td>
                          <td className="px-3 py-2 text-navy-600">{t(`rentals.inspections.conditions.${it.condition}`, { defaultValue: it.condition })}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {i?.notes && <p className="mt-3 text-sm text-navy-500 italic">{i.notes}</p>}
              {i?.tenantAgreed !== undefined && (
                <p className={cn('mt-3 flex items-start gap-2 text-sm', i.tenantAgreed ? 'text-emerald-700' : 'text-red-700')}>
                  <FontAwesomeIcon icon={i.tenantAgreed ? faCircleCheck : faTriangleExclamation} className="mt-0.5" />
                  <span>
                    {t(i.tenantAgreed ? 'rentals.inspections.youAgreed' : 'rentals.inspections.youDisputed')}
                    {i.tenantNote && <span className="block text-navy-500 italic">{i.tenantNote}</span>}
                  </span>
                </p>
              )}
              {(i?.documentUrl || (i && canAcknowledgeInspection(i))) && (
                <div className="mt-4 flex flex-wrap gap-2">
                  {i.documentUrl && (
                    <a href={i.documentUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 self-center text-sm font-semibold text-turquoise-600 hover:underline">
                      <FontAwesomeIcon icon={faArrowUpRightFromSquare} className="text-xs" />
                      {t('rentals.inspections.report')}
                    </a>
                  )}
                  {canAcknowledgeInspection(i) && (
                    <>
                      <Button size="sm" icon={faClipboardCheck} loading={ack.isPending && ack.variables?.kind === kind && ack.variables.agreed} onClick={() => ack.mutate({ kind, agreed: true })}>
                        {t('rentals.inspections.agree')}
                      </Button>
                      <Button size="sm" variant="ghost" className="text-red-600 hover:bg-red-50 hover:text-red-700" onClick={() => setDisputing(i)}>
                        {t('rentals.inspections.dispute')}
                      </Button>
                    </>
                  )}
                </div>
              )}
            </section>
          )
        })}
      </CardBody>

      <ConfirmDialog
        open={Boolean(disputing)}
        onClose={closeDispute}
        onConfirm={() => disputing && ack.mutate({ kind: disputing.kind, agreed: false, note })}
        title={t('rentals.inspections.disputeTitle')}
        confirmLabel={t('rentals.inspections.disputeConfirm')}
        tone="danger"
        loading={ack.isPending}
        disabled={note.trim().length < 3}
      >
        <div className="space-y-4">
          <p className="text-sm text-navy-500">{t('rentals.inspections.disputeIntro')}</p>
          <TextArea label={t('rentals.inspections.disputeNote')} value={note} onChange={(e) => setNote(e.target.value)} rows={4} maxLength={2000} required placeholder={t('rentals.inspections.disputePlaceholder')} />
        </div>
      </ConfirmDialog>
    </Card>
  )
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

