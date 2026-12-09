import { faBan, faBell, faCalendarXmark, faFileContract, faFilePdf, faFileSignature, faPlus, faTriangleExclamation } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert } from '@/components/ui/Alert'
import { Badge, StatusBadge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { DescriptionList } from '@/components/ui/DescriptionList'
import { EmptyState } from '@/components/ui/EmptyState'
import { PageHeader } from '@/components/ui/PageHeader'
import { QueryState } from '@/components/ui/QueryState'
import { Skeleton } from '@/components/ui/Skeleton'
import { StatCard, StatGrid } from '@/components/ui/StatCard'
import { useToast } from '@/components/ui/Toast'
import { cn } from '@/lib/cn'
import { formatAmount, formatDate, formatDateTime, formatNumber } from '@/lib/format'
import { AccessHint } from '../components/AccessHint'
import { AmendmentModal } from '../components/leases/AmendmentModal'
import { InspectionCard, INVENTORY_TONE } from '../components/leases/InspectionCard'
import { TerminationModal } from '../components/leases/TerminationModal'
import { SignatureCodeModal } from '../components/SignatureCodeModal'
import { usePartnerAccess } from '../hooks/usePartnerAccess'
import { formatMonth } from '../lib/dates'
import { errorCode, errorMessage } from '../lib/errors'
import { fetchInspections, fetchLeaseDocumentUrl, fetchMyLeases, remindRent, requestAmendmentCode, signAmendment } from '../services/rentals'
import type { LeaseAmendment, LeaseWithSchedule } from '../types'

/** Fenêtre « fin de bail proche » */
const ENDING_SOON_DAYS = 60

// Contrats du bailleur, échéanciers et impayés, avenants, résiliation, états des lieux (CDC §12.4, §15.4)
export function LeasesPage() {
  const { t } = useTranslation('partner')
  const { user, editHint } = usePartnerAccess()
  const query = useQuery({ queryKey: ['partner', 'leases', user.id], queryFn: () => fetchMyLeases(user.id) })
  const [now] = useState(() => new Date().toISOString())

  // Synthèse des baux : actifs, signatures en attente, impayés et échéances de fin
  const stats = useMemo(() => {
    const leases = query.data
    if (!leases) return undefined
    const soon = new Date(Date.parse(now) + ENDING_SOON_DAYS * 24 * 3600 * 1000).toISOString()
    const active = leases.filter((l) => l.status === 'active')
    const late = leases.flatMap((l) => l.rents.filter((r) => r.effectiveStatus === 'late'))
    return {
      total: leases.length,
      active: active.length,
      monthly: active.reduce((s, l) => s + l.rent + l.charges, 0),
      toSign: leases.filter((l) => (l.status === 'draft' || l.status === 'active') && (l.signatureStatus === 'toSign' || l.signatureStatus === 'partiallySigned')).length,
      late: late.length,
      lateAmount: late.reduce((s, r) => s + r.amount, 0),
      ending: active.filter((l) => (l.termination?.effectiveDate ?? l.endDate) >= now.slice(0, 10) && (l.termination?.effectiveDate ?? l.endDate) <= soon).length,
    }
  }, [query.data, now])

  return (
    <>
      <PageHeader title={t('leases.title')} subtitle={t('leases.subtitle')} />
      <StatGrid>
        <StatCard
          label={t('leases.stats.total')}
          value={stats ? formatNumber(stats.total) : '—'}
          icon={faFileContract}
          hint={stats ? t('leases.stats.totalHint', { active: stats.active, amount: formatAmount(stats.monthly) }) : undefined}
          accent="navy"
        />
        <StatCard
          label={t('leases.stats.toSign')}
          value={stats ? formatNumber(stats.toSign) : '—'}
          icon={faFileSignature}
          hint={t('leases.stats.toSignHint')}
          tone={stats?.toSign ? 'warning' : 'default'}
          accent="turquoise"
        />
        <StatCard
          label={t('leases.stats.late')}
          value={stats ? formatAmount(stats.lateAmount) : '—'}
          icon={faTriangleExclamation}
          hint={stats ? t('leases.stats.lateHint', { count: stats.late }) : undefined}
          tone={stats?.late ? 'danger' : 'default'}
          accent="brand"
        />
        <StatCard
          label={t('leases.stats.ending')}
          value={stats ? formatNumber(stats.ending) : '—'}
          icon={faCalendarXmark}
          hint={t('leases.stats.endingHint', { days: ENDING_SOON_DAYS })}
          tone={stats?.ending ? 'warning' : 'default'}
          accent="amber"
        />
      </StatGrid>
      <AccessHint className="mb-4">{editHint}</AccessHint>
      <QueryState query={query}>
        {(leases) => {
          const late = leases.flatMap((l) => l.rents.filter((r) => r.effectiveStatus === 'late'))
          return leases.length === 0 ? (
            <Card>
              <EmptyState icon={faFileContract} title={t('leases.empty')} />
            </Card>
          ) : (
            <div className="space-y-6">
              {late.length > 0 && (
                <Alert tone="danger" title={t('leases.unpaidTitle', { count: late.length })}>
                  {t('leases.unpaidBody', { amount: formatAmount(late.reduce((s, r) => s + r.amount, 0)) })}
                </Alert>
              )}
              {leases.map((l) => (
                <LeaseCard key={l.id} lease={l} />
              ))}
            </div>
          )
        }}
      </QueryState>
    </>
  )
}

function LeaseCard({ lease: l }: { lease: LeaseWithSchedule }) {
  const { t } = useTranslation('partner')
  const toast = useToast()
  const queryClient = useQueryClient()
  const { user, canEdit } = usePartnerAccess()
  const [amendOpen, setAmendOpen] = useState(false)
  const [terminateOpen, setTerminateOpen] = useState(false)
  const [signing, setSigning] = useState<LeaseAmendment | null>(null)
  const manageable = canEdit && l.status === 'active' && !l.termination

  const remind = useMutation({
    mutationFn: (rentId: string) => remindRent(user.id, rentId),
    onSuccess: () => toast.success(t('leases.reminded', { name: l.tenantName })),
    onError: (err) => toast.error(errorMessage(t, err)),
  })

  // Le PDF est généré à l'envoi en signature (puis ré-émis signé) : l'URL temporaire est demandée au clic
  const openDocument = useMutation({
    mutationFn: () => fetchLeaseDocumentUrl(user.id, l.id),
    onSuccess: (url) => window.open(url, '_blank', 'noopener'),
    onError: (err) => toast.error(errorCode(err) === 'notFound' ? t('leases.documentMissing') : errorMessage(t, err)),
  })

  const closeSigning = () => {
    setSigning(null)
    void queryClient.invalidateQueries({ queryKey: ['partner', 'leases'] })
  }

  return (
    <Card>
      <CardHeader
        title={l.number}
        subtitle={`${l.listingTitle} · ${l.tenantName}`}
        action={
          <div className="flex flex-wrap justify-end gap-2">
            <StatusBadge family="signature" status={l.signatureStatus} />
            <StatusBadge family="lease" status={l.status} />
          </div>
        }
      />
      <CardBody className="space-y-6">
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" icon={faFilePdf} onClick={() => openDocument.mutate()} loading={openDocument.isPending}>
            {t('leases.actions.document')}
          </Button>
          {l.status === 'active' && (
            <>
              <Button size="sm" variant="outline" icon={faPlus} onClick={() => setAmendOpen(true)} disabled={!manageable}>
                {t('leases.amendments.create')}
              </Button>
              <Button size="sm" variant="outline" icon={faBan} onClick={() => setTerminateOpen(true)} disabled={!manageable} className="text-red-700 hover:bg-red-50">
                {t('leases.actions.terminate')}
              </Button>
            </>
          )}
        </div>

        {l.termination && (
          <Alert tone="warning" title={t('leases.termination.notice', { date: formatDate(l.termination.effectiveDate) })}>
            {l.termination.noticeAt && <span className="block">{t('leases.termination.noticeAt', { date: formatDateTime(l.termination.noticeAt) })}</span>}
            {l.termination.reason && <span className="block">{t('leases.termination.reasonLabel', { reason: l.termination.reason })}</span>}
          </Alert>
        )}

        <DescriptionList
          columns={3}
          items={[
            { label: t('leases.period'), value: `${formatDate(l.startDate)} → ${formatDate(l.termination?.effectiveDate ?? l.endDate)}` },
            { label: t('leases.rent'), value: `${formatAmount(l.rent)} + ${formatAmount(l.charges)}` },
            { label: t('leases.deposit'), value: formatAmount(l.deposit) },
            {
              label: t('leases.inventory.entry'),
              value: <Badge tone={INVENTORY_TONE[l.inventory.entry] ?? 'warning'}>{t(`leases.inventory.status.${l.inventory.entry}`)}</Badge>,
            },
            {
              label: t('leases.inventory.exit'),
              value: <Badge tone={INVENTORY_TONE[l.inventory.exit] ?? 'warning'}>{t(`leases.inventory.status.${l.inventory.exit}`)}</Badge>,
            },
            {
              label: t('leases.amendments.title'),
              value: l.amendments.length ? t('leases.amendments.count', { count: l.amendments.length }) : '—',
            },
          ]}
        />

        <RentSchedule lease={l} canEdit={canEdit} onRemind={(id) => remind.mutate(id)} reminding={remind.isPending ? remind.variables : undefined} />

        <section>
          <h3 className="mb-2 text-sm font-semibold text-navy-700">{t('leases.amendments.title')}</h3>
          {l.amendments.length === 0 ? (
            <p className="text-sm text-navy-400">{t('leases.amendments.empty')}</p>
          ) : (
            <ul className="space-y-2">
              {l.amendments.map((a) => (
                <AmendmentRow key={a.id} amendment={a} canSign={canEdit} onSign={() => setSigning(a)} />
              ))}
            </ul>
          )}
        </section>

        <InspectionsSection lease={l} canEdit={canEdit && l.status !== 'draft'} />
      </CardBody>

      <AmendmentModal lease={l} open={amendOpen} onClose={() => setAmendOpen(false)} />
      <TerminationModal lease={l} open={terminateOpen} onClose={() => setTerminateOpen(false)} />
      <SignatureCodeModal
        open={Boolean(signing)}
        title={t('leases.amendments.signTitle')}
        description={signing ? `${signing.number} · ${l.tenantName}` : undefined}
        items={
          signing
            ? [
                { label: t('leases.amendments.kind'), value: t(`leases.amendments.kinds.${signing.kind}`) },
                { label: t('leases.amendments.effectiveDate'), value: formatDate(signing.effectiveDate) },
                { label: t('leases.amendments.description'), value: signing.description },
                { label: t('leases.amendments.changesLabel'), value: <AmendmentChanges amendment={signing} /> },
              ]
            : []
        }
        onClose={closeSigning}
        onRequestCode={() => requestAmendmentCode(user.id, l.id, signing!.id)}
        onSign={(code) => signAmendment(user.id, l.id, signing!.id, code)}
      />
    </Card>
  )
}

function AmendmentChanges({ amendment: a }: { amendment: LeaseAmendment }) {
  const { t } = useTranslation('partner')
  const parts = [
    a.changes.rent !== undefined && `${t('leases.amendments.changes.rent')} : ${formatAmount(a.changes.rent)}`,
    a.changes.charges !== undefined && `${t('leases.amendments.changes.charges')} : ${formatAmount(a.changes.charges)}`,
    a.changes.endDate && `${t('leases.amendments.changes.endDate')} : ${formatDate(a.changes.endDate)}`,
  ].filter(Boolean)
  return <>{parts.length ? parts.join(' · ') : '—'}</>
}

function AmendmentRow({ amendment: a, canSign, onSign }: { amendment: LeaseAmendment; canSign: boolean; onSign: () => void }) {
  const { t } = useTranslation('partner')
  const mine = a.signatures.find((s) => s.role === 'landlord')
  const toSign = (a.signatureStatus === 'toSign' || a.signatureStatus === 'partiallySigned') && mine && !mine.signed
  return (
    <li className="flex flex-wrap items-start justify-between gap-3 rounded-2xl bg-surface p-4">
      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-navy-700">
          {a.number}
          <Badge tone="neutral">{t(`leases.amendments.kinds.${a.kind}`)}</Badge>
          <StatusBadge family="signature" status={a.signatureStatus} />
        </p>
        <p className="mt-1 text-sm text-navy-600">{a.description}</p>
        <p className="mt-1 text-xs text-navy-400">
          {t('leases.amendments.effectiveOn', { date: formatDate(a.effectiveDate) })} · <AmendmentChanges amendment={a} />
          {a.appliedAt && <span className="block text-emerald-700">{t('leases.amendments.applied', { date: formatDate(a.appliedAt) })}</span>}
        </p>
        <p className="mt-1 flex flex-wrap gap-x-3 text-xs text-navy-400">
          {a.signatures.map((s) => (
            <span key={s.role} className={cn(s.signed && 'text-emerald-700')}>
              {t(`leases.amendments.roles.${s.role}`, { defaultValue: s.role })} : {s.signed ? t('leases.amendments.signedOn', { date: s.signedAt ? formatDate(s.signedAt) : '' }) : t('leases.amendments.notSigned')}
            </span>
          ))}
        </p>
      </div>
      <div className="flex shrink-0 flex-wrap gap-2">
        {a.documentUrl && (
          <a href={a.documentUrl} target="_blank" rel="noreferrer" className="inline-flex h-9 items-center gap-2 rounded-full px-4 text-sm font-semibold text-turquoise-600 hover:bg-turquoise-50">
            <FontAwesomeIcon icon={faFilePdf} />
            {t('leases.amendments.document')}
          </a>
        )}
        {toSign && (
          <Button size="sm" icon={faFileSignature} onClick={onSign} disabled={!canSign}>
            {t('leases.amendments.sign')}
          </Button>
        )}
      </div>
    </li>
  )
}

function InspectionsSection({ lease: l, canEdit }: { lease: LeaseWithSchedule; canEdit: boolean }) {
  const { t } = useTranslation('partner')
  const { user } = usePartnerAccess()
  const query = useQuery({ queryKey: ['partner', 'inspections', user.id, l.id], queryFn: () => fetchInspections(user.id, l.id), initialData: l.inspections?.length ? l.inspections : undefined })
  return (
    <section>
      <h3 className="mb-2 text-sm font-semibold text-navy-700">{t('leases.inspections.title')}</h3>
      <QueryState query={query} skeleton={<Skeleton className="h-32 w-full" />}>
        {(list) =>
          list.length === 0 ? (
            <p className="text-sm text-navy-400">{t('leases.inspections.empty')}</p>
          ) : (
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
              {list.map((i) => (
                <InspectionCard key={i.id} inspection={i} canEdit={canEdit} />
              ))}
            </div>
          )
        }
      </QueryState>
    </section>
  )
}

function RentSchedule({ lease: l, canEdit, onRemind, reminding }: { lease: LeaseWithSchedule; canEdit: boolean; onRemind: (rentId: string) => void; reminding?: string }) {
  const { t } = useTranslation('partner')
  return (
    <div>
      <h3 className="mb-2 text-sm font-semibold text-navy-700">{t('leases.schedule')}</h3>
      {l.rents.length === 0 ? (
        <p className="text-sm text-navy-400">{t('leases.noSchedule')}</p>
      ) : (
        <div className="overflow-x-auto rounded-2xl ring-1 ring-navy-100">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-navy-100 bg-surface text-left text-xs tracking-wide text-navy-400 uppercase">
                <th scope="col" className="px-4 py-2.5 font-semibold">{t('leases.columns.period')}</th>
                <th scope="col" className="hidden px-4 py-2.5 font-semibold sm:table-cell">{t('leases.columns.dueDate')}</th>
                <th scope="col" className="px-4 py-2.5 text-right font-semibold">{t('leases.columns.amount')}</th>
                <th scope="col" className="px-4 py-2.5 font-semibold">{t('leases.columns.status')}</th>
                <th scope="col" className="px-4 py-2.5 text-right font-semibold">
                  <span className="sr-only">{t('common:table.actions')}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {l.rents.map((r) => {
                const late = r.effectiveStatus === 'late'
                return (
                  <tr key={r.id} className={cn('border-b border-navy-50 last:border-0', late && 'bg-red-50/70')}>
                    <td className="px-4 py-3 font-medium text-navy-700 capitalize">
                      {late && <FontAwesomeIcon icon={faTriangleExclamation} className="mr-2 text-red-600" />}
                      {formatMonth(`${r.period}-01`, 'MMMM yyyy')}
                    </td>
                    <td className="hidden px-4 py-3 text-navy-500 sm:table-cell">{formatDate(r.dueDate)}</td>
                    <td className="px-4 py-3 text-right font-semibold text-navy-700">{formatAmount(r.amount)}</td>
                    <td className="px-4 py-3">
                      <StatusBadge family="rent" status={r.effectiveStatus} />
                      {r.paidAt && <span className="mt-0.5 block text-xs text-navy-400">{t('leases.paidOn', { date: formatDate(r.paidAt) })}</span>}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {(late || r.effectiveStatus === 'due') && (
                        <Button size="sm" variant={late ? 'danger' : 'outline'} icon={faBell} onClick={() => onRemind(r.id)} loading={reminding === r.id} disabled={!canEdit}>
                          {t('leases.remind')}
                        </Button>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
