import { faFile, faImage } from '@fortawesome/free-regular-svg-icons'
import { faBan, faCheck, faCircleQuestion, faLock, faPaperclip, faPaperPlane, faShareFromSquare, faUserCheck, faXmark } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useQuery } from '@tanstack/react-query'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router-dom'
import { FilterSelect, TextArea } from '@/components/forms/inputs'
import { Alert } from '@/components/ui/Alert'
import { Avatar } from '@/components/ui/Avatar'
import { Badge, StatusBadge } from '@/components/ui/Badge'
import { Button, IconButton } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { DescriptionList } from '@/components/ui/DescriptionList'
import { PageHeader } from '@/components/ui/PageHeader'
import { QueryState } from '@/components/ui/QueryState'
import { Skeleton } from '@/components/ui/Skeleton'
import type { Attachment, Claim, ClaimMessage } from '@/domain/types'
import { cn } from '@/lib/cn'
import { formatDateTime, formatNumber } from '@/lib/format'
import { mockId } from '@/mocks/mock'
import { NotFoundPage } from '@/pages/NotFoundPage'
import { AuditTrail } from '../components/AuditTrail'
import { CloseClaimDialog, ForwardClaimDialog, ResolveClaimDialog } from '../components/operations/ClaimDialogs'
import { ADMIN_QK, useAdminMutation, useCan, useDialog } from '../hooks'
import { ADMIN_PATHS } from '../nav'
import { assignClaim, fetchAgents, fetchClaim, FINAL_STATUSES, firstResponse, replyClaim, requestClaimInfo } from '../services/claims'

const linkClass = 'font-semibold text-navy-700 underline decoration-navy-200 underline-offset-4 hover:decoration-navy-500'

// Dossier d'une réclamation : fil, réponse, assignation, transmission, résolution (CDC §16.5)
export function ClaimDetailPage() {
  const { id = '' } = useParams()
  const query = useQuery({ queryKey: [ADMIN_QK, 'claims', id], queryFn: () => fetchClaim(id) })
  return (
    <QueryState query={query} skeleton={<Skeleton className="h-96 w-full" />}>
      {(claim) => (claim ? <ClaimDetail claim={claim} /> : <NotFoundPage inline />)}
    </QueryState>
  )
}

type DialogKind = 'resolve' | 'close' | 'reject' | 'forward'

function ClaimDetail({ claim: c }: { claim: Claim }) {
  const { t } = useTranslation('admin')
  const can = useCan()
  const dialog = useDialog<DialogKind>()
  const manage = can('claims', 'manage')
  const final = FINAL_STATUSES.includes(c.status)
  const fr = firstResponse(c)

  return (
    <>
      <PageHeader
        title={c.subject}
        subtitle={
          <span className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-navy-600">{c.number}</span>
            <StatusBadge family="claim" status={c.status} />
            <StatusBadge family="priority" status={c.priority} />
            {fr.overdue && <Badge tone="danger">{t('claims.overdueBadge', { hours: fr.limit })}</Badge>}
          </span>
        }
        breadcrumb={[{ label: t('claims.title'), to: ADMIN_PATHS.claims }, { label: c.number }]}
        actions={
          manage &&
          !final && (
            <>
              <Button size="sm" icon={faCheck} onClick={() => dialog.open('resolve')}>
                {t('claims.actions.resolve')}
              </Button>
              <Button size="sm" variant="outline" icon={faLock} onClick={() => dialog.open('close')}>
                {t('claims.actions.close')}
              </Button>
              <Button size="sm" variant="ghost" icon={faBan} onClick={() => dialog.open('reject')}>
                {t('claims.actions.reject')}
              </Button>
            </>
          )
        }
      />

      {fr.overdue && !final && (
        <Alert tone="danger" className="mb-6" title={t('claims.detail.overdueTitle', { hours: fr.limit })}>
          {t('claims.detail.overdueBody', { hours: Math.round(fr.hours) })}
        </Alert>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="min-w-0 space-y-6 lg:col-span-2">
          <Card>
            <CardHeader title={t('claims.detail.thread')} subtitle={t('claims.detail.messages', { count: c.messages.length })} />
            <CardBody>
              <ol className="space-y-4">
                {c.messages.map((m) => (
                  <MessageBubble key={m.id} message={m} />
                ))}
              </ol>
            </CardBody>
            {manage && !final && <Composer claim={c} />}
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader title={t('claims.detail.info')} />
            <CardBody>
              <DescriptionList
                columns={1}
                items={[
                  {
                    label: t('common.client'),
                    value: (
                      <Link to={ADMIN_PATHS.user(c.clientId)} className={linkClass}>
                        {c.clientName}
                      </Link>
                    ),
                  },
                  {
                    label: t('claims.detail.related'),
                    value: c.related ? (
                      c.related.kind === 'booking' ? (
                        <Link to={ADMIN_PATHS.booking(c.related.id)} className={linkClass}>
                          {c.related.label}
                        </Link>
                      ) : (
                        c.related.label
                      )
                    ) : (
                      t('common.none')
                    ),
                  },
                  {
                    label: t('common.partner'),
                    value: c.partnerId ? (
                      <Link to={ADMIN_PATHS.partner(c.partnerId)} className={linkClass}>
                        {t('claims.detail.seePartner')}
                      </Link>
                    ) : (
                      t('common.none')
                    ),
                  },
                  { label: t('claims.columns.category'), value: t(`common:domain.claimCategories.${c.category}`) },
                  { label: t('common.createdAt'), value: formatDateTime(c.createdAt) },
                  {
                    label: t('claims.columns.firstResponse'),
                    value: fr.answered ? t('claims.detail.responseHours', { hours: Math.round(fr.hours) }) : t('claims.detail.notAnswered'),
                  },
                  ...(c.satisfaction ? [{ label: t('claims.detail.satisfaction'), value: t('claims.detail.satisfactionValue', { value: c.satisfaction }) }] : []),
                ]}
              />
            </CardBody>
          </Card>

          <AssignCard claim={c} disabled={!manage || final} />

          {manage && !final && c.partnerId && c.status !== 'forwarded' && (
            <Card>
              <CardBody className="space-y-3">
                <p className="text-sm text-navy-500">{t('claims.forward.hint')}</p>
                <Button variant="outline" size="sm" icon={faShareFromSquare} onClick={() => dialog.open('forward')}>
                  {t('claims.actions.forward')}
                </Button>
              </CardBody>
            </Card>
          )}

          <AuditTrail objectId={c.id} />
        </div>
      </div>

      {dialog.value === 'resolve' && <ResolveClaimDialog claim={c} onClose={dialog.close} />}
      {(dialog.value === 'close' || dialog.value === 'reject') && <CloseClaimDialog claim={c} reject={dialog.value === 'reject'} onClose={dialog.close} />}
      {dialog.value === 'forward' && <ForwardClaimDialog claim={c} onClose={dialog.close} />}
    </>
  )
}

/** Message du fil : support à droite, client / partenaire à gauche */
function MessageBubble({ message: m }: { message: ClaimMessage }) {
  const { t } = useTranslation('admin')
  const support = m.authorRole === 'support'
  return (
    <li className={cn('flex gap-3', support && 'flex-row-reverse')}>
      <Avatar name={m.authorName} className="size-9 text-xs" />
      <div className={cn('max-w-[85%] min-w-0 sm:max-w-[75%]', support && 'text-right')}>
        <p className="text-xs text-navy-400">
          <span className="font-semibold text-navy-600">{m.authorName}</span> · {t(`claims.roles.${m.authorRole}`)} · {formatDateTime(m.at)}
        </p>
        <div
          className={cn(
            'mt-1 inline-block rounded-2xl px-4 py-3 text-left text-sm whitespace-pre-line text-navy-700',
            support ? 'bg-navy-700 text-white' : m.authorRole === 'partner' ? 'bg-amber-50 ring-1 ring-amber-200' : 'bg-surface ring-1 ring-navy-100',
          )}
        >
          {m.body}
        </div>
        {m.attachments.length > 0 && (
          <ul className={cn('mt-2 flex flex-wrap gap-2', support && 'justify-end')}>
            {m.attachments.map((a) => (
              <li key={a.id}>
                <AttachmentChip attachment={a} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </li>
  )
}

function AttachmentChip({ attachment: a, onRemove }: { attachment: Attachment; onRemove?: () => void }) {
  const { t } = useTranslation('admin')
  return (
    <span className="inline-flex max-w-full items-center gap-2 rounded-xl bg-white px-2 py-1.5 text-xs ring-1 ring-navy-100">
      {a.kind === 'photo' && a.url !== '#' ? (
        <img src={a.url} alt="" className="size-8 rounded-lg object-cover" />
      ) : (
        <FontAwesomeIcon icon={a.kind === 'photo' ? faImage : faFile} className="text-navy-400" />
      )}
      <a href={a.url} target="_blank" rel="noreferrer" className="truncate font-medium text-navy-700 hover:underline">
        {a.name}
      </a>
      <span className="shrink-0 text-navy-400">{t('claims.detail.size', { size: formatNumber(Math.max(1, Math.round(a.size / 1000))) })}</span>
      {onRemove && (
        <button type="button" onClick={onRemove} aria-label={t('claims.composer.removeAttachment', { name: a.name })} className="text-navy-300 hover:text-navy-600">
          <FontAwesomeIcon icon={faXmark} />
        </button>
      )}
    </span>
  )
}

const kindOf = (file: File): Attachment['kind'] => (file.type.startsWith('image/') ? 'photo' : file.type.startsWith('video/') ? 'video' : 'file')

/** Réponse au client (pièces jointes) ou demande d'informations complémentaires */
function Composer({ claim }: { claim: Claim }) {
  const { t } = useTranslation('admin')
  const fileId = useId()
  const [body, setBody] = useState('')
  const [files, setFiles] = useState<Attachment[]>([])
  const clear = () => {
    setBody('')
    setFiles([])
  }
  const reply = useAdminMutation(replyClaim, { success: t('claims.composer.sent'), onSuccess: clear })
  const ask = useAdminMutation(requestClaimInfo, { success: t('claims.composer.infoRequested'), onSuccess: clear })
  const busy = reply.isPending || ask.isPending
  const empty = !body.trim()

  const addFiles = (list: FileList | null) => {
    if (!list) return
    setFiles((prev) => [
      ...prev,
      ...[...list].map((f) => ({ id: mockId('att'), name: f.name, kind: kindOf(f), size: f.size, url: URL.createObjectURL(f) })),
    ])
  }

  return (
    <div className="space-y-3 border-t border-navy-50 p-5 sm:p-6">
      <TextArea label={t('claims.composer.label')} rows={4} value={body} placeholder={t('claims.composer.placeholder')} onChange={(e) => setBody(e.target.value)} />
      {files.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {files.map((f) => (
            <li key={f.id}>
              <AttachmentChip attachment={f} onRemove={() => setFiles((prev) => prev.filter((x) => x.id !== f.id))} />
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <label htmlFor={fileId} className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-xl px-3.5 text-sm font-semibold text-navy-600 hover:bg-navy-50">
          <FontAwesomeIcon icon={faPaperclip} />
          {t('claims.composer.attach')}
        </label>
        <input
          id={fileId}
          type="file"
          multiple
          accept="image/*,video/*,application/pdf"
          className="sr-only"
          onChange={(e) => {
            addFiles(e.target.files)
            e.target.value = ''
          }}
        />
        <div className="flex-1" />
        <Button variant="outline" size="sm" icon={faCircleQuestion} disabled={empty || busy} loading={ask.isPending} onClick={() => ask.mutate({ id: claim.id, body: body.trim() })}>
          {t('claims.composer.requestInfo')}
        </Button>
        <Button size="sm" icon={faPaperPlane} disabled={empty || busy} loading={reply.isPending} onClick={() => reply.mutate({ id: claim.id, body: body.trim(), attachments: files })}>
          {t('claims.composer.send')}
        </Button>
      </div>
      <p className="text-xs text-navy-400">{t('claims.composer.hint')}</p>
    </div>
  )
}

/** Assignation à un agent du support */
function AssignCard({ claim, disabled }: { claim: Claim; disabled: boolean }) {
  const { t } = useTranslation('admin')
  const agents = useQuery({ queryKey: [ADMIN_QK, 'claims', 'agents'], queryFn: fetchAgents })
  const [agent, setAgent] = useState(claim.assigneeName ?? '')
  const assign = useAdminMutation(assignClaim, { success: t('claims.assign.done') })

  return (
    <Card>
      <CardHeader title={t('claims.assign.title')} subtitle={claim.assigneeName ?? t('claims.filters.unassigned')} />
      <CardBody className="flex items-center gap-2">
        <FilterSelect
          label={t('claims.columns.agent')}
          value={agent}
          disabled={disabled}
          onChange={(e) => setAgent(e.target.value)}
          className="min-w-0 flex-1"
          options={[{ value: '', label: t('common.choose') }, ...(agents.data ?? []).map((a) => ({ value: a.name, label: a.name }))]}
        />
        <IconButton
          icon={faUserCheck}
          label={t('claims.assign.action')}
          disabled={disabled || !agent || agent === claim.assigneeName || assign.isPending}
          onClick={() => assign.mutate({ id: claim.id, agentName: agent })}
          className="bg-navy-700 text-white hover:bg-navy-800 hover:text-white"
        />
      </CardBody>
    </Card>
  )
}
