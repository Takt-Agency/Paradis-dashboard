import { faCalendarCheck, faCheck, faCircleCheck, faFileLines, faFolderOpen, faMagnifyingGlass, faXmark } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Avatar } from '@/components/ui/Avatar'
import { StatusBadge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardBody } from '@/components/ui/Card'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { EmptyState } from '@/components/ui/EmptyState'
import { PageHeader } from '@/components/ui/PageHeader'
import { QueryState } from '@/components/ui/QueryState'
import { StatCard, StatGrid } from '@/components/ui/StatCard'
import { Tabs } from '@/components/ui/Tabs'
import { useToast } from '@/components/ui/Toast'
import type { RentalApplication } from '@/domain/types'
import { formatDateTime, formatNumber, formatRelative } from '@/lib/format'
import { AccessHint } from '../components/AccessHint'
import { usePartnerAccess } from '../hooks/usePartnerAccess'
import { errorMessage } from '../lib/errors'
import { formatFileSize } from '../lib/media'
import { decideApplication, fetchMyApplications, type ApplicationDecision } from '../services/rentals'

type Tab = 'toProcess' | 'all'
const TO_PROCESS: RentalApplication['status'][] = ['visitRequested', 'submitted']

// Candidatures reçues sur les biens du bailleur (CDC §12.3, §15.4)
export function ApplicationsPage() {
  const { t } = useTranslation('partner')
  const toast = useToast()
  const queryClient = useQueryClient()
  const { user, canEdit, editHint } = usePartnerAccess()
  const [tab, setTab] = useState<Tab>('toProcess')
  const [pending, setPending] = useState<{ application: RentalApplication; decision: ApplicationDecision } | null>(null)
  const query = useQuery({ queryKey: ['partner', 'applications', user.id], queryFn: () => fetchMyApplications(user.id) })

  // Répartition de toutes les candidatures par statut (indépendante de l'onglet)
  const stats = useMemo(() => {
    const list = query.data
    if (!list) return undefined
    const count = (s: RentalApplication['status']) => list.filter((a) => a.status === s).length
    return { total: list.length, visits: count('visitRequested'), submitted: count('submitted'), accepted: count('accepted'), rejected: count('rejected'), withdrawn: count('withdrawn') }
  }, [query.data])

  const mutation = useMutation({
    mutationFn: (p: { id: string; decision: ApplicationDecision }) => decideApplication(user.id, p.id, p.decision),
    onSuccess: async (_, p) => {
      await queryClient.invalidateQueries({ queryKey: ['partner'] })
      setPending(null)
      toast.success(t(`applications.done.${p.decision}`))
    },
    onError: (err) => toast.error(errorMessage(t, err)),
  })

  const units = { kb: t('media.units.kb'), mb: t('media.units.mb') }

  return (
    <>
      <PageHeader title={t('applications.title')} subtitle={t('applications.subtitle')} />
      <StatGrid>
        <StatCard
          label={t('applications.stats.total')}
          value={stats ? formatNumber(stats.total) : '—'}
          icon={faFolderOpen}
          hint={stats?.withdrawn ? t('applications.stats.totalHint', { count: stats.withdrawn }) : undefined}
          accent="navy"
        />
        <StatCard
          label={t('applications.stats.visits')}
          value={stats ? formatNumber(stats.visits) : '—'}
          icon={faCalendarCheck}
          hint={t('applications.stats.visitsHint')}
          tone={stats?.visits ? 'warning' : 'default'}
          accent="turquoise"
        />
        <StatCard
          label={t('applications.stats.submitted')}
          value={stats ? formatNumber(stats.submitted) : '—'}
          icon={faMagnifyingGlass}
          hint={t('applications.stats.submittedHint')}
          tone={stats?.submitted ? 'warning' : 'default'}
          accent="brand"
        />
        <StatCard
          label={t('applications.stats.accepted')}
          value={stats ? formatNumber(stats.accepted) : '—'}
          icon={faCircleCheck}
          hint={stats ? t('applications.stats.acceptedHint', { count: stats.rejected }) : undefined}
          accent="turquoise"
        />
      </StatGrid>
      <AccessHint className="mb-4">{editHint}</AccessHint>
      <QueryState query={query}>
        {(list) => {
          const toProcess = list.filter((a) => TO_PROCESS.includes(a.status))
          const rows = tab === 'toProcess' ? toProcess : list
          return (
            <>
              <Tabs
                items={[
                  { key: 'toProcess', label: t('applications.tabs.toProcess'), count: toProcess.length },
                  { key: 'all', label: t('applications.tabs.all'), count: list.length },
                ]}
                value={tab}
                onChange={setTab}
                className="mb-5"
              />
              {rows.length === 0 ? (
                <Card>
                  <EmptyState icon={faFolderOpen} title={t('applications.empty')} />
                </Card>
              ) : (
                <ul className="space-y-4">
                  {rows.map((a) => (
                    <li key={a.id}>
                      <Card>
                        <CardBody className="space-y-4">
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="flex items-center gap-3">
                              <Avatar name={a.applicantName} />
                              <div>
                                <p className="font-semibold text-navy-700">{a.applicantName}</p>
                                <p className="text-sm text-navy-400">
                                  {a.listingTitle} · {formatRelative(a.createdAt)}
                                </p>
                              </div>
                            </div>
                            <StatusBadge family="application" status={a.status} />
                          </div>

                          <blockquote className="rounded-2xl bg-surface p-4 text-sm text-navy-600">{a.message}</blockquote>

                          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                            <div>
                              <p className="text-xs font-semibold tracking-wide text-navy-400 uppercase">{t('applications.documents')}</p>
                              {a.documents.length === 0 ? (
                                <p className="mt-1 text-sm text-navy-400">{t('applications.noDocuments')}</p>
                              ) : (
                                <ul className="mt-1.5 space-y-1">
                                  {a.documents.map((d) => (
                                    <li key={d.id}>
                                      <a href={d.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 text-sm font-medium text-turquoise-600 hover:underline">
                                        <FontAwesomeIcon icon={faFileLines} />
                                        {d.name}
                                        <span className="text-xs text-navy-400">{formatFileSize(d.size, units)}</span>
                                      </a>
                                    </li>
                                  ))}
                                </ul>
                              )}
                            </div>
                            <div>
                              <p className="text-xs font-semibold tracking-wide text-navy-400 uppercase">{t('applications.visit')}</p>
                              <p className="mt-1 text-sm font-medium text-navy-700">{a.visitAt ? formatDateTime(a.visitAt) : t('applications.noVisit')}</p>
                            </div>
                          </div>

                          {TO_PROCESS.includes(a.status) && (
                            <div className="flex flex-wrap justify-end gap-2 border-t border-navy-50 pt-4">
                              <Button variant="outline" icon={faXmark} onClick={() => setPending({ application: a, decision: 'reject' })} disabled={!canEdit}>
                                {t('common:actions.reject')}
                              </Button>
                              {a.status === 'visitRequested' && (
                                <Button variant="secondary" icon={faCalendarCheck} onClick={() => setPending({ application: a, decision: 'confirmVisit' })} disabled={!canEdit}>
                                  {t('applications.confirmVisit')}
                                </Button>
                              )}
                              {a.status === 'submitted' && (
                                <Button icon={faCheck} onClick={() => setPending({ application: a, decision: 'accept' })} disabled={!canEdit}>
                                  {t('applications.accept')}
                                </Button>
                              )}
                            </div>
                          )}
                        </CardBody>
                      </Card>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )
        }}
      </QueryState>

      <ConfirmDialog
        open={Boolean(pending)}
        onClose={() => setPending(null)}
        onConfirm={() => pending && mutation.mutate({ id: pending.application.id, decision: pending.decision })}
        loading={mutation.isPending}
        tone={pending?.decision === 'reject' ? 'danger' : 'primary'}
        title={pending ? t(`applications.confirm.${pending.decision}.title`) : ''}
        confirmLabel={pending ? t(`applications.confirm.${pending.decision}.action`) : undefined}
      >
        {pending && (
          <p className="text-sm text-navy-600">
            {t(`applications.confirm.${pending.decision}.body`, { name: pending.application.applicantName, title: pending.application.listingTitle })}
          </p>
        )}
      </ConfirmDialog>
    </>
  )
}
