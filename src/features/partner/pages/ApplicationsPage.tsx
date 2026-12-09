import { faCalendarCheck, faCheck, faCircleCheck, faFileLines, faFolderOpen, faMagnifyingGlass, faXmark } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { TextArea, TextField } from '@/components/forms/inputs'
import { SearchInput } from '@/components/forms/SearchInput'
import { Avatar } from '@/components/ui/Avatar'
import { StatusBadge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardBody } from '@/components/ui/Card'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { ListFooter } from '@/components/ui/DataTable'
import { EmptyState } from '@/components/ui/EmptyState'
import { PageHeader } from '@/components/ui/PageHeader'
import { QueryState } from '@/components/ui/QueryState'
import { StatCard, StatGrid } from '@/components/ui/StatCard'
import { Tabs } from '@/components/ui/Tabs'
import { useToast } from '@/components/ui/Toast'
import type { RentalApplication } from '@/domain/types'
import { useListParams } from '@/hooks/useListParams'
import { cn } from '@/lib/cn'
import { formatDateTime, formatNumber, formatRelative } from '@/lib/format'
import { AccessHint } from '../components/AccessHint'
import { usePartnerAccess } from '../hooks/usePartnerAccess'
import { errorMessage } from '../lib/errors'
import { formatFileSize } from '../lib/media'
import { decideApplication, defaultVisitAt, fetchMyApplicationsPage, fetchMyApplicationsSummary, type ApplicationDecision, type ApplicationDecisionInput } from '../services/rentals'

type Tab = 'toProcess' | 'all'
const TO_PROCESS: RentalApplication['status'][] = ['visitRequested', 'submitted']

/** Valeur d'un <input type="datetime-local"> (heure locale) pour une date ISO */
const toLocalInput = (iso: string) => {
  const d = new Date(iso)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

// Candidatures reçues sur les biens du bailleur (CDC §12.3, §15.4) : liste paginée par l'API, onglet et recherche dans l'URL
export function ApplicationsPage() {
  const { t } = useTranslation('partner')
  const toast = useToast()
  const queryClient = useQueryClient()
  const { user, canEdit, editHint } = usePartnerAccess()
  const list = useListParams({ filters: { tab: 'toProcess' } })
  const tab: Tab = list.filters.tab === 'all' ? 'all' : 'toProcess'
  // Onglet « à traiter » → filtre statut de l'API (?status=visitRequested,submitted)
  const params = useMemo(() => {
    const { tab: _tab, ...rest } = list.params
    return tab === 'toProcess' ? { ...rest, status: TO_PROCESS.join(',') } : rest
  }, [list.params, tab])
  const query = useQuery({ queryKey: ['partner', 'applications', user.id, params], queryFn: () => fetchMyApplicationsPage(user.id, params), placeholderData: keepPreviousData })
  // Répartition de toutes les candidatures par statut (indépendante de l'onglet)
  const summary = useQuery({ queryKey: ['partner', 'applications', user.id, 'summary'], queryFn: () => fetchMyApplicationsSummary(user.id) })
  const s = summary.data
  const count = (st: RentalApplication['status']) => s?.byStatus[st] ?? 0

  const [pending, setPending] = useState<{ application: RentalApplication; decision: ApplicationDecision } | null>(null)
  const [reason, setReason] = useState('')
  const [visitAt, setVisitAt] = useState('')
  const openDecision = (application: RentalApplication, decision: ApplicationDecision) => {
    setReason('')
    setVisitAt(decision === 'confirmVisit' ? toLocalInput(defaultVisitAt(application)) : '')
    setPending({ application, decision })
  }
  // Le motif du refus est transmis au candidat ; la visite doit être à venir
  const visitDate = visitAt ? new Date(visitAt) : null
  const visitValid = Boolean(visitDate && !Number.isNaN(visitDate.getTime()) && visitDate > new Date())
  const decisionValid = !pending || (pending.decision === 'reject' ? reason.trim().length >= 3 : pending.decision === 'confirmVisit' ? visitValid : true)

  const mutation = useMutation({
    mutationFn: (p: { id: string; decision: ApplicationDecision; input: ApplicationDecisionInput }) => decideApplication(user.id, p.id, p.decision, p.input),
    onSuccess: async (_, p) => {
      await queryClient.invalidateQueries({ queryKey: ['partner'] })
      setPending(null)
      toast.success(t(`applications.done.${p.decision}`))
    },
    onError: (err) => toast.error(errorMessage(t, err)),
  })

  const units = { kb: t('media.units.kb'), mb: t('media.units.mb') }
  const toProcessCount = s ? count('visitRequested') + count('submitted') : undefined

  return (
    <>
      <PageHeader title={t('applications.title')} subtitle={t('applications.subtitle')} />
      <StatGrid>
        <StatCard
          label={t('applications.stats.total')}
          value={s ? formatNumber(s.total) : '—'}
          icon={faFolderOpen}
          hint={count('withdrawn') ? t('applications.stats.totalHint', { count: count('withdrawn') }) : undefined}
          accent="navy"
        />
        <StatCard
          label={t('applications.stats.visits')}
          value={s ? formatNumber(count('visitRequested')) : '—'}
          icon={faCalendarCheck}
          hint={t('applications.stats.visitsHint')}
          tone={count('visitRequested') ? 'warning' : 'default'}
          accent="turquoise"
        />
        <StatCard
          label={t('applications.stats.submitted')}
          value={s ? formatNumber(count('submitted')) : '—'}
          icon={faMagnifyingGlass}
          hint={t('applications.stats.submittedHint')}
          tone={count('submitted') ? 'warning' : 'default'}
          accent="brand"
        />
        <StatCard
          label={t('applications.stats.accepted')}
          value={s ? formatNumber(count('accepted')) : '—'}
          icon={faCircleCheck}
          hint={s ? t('applications.stats.acceptedHint', { count: count('rejected') }) : undefined}
          accent="turquoise"
        />
      </StatGrid>
      <AccessHint className="mb-4">{editHint}</AccessHint>

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <Tabs
          items={[
            { key: 'toProcess', label: t('applications.tabs.toProcess'), count: toProcessCount },
            { key: 'all', label: t('applications.tabs.all'), count: s?.total },
          ]}
          value={tab}
          onChange={(key) => list.setFilter('tab', key === 'toProcess' ? '' : key)}
        />
        <SearchInput value={list.q} onChange={list.setQ} placeholder={t('applications.search')} className="min-w-64 sm:max-w-sm" />
      </div>

      <QueryState query={query}>
        {(page) =>
          page.items.length === 0 ? (
            <Card>
              <EmptyState icon={faFolderOpen} title={list.q ? t('common:states.noResults') : t('applications.empty')} />
            </Card>
          ) : (
            <div className={cn('space-y-4 transition-opacity', query.isFetching && 'opacity-60')}>
              <ul className="space-y-4">
                {page.items.map((a) => (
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
                            <Button variant="outline" icon={faXmark} onClick={() => openDecision(a, 'reject')} disabled={!canEdit}>
                              {t('common:actions.reject')}
                            </Button>
                            {a.status === 'visitRequested' && (
                              <Button variant="secondary" icon={faCalendarCheck} onClick={() => openDecision(a, 'confirmVisit')} disabled={!canEdit}>
                                {t('applications.confirmVisit')}
                              </Button>
                            )}
                            {a.status === 'submitted' && (
                              <Button icon={faCheck} onClick={() => openDecision(a, 'accept')} disabled={!canEdit}>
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
              <ListFooter total={page.total} page={list.page} pageSize={list.pageSize} count={page.items.length} onPageChange={list.setPage} onPageSizeChange={list.setPageSize} />
            </div>
          )
        }
      </QueryState>

      <ConfirmDialog
        open={Boolean(pending)}
        onClose={() => setPending(null)}
        onConfirm={() =>
          pending &&
          decisionValid &&
          mutation.mutate({
            id: pending.application.id,
            decision: pending.decision,
            input: pending.decision === 'reject' ? { reason: reason.trim() } : pending.decision === 'confirmVisit' && visitDate ? { visitAt: visitDate.toISOString() } : {},
          })
        }
        loading={mutation.isPending}
        disabled={!decisionValid}
        tone={pending?.decision === 'reject' ? 'danger' : 'primary'}
        title={pending ? t(`applications.confirm.${pending.decision}.title`) : ''}
        confirmLabel={pending ? t(`applications.confirm.${pending.decision}.action`) : undefined}
      >
        {pending && (
          <div className="space-y-4">
            <p className="text-sm text-navy-600">
              {t(`applications.confirm.${pending.decision}.body`, { name: pending.application.applicantName, title: pending.application.listingTitle })}
            </p>
            {pending.decision === 'reject' && (
              <TextArea
                label={t('applications.confirm.reject.reason')}
                required
                rows={3}
                maxLength={500}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                hint={t('applications.confirm.reject.reasonHint')}
                placeholder={t('applications.confirm.reject.reasonPlaceholder')}
              />
            )}
            {pending.decision === 'confirmVisit' && (
              <TextField
                label={t('applications.confirm.confirmVisit.visitAt')}
                type="datetime-local"
                required
                value={visitAt}
                min={toLocalInput(new Date().toISOString())}
                onChange={(e) => setVisitAt(e.target.value)}
                hint={pending.application.visitAt ? t('applications.confirm.confirmVisit.requested', { date: formatDateTime(pending.application.visitAt) }) : t('applications.confirm.confirmVisit.visitAtHint')}
                error={visitAt && !visitValid ? t('applications.confirm.confirmVisit.visitAtInvalid') : undefined}
              />
            )}
          </div>
        )}
      </ConfirmDialog>
    </>
  )
}
