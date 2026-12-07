import { faComments, faHeadset, faPaperPlane, faRobot, faStar, faUser } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useQuery } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Checkbox, FilterSelect, TextArea } from '@/components/forms/inputs'
import { SearchInput } from '@/components/forms/SearchInput'
import { Alert } from '@/components/ui/Alert'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/EmptyState'
import { Skeleton } from '@/components/ui/Skeleton'
import type { Tone } from '@/domain/statuses'
import { cn } from '@/lib/cn'
import { formatDateTime, formatRelative } from '@/lib/format'
import { matches } from '@/lib/text'
import { CONVERSATION_STATUSES, type Conversation, type ConversationStatus } from '../../demo/assistant'
import { ADMIN_QK, useActor, useAdminMutation, useCan, useDialog } from '../../hooks'
import { closeConversation, fetchConversations, replyConversation, takeOverConversation } from '../../services/assistant'
import { AdminConfirm } from '../Dialogs'
import { ListToolbar } from '../ListToolbar'

export const CONVERSATION_TONES: Record<ConversationStatus, Tone> = { aiResolved: 'success', waitingAgent: 'warning', agentHandling: 'info', closed: 'neutral' }

type Filters = { q: string; status: string; transferred: string; conv: string }

// Onglet « Conversations » : liste filtrable + fil de la conversation sélectionnée
export function AssistantConversations({ filters, setFilter, onReset }: { filters: Filters; setFilter: (key: keyof Filters, value: string) => void; onReset: () => void }) {
  const { t } = useTranslation('admin')
  const query = useQuery({ queryKey: [ADMIN_QK, 'assistant', 'conversations'], queryFn: fetchConversations })

  const rows = useMemo(
    () =>
      query.data?.filter(
        (c) =>
          (!filters.status || c.status === filters.status) &&
          (!filters.transferred || c.transferred) &&
          matches(filters.q, c.visitorName, ...c.messages.map((m) => m.body)),
      ),
    [query.data, filters.q, filters.status, filters.transferred],
  )
  const selected = query.data?.find((c) => c.id === filters.conv) ?? rows?.[0]
  const activeCount = [filters.q, filters.status, filters.transferred].filter(Boolean).length

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
      <Card className="self-start">
        <ListToolbar activeCount={activeCount} onReset={onReset} className="lg:flex-col lg:items-stretch">
          <SearchInput value={filters.q} onChange={(v) => setFilter('q', v)} placeholder={t('assistant.conversations.search')} />
          <FilterSelect
            label={t('common.status')}
            value={filters.status}
            onChange={(e) => setFilter('status', e.target.value)}
            options={[{ value: '', label: t('common.allStatuses') }, ...CONVERSATION_STATUSES.map((s) => ({ value: s, label: t(`assistant.statuses.${s}`) }))]}
          />
          <Checkbox
            label={t('assistant.conversations.transferredOnly')}
            checked={filters.transferred === '1'}
            onChange={(e) => setFilter('transferred', e.target.checked ? '1' : '')}
            className="px-1"
          />
        </ListToolbar>
        {query.isPending ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 4 }, (_, i) => (
              <Skeleton key={i} className="h-16 w-full" />
            ))}
          </div>
        ) : !rows?.length ? (
          <EmptyState icon={faComments} title={t('common:states.noResults')} />
        ) : (
          <ul className="max-h-[70dvh] divide-y divide-navy-50 overflow-y-auto">
            {rows.map((c) => {
              const last = c.messages[c.messages.length - 1]
              const active = selected?.id === c.id
              return (
                <li key={c.id}>
                  <button
                    type="button"
                    onClick={() => setFilter('conv', c.id)}
                    aria-current={active || undefined}
                    className={cn('w-full px-5 py-3.5 text-left transition-colors', active ? 'bg-mist-blue' : 'hover:bg-navy-50/60')}
                  >
                    <span className="flex items-center justify-between gap-2">
                      <span className="truncate text-sm font-semibold text-navy-700">{c.visitorName}</span>
                      <span className="shrink-0 text-xs text-navy-400">{formatRelative(c.updatedAt)}</span>
                    </span>
                    <span className="mt-0.5 block truncate text-sm text-navy-500">{last?.body}</span>
                    <span className="mt-2 flex flex-wrap items-center gap-1.5">
                      <Badge tone={CONVERSATION_TONES[c.status]}>{t(`assistant.statuses.${c.status}`)}</Badge>
                      <span className="text-xs text-navy-400">
                        {t(`assistant.pages.${c.page}`)} · {c.language.toUpperCase()} · {t('assistant.conversations.messages', { count: c.messages.length })}
                      </span>
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </Card>

      {selected ? (
        <ConversationPanel key={selected.id} conversation={selected} />
      ) : (
        !query.isPending && (
          <Card>
            <EmptyState icon={faComments} title={t('assistant.conversations.selectOne')} />
          </Card>
        )
      )}
    </div>
  )
}

function ConversationPanel({ conversation: c }: { conversation: Conversation }) {
  const { t } = useTranslation('admin')
  const can = useCan()
  const actor = useActor()
  const manage = can('assistant', 'manage')
  const [reply, setReply] = useState('')
  const takeover = useDialog()
  const takeOver = useAdminMutation((id: string, a) => takeOverConversation(id, a), { success: t('assistant.conversations.takenOver'), onSuccess: takeover.close })
  const send = useAdminMutation(replyConversation, { success: t('assistant.conversations.replySent'), onSuccess: () => setReply('') })
  const close = useAdminMutation(closeConversation, { success: t('assistant.conversations.closedToast') })

  const canTakeOver = manage && (c.status === 'waitingAgent' || c.status === 'aiResolved')
  const canReply = manage && c.status === 'agentHandling'

  return (
    <Card className="flex flex-col">
      <CardHeader
        title={c.visitorName}
        subtitle={
          <>
            {t(`assistant.visitorKinds.${c.visitorKind}`)} · {t(`assistant.pages.${c.page}`)} · {c.language.toUpperCase()} · {formatDateTime(c.startedAt)}
          </>
        }
        action={<Badge tone={CONVERSATION_TONES[c.status]}>{t(`assistant.statuses.${c.status}`)}</Badge>}
      />
      <CardBody className="flex flex-1 flex-col gap-4">
        {c.agentName && (
          <p className="text-sm text-navy-500">
            <FontAwesomeIcon icon={faHeadset} className="mr-2 text-navy-300" />
            {t('assistant.conversations.handledBy', { name: c.agentName })}
          </p>
        )}
        {c.satisfaction !== undefined && (
          <p className="text-sm text-navy-500">
            <FontAwesomeIcon icon={faStar} className="mr-2 text-amber-500" />
            {t('assistant.conversations.satisfaction', { value: c.satisfaction })}
          </p>
        )}

        <ol className="space-y-3 rounded-2xl bg-surface p-4">
          {c.messages.map((m) => {
            const mine = m.from !== 'visitor'
            return (
              <li key={m.id} className={cn('flex gap-2.5', mine && 'flex-row-reverse')}>
                <span
                  aria-hidden
                  className={cn(
                    'grid size-8 shrink-0 place-items-center rounded-full text-xs',
                    m.from === 'visitor' ? 'bg-navy-100 text-navy-600' : m.from === 'ai' ? 'bg-turquoise-50 text-turquoise-600' : 'bg-navy-700 text-white',
                  )}
                >
                  <FontAwesomeIcon icon={m.from === 'visitor' ? faUser : m.from === 'ai' ? faRobot : faHeadset} />
                </span>
                <div className={cn('max-w-[80%]', mine && 'text-right')}>
                  <div
                    className={cn(
                      'inline-block rounded-2xl px-4 py-2.5 text-left text-sm whitespace-pre-line',
                      m.from === 'visitor' && 'rounded-tl-sm bg-white text-navy-700 ring-1 ring-navy-100',
                      m.from === 'ai' && 'rounded-tr-sm bg-turquoise-50 text-navy-700',
                      m.from === 'agent' && 'rounded-tr-sm bg-navy-700 text-white',
                    )}
                  >
                    {m.body}
                  </div>
                  <p className="mt-1 text-xs text-navy-400">
                    {m.from === 'visitor' ? c.visitorName : m.from === 'ai' ? t('assistant.conversations.ai') : (m.authorName ?? t('assistant.conversations.agent'))} · {formatDateTime(m.at)}
                  </p>
                </div>
              </li>
            )
          })}
        </ol>

        {c.status === 'waitingAgent' && <Alert tone="warning" title={t('assistant.conversations.waitingAlert')} />}

        {canTakeOver && (
          <div className="flex justify-end">
            <Button icon={faHeadset} onClick={() => takeover.open(true)}>
              {t('assistant.conversations.takeOver')}
            </Button>
          </div>
        )}

        {canReply && (
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault()
              if (reply.trim()) send.mutate({ id: c.id, body: reply })
            }}
          >
            {c.agentName && c.agentName !== actor.name && <Alert tone="info" title={t('assistant.conversations.otherAgent', { name: c.agentName })} />}
            <TextArea label={t('assistant.conversations.reply')} rows={3} value={reply} onChange={(e) => setReply(e.target.value)} placeholder={t('assistant.conversations.replyPlaceholder')} />
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="outline" loading={close.isPending} onClick={() => close.mutate(c.id)}>
                {t('assistant.conversations.close')}
              </Button>
              <Button type="submit" icon={faPaperPlane} loading={send.isPending} disabled={!reply.trim()}>
                {t('common:actions.send')}
              </Button>
            </div>
          </form>
        )}
      </CardBody>

      <AdminConfirm
        open={takeover.isOpen}
        onClose={takeover.close}
        onConfirm={() => takeOver.mutate(c.id)}
        title={t('assistant.conversations.takeOverTitle')}
        confirmLabel={t('assistant.conversations.takeOver')}
        loading={takeOver.isPending}
      >
        <p className="text-sm text-navy-500">{t('assistant.conversations.takeOverBody', { name: c.visitorName })}</p>
        <p className="mt-3 text-xs text-navy-400">{t('common.auditNotice')}</p>
      </AdminConfirm>
    </Card>
  )
}
