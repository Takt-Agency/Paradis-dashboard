import { faHeadset, faPaperPlane } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router-dom'
import { useCurrentUser } from '@/auth/AuthProvider'
import { TextArea } from '@/components/forms/inputs'
import { Alert } from '@/components/ui/Alert'
import { Avatar } from '@/components/ui/Avatar'
import { StatusBadge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { DescriptionList } from '@/components/ui/DescriptionList'
import { PageHeader } from '@/components/ui/PageHeader'
import { QueryState } from '@/components/ui/QueryState'
import { Skeleton } from '@/components/ui/Skeleton'
import { useToast } from '@/components/ui/Toast'
import type { Claim } from '@/domain/types'
import { cn } from '@/lib/cn'
import { formatDateTime, formatRelative } from '@/lib/format'
import { AttachmentList } from '../components/AttachmentList'
import { AttachmentPicker } from '../components/AttachmentPicker'
import { StarRating } from '../components/StarRating'
import { toAttachments, type PickedFile } from '../lib/files'
import { CLIENT_PATHS } from '../nav'
import { canReply, fetchClaim, rateClaim, replyToClaim } from '../services/claims'
import { clientKeys } from '../services/keys'

const relatedPath = (r: NonNullable<Claim['related']>) =>
  r.kind === 'booking' ? CLIENT_PATHS.booking(r.id) : r.kind === 'lease' ? CLIENT_PATHS.lease(r.id) : CLIENT_PATHS.tickets

// Détail d'une réclamation (CDC §13.5) : fil de discussion, réponse avec pièces jointes, satisfaction
export function ClaimDetailPage() {
  const { t } = useTranslation('client')
  const { id = '' } = useParams()
  const user = useCurrentUser()
  const toast = useToast()
  const queryClient = useQueryClient()
  const query = useQuery({ queryKey: clientKeys.claim(user.id, id), queryFn: () => fetchClaim(user.id, id), retry: false })
  const [body, setBody] = useState('')
  const [files, setFiles] = useState<PickedFile[]>([])
  const [error, setError] = useState<string>()
  const [rating, setRating] = useState(0)

  const refresh = () => queryClient.invalidateQueries({ queryKey: clientKeys.claims(user.id) })
  const reply = useMutation({
    mutationFn: () => replyToClaim(user.id, id, { body, attachments: toAttachments(files) }),
    onSuccess: () => {
      setBody('')
      setFiles([])
      void refresh()
      toast.success(t('claims.replySent'))
    },
    onError: () => toast.error(t('errors.generic')),
  })
  const rate = useMutation({
    mutationFn: (score: number) => rateClaim(user.id, id, score),
    onSuccess: () => {
      void refresh()
      toast.success(t('claims.rating.thanks'))
    },
  })

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (body.trim().length < 2 && files.length === 0) return setError(t('claims.replyEmpty'))
    setError(undefined)
    reply.mutate()
  }

  return (
    <QueryState query={query} skeleton={<Skeleton className="h-96 w-full rounded-2xl" />}>
      {(c) => (
        <>
          <PageHeader
            title={c.subject}
            subtitle={
              <span className="flex flex-wrap items-center gap-2">
                {c.number}
                <StatusBadge family="claim" status={c.status} />
              </span>
            }
            breadcrumb={[{ label: t('nav.claims'), to: CLIENT_PATHS.claims }, { label: c.number }]}
          />
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <div className="space-y-6 lg:col-span-2">
              <Card>
                <CardHeader title={t('claims.thread')} />
                <CardBody className="pt-4">
                  <ol className="space-y-5" aria-label={t('claims.thread')}>
                    {c.messages.map((m) => {
                      const mine = m.authorRole === 'client'
                      return (
                        <li key={m.id} className={cn('flex gap-3', mine && 'flex-row-reverse')}>
                          {mine ? (
                            <Avatar name={m.authorName} className="size-9" />
                          ) : (
                            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-turquoise-50 text-turquoise-600" aria-hidden>
                              <FontAwesomeIcon icon={faHeadset} />
                            </span>
                          )}
                          <div className={cn('max-w-[85%] min-w-0', mine && 'text-right')}>
                            <p className="text-xs text-navy-400">
                              <span className="font-semibold text-navy-600">{mine ? t('claims.you') : m.authorName}</span>
                              {!mine && ` · ${t(`claims.roles.${m.authorRole}`)}`} · <time dateTime={m.at} title={formatDateTime(m.at)}>{formatRelative(m.at)}</time>
                            </p>
                            <div className={cn('mt-1 inline-block rounded-2xl px-4 py-3 text-left text-sm whitespace-pre-line', mine ? 'rounded-tr-md bg-navy-700 text-white' : 'rounded-tl-md bg-surface text-navy-700')}>
                              {m.body}
                              <AttachmentList attachments={m.attachments} className={m.body ? 'mt-3' : undefined} inverted={mine} />
                            </div>
                          </div>
                        </li>
                      )
                    })}
                  </ol>
                </CardBody>
              </Card>

              {canReply(c) ? (
                <Card>
                  <form onSubmit={submit} noValidate>
                    <CardBody className="space-y-4">
                      <TextArea
                        label={t('claims.reply')}
                        value={body}
                        onChange={(e) => setBody(e.target.value)}
                        rows={4}
                        maxLength={2000}
                        placeholder={t('claims.replyPlaceholder')}
                        error={error}
                      />
                      <AttachmentPicker files={files} onChange={setFiles} compact disabled={reply.isPending} />
                      <div className="flex justify-end">
                        <Button type="submit" icon={faPaperPlane} loading={reply.isPending} className="max-sm:w-full">
                          {t('common:actions.send')}
                        </Button>
                      </div>
                    </CardBody>
                  </form>
                </Card>
              ) : (
                <Alert tone="info" title={t('claims.closedTitle')}>
                  {t('claims.closedBody')}{' '}
                  <Link to={CLIENT_PATHS.newClaim} className="font-semibold underline">
                    {t('claims.new')}
                  </Link>
                </Alert>
              )}
            </div>

            <div className="space-y-6">
              <Card>
                <CardHeader title={t('claims.info')} />
                <CardBody className="pt-4">
                  <DescriptionList
                    columns={1}
                    items={[
                      { label: t('claims.category'), value: t(`common:domain.claimCategories.${c.category}`) },
                      {
                        label: t('newClaim.related.short'),
                        value: c.related ? (
                          <Link to={relatedPath(c.related)} className="text-turquoise-600 hover:underline">
                            {c.related.label}
                          </Link>
                        ) : (
                          t('newClaim.related.none')
                        ),
                      },
                      { label: t('claims.createdAt'), value: formatDateTime(c.createdAt) },
                      { label: t('claims.updated'), value: formatDateTime(c.updatedAt) },
                      { label: t('claims.assignee'), value: c.assigneeName ?? t('claims.unassigned') },
                    ]}
                  />
                </CardBody>
              </Card>

              {c.status === 'resolved' && (
                <Card>
                  <CardHeader title={t('claims.rating.title')} subtitle={c.satisfaction ? undefined : t('claims.rating.subtitle')} />
                  <CardBody className="space-y-3 pt-4">
                    <StarRating
                      label={t('claims.rating.title')}
                      value={c.satisfaction ?? rating}
                      onChange={c.satisfaction ? undefined : setRating}
                      disabled={rate.isPending}
                    />
                    {c.satisfaction ? (
                      <p className="text-sm text-navy-500">{t('claims.rating.given', { count: c.satisfaction })}</p>
                    ) : (
                      <Button onClick={() => rate.mutate(rating)} disabled={!rating} loading={rate.isPending} className="w-full">
                        {t('claims.rating.submit')}
                      </Button>
                    )}
                  </CardBody>
                </Card>
              )}
            </div>
          </div>
        </>
      )}
    </QueryState>
  )
}
