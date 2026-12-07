import { faPaperclip, faPaperPlane } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router-dom'
import { TextArea } from '@/components/forms/inputs'
import { Avatar } from '@/components/ui/Avatar'
import { StatusBadge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { DescriptionList } from '@/components/ui/DescriptionList'
import { PageHeader } from '@/components/ui/PageHeader'
import { Skeleton } from '@/components/ui/Skeleton'
import { useToast } from '@/components/ui/Toast'
import { cn } from '@/lib/cn'
import { formatDateTime } from '@/lib/format'
import { AccessHint } from '../components/AccessHint'
import { NotFoundCard } from '../components/NotFoundCard'
import { usePartnerAccess } from '../hooks/usePartnerAccess'
import { errorMessage } from '../lib/errors'
import { PARTNER_PATHS } from '../nav'
import { fetchClaim, replyToClaim } from '../services/finance'

const CLOSED = ['resolved', 'closed', 'rejected']

// Détail d'une réclamation transmise : fil des échanges et réponse du partenaire (CDC §13.5)
export function ClaimDetailPage() {
  const { t } = useTranslation('partner')
  const { id = '' } = useParams()
  const toast = useToast()
  const queryClient = useQueryClient()
  const { user, canEdit, editHint } = usePartnerAccess()
  const [body, setBody] = useState('')
  const query = useQuery({ queryKey: ['partner', 'claim', user.id, id], queryFn: () => fetchClaim(user.id, id) })

  const reply = useMutation({
    mutationFn: () => replyToClaim(user.id, id, body.trim()),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['partner'] })
      setBody('')
      toast.success(t('claims.replySent'))
    },
    onError: (err) => toast.error(errorMessage(t, err)),
  })

  if (query.isPending) return <Skeleton className="h-96 w-full" />
  const c = query.data
  if (!c) {
    return (
      <>
        <PageHeader title={t('claims.title')} breadcrumb={[{ label: t('claims.title'), to: PARTNER_PATHS.claims }]} />
        <NotFoundCard backTo={PARTNER_PATHS.claims} />
      </>
    )
  }
  const closed = CLOSED.includes(c.status)

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (body.trim()) reply.mutate()
  }

  return (
    <>
      <PageHeader
        title={`${c.number} · ${c.subject}`}
        breadcrumb={[{ label: t('claims.title'), to: PARTNER_PATHS.claims }, { label: c.number }]}
        subtitle={<StatusBadge family="claim" status={c.status} />}
      />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title={t('claims.thread')} />
          <CardBody>
            <ol className="space-y-4">
              {c.messages.map((m) => {
                const mine = m.authorRole === 'partner'
                return (
                  <li key={m.id} className={cn('flex gap-3', mine && 'flex-row-reverse')}>
                    <Avatar name={m.authorName} className="size-9" />
                    <div className={cn('max-w-[85%] rounded-2xl px-4 py-3', mine ? 'bg-navy-700 text-white' : m.authorRole === 'support' ? 'bg-mist-blue' : 'bg-surface')}>
                      <p className={cn('text-xs font-semibold', mine ? 'text-navy-100' : 'text-navy-500')}>
                        {m.authorName} · {t(`claims.roles.${m.authorRole}`)}
                      </p>
                      <p className="mt-1 text-sm whitespace-pre-line">{m.body}</p>
                      {m.attachments.length > 0 && (
                        <ul className="mt-2 space-y-1">
                          {m.attachments.map((a) => (
                            <li key={a.id}>
                              <a href={a.url} target="_blank" rel="noreferrer" className={cn('inline-flex items-center gap-1.5 text-xs font-semibold hover:underline', mine ? 'text-white' : 'text-turquoise-600')}>
                                <FontAwesomeIcon icon={faPaperclip} />
                                {a.name}
                              </a>
                            </li>
                          ))}
                        </ul>
                      )}
                      <p className={cn('mt-1.5 text-[0.6875rem]', mine ? 'text-navy-200' : 'text-navy-400')}>{formatDateTime(m.at)}</p>
                    </div>
                  </li>
                )
              })}
            </ol>

            {closed ? (
              <p className="mt-6 rounded-2xl bg-surface p-4 text-sm text-navy-500">{t('claims.closedNotice')}</p>
            ) : (
              <form onSubmit={onSubmit} className="mt-6 space-y-3 border-t border-navy-50 pt-5">
                <TextArea label={t('claims.replyLabel')} rows={4} value={body} onChange={(e) => setBody(e.target.value)} disabled={!canEdit} hint={t('claims.replyHint')} />
                <div className="flex items-center justify-between gap-3">
                  <AccessHint>{editHint}</AccessHint>
                  <Button type="submit" icon={faPaperPlane} loading={reply.isPending} disabled={!canEdit || !body.trim()} className="ml-auto">
                    {t('common:actions.send')}
                  </Button>
                </div>
              </form>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader title={t('claims.info')} />
          <CardBody>
            <DescriptionList
              columns={1}
              items={[
                { label: t('claims.columns.client'), value: c.clientName },
                { label: t('claims.columns.category'), value: t(`common:domain.claimCategories.${c.category}`) },
                { label: t('claims.columns.priority'), value: <StatusBadge family="priority" status={c.priority} /> },
                { label: t('claims.columns.related'), value: c.related?.label ?? '—' },
                { label: t('claims.assignee'), value: c.assigneeName ?? '—' },
                { label: t('claims.createdAt'), value: formatDateTime(c.createdAt) },
              ]}
            />
          </CardBody>
        </Card>
      </div>
    </>
  )
}
