import { faDownload, faShieldHalved } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useQuery } from '@tanstack/react-query'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { useParams, useSearchParams } from 'react-router-dom'
import { useCurrentUser } from '@/auth/AuthProvider'
import { Alert } from '@/components/ui/Alert'
import { StatusBadge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { DescriptionList } from '@/components/ui/DescriptionList'
import { PageHeader } from '@/components/ui/PageHeader'
import { QueryState } from '@/components/ui/QueryState'
import { Skeleton } from '@/components/ui/Skeleton'
import { useToast } from '@/components/ui/Toast'
import { formatAmount, formatDate } from '@/lib/format'
import { formatPeriod, RentSchedule, SignButton, useDownloadReceipt, useLeaseActions } from '../components/RentalBlocks'
import { downloadFile } from '../lib/download'
import { CLIENT_PATHS } from '../nav'
import { clientKeys } from '../services/keys'
import { canSign, fetchLease } from '../services/rentals'

// Détail d'un contrat de location (CDC §12.4, §13.4)
export function LeaseDetailPage() {
  const { t } = useTranslation('client')
  const { id = '' } = useParams()
  const user = useCurrentUser()
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const query = useQuery({ queryKey: [...clientKeys.rentals(user.id), id], queryFn: () => fetchLease(user.id, id), retry: false })
  const { openSign, openPay, modals } = useLeaseActions()
  const downloadReceipt = useDownloadReceipt()

  // Lien direct depuis l'accueil : ?signer=1 ouvre la signature, ?payer=<échéance> ouvre le paiement
  const data = query.data
  useEffect(() => {
    if (!data) return
    const rentId = params.get('payer')
    if (params.get('signer') && canSign(data.lease)) openSign(data.lease)
    const rent = rentId && data.rents.find((r) => r.id === rentId && r.status !== 'paid')
    if (rent) openPay(rent, data.lease)
    if (params.has('signer') || params.has('payer')) setParams({}, { replace: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data])

  return (
    <QueryState query={query} skeleton={<Skeleton className="h-96 w-full rounded-2xl" />}>
      {({ lease: l, rents, receipts }) => (
        <>
          <PageHeader
            title={l.listingTitle}
            subtitle={
              <span className="flex flex-wrap items-center gap-2">
                {l.number}
                <StatusBadge family="lease" status={l.status} />
                <StatusBadge family="signature" status={l.signatureStatus} />
              </span>
            }
            breadcrumb={[{ label: t('nav.rentals'), to: CLIENT_PATHS.rentals }, { label: l.number }]}
            actions={
              <Button
                variant="outline"
                size="sm"
                icon={faDownload}
                onClick={() => {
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
                }}
              >
                {t('rentals.downloadContract')}
              </Button>
            }
          />

          {canSign(l) && (
            <Alert tone="warning" title={t('rentals.toSignTitle')} action={<SignButton lease={l} onSign={openSign} />} className="mb-6">
              {t(l.signatureStatus === 'partiallySigned' ? 'rentals.toSignPartial' : 'rentals.toSignBody', { name: l.landlordName })}
            </Alert>
          )}

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <div className="space-y-6 lg:col-span-2">
              <Card>
                <CardHeader title={t('rentals.contractInfo')} />
                <CardBody className="pt-4">
                  <DescriptionList
                    items={[
                      { label: t('rentals.landlord'), value: l.landlordName },
                      { label: t('rentals.tenant'), value: l.tenantName },
                      { label: t('rentals.start'), value: formatDate(l.startDate) },
                      { label: t('rentals.end'), value: formatDate(l.endDate) },
                      { label: t('rentals.rent'), value: formatAmount(l.rent) },
                      { label: t('rentals.charges'), value: formatAmount(l.charges) },
                    ]}
                  />
                </CardBody>
              </Card>
              <Card>
                <CardHeader title={t('rentals.schedule')} subtitle={t('rentals.scheduleSubtitle')} />
                <CardBody className="px-0 pt-3 sm:px-0">
                  <RentSchedule rents={rents} leases={[l]} onPay={openPay} onReceipt={downloadReceipt} receipts={receipts} />
                </CardBody>
              </Card>
            </div>
            <div className="space-y-6">
              <Card>
                <CardHeader title={t('rentals.deposit')} />
                <CardBody className="pt-4 text-sm">
                  <p className="flex items-center gap-2 font-display text-2xl font-bold text-navy-700">
                    <FontAwesomeIcon icon={faShieldHalved} className="text-lg text-navy-300" />
                    {formatAmount(l.deposit)}
                  </p>
                  <p className="mt-2 text-navy-500">{l.deposit > 0 ? t('rentals.depositReturn', { date: formatDate(l.endDate) }) : t('rentals.noDeposit')}</p>
                </CardBody>
              </Card>
              <Card>
                <CardHeader title={t('rentals.receipts')} />
                <CardBody className="pt-3">
                  {receipts.length === 0 ? (
                    <p className="text-sm text-navy-400">{t('rentals.noReceipts')}</p>
                  ) : (
                    <ul className="space-y-1">
                      {receipts.map((r) => (
                        <li key={r.id} className="flex items-center justify-between gap-3 py-1.5">
                          <span className="text-sm">
                            <span className="block font-semibold text-navy-700 capitalize">{formatPeriod(r.period)}</span>
                            <span className="text-xs text-navy-400">{t('rentals.paidOnShort', { date: formatDate(r.paidAt) })}</span>
                          </span>
                          <Button size="sm" variant="ghost" icon={faDownload} onClick={() => downloadReceipt(r)}>
                            <span className="sr-only">{t('rentals.downloadReceipt', { period: formatPeriod(r.period) })}</span>
                          </Button>
                        </li>
                      ))}
                    </ul>
                  )}
                </CardBody>
              </Card>
            </div>
          </div>
          {modals}
        </>
      )}
    </QueryState>
  )
}
