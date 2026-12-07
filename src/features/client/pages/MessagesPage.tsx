import { faArrowLeft, faHeadset, faPaperPlane, faRobot, faUserTie } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import type { TFunction } from 'i18next'
import { useTranslation } from 'react-i18next'
import { useCurrentUser } from '@/auth/AuthProvider'
import { Avatar } from '@/components/ui/Avatar'
import { Button, IconButton } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { PageHeader } from '@/components/ui/PageHeader'
import { QueryState } from '@/components/ui/QueryState'
import { Skeleton } from '@/components/ui/Skeleton'
import { useToast } from '@/components/ui/Toast'
import { cn } from '@/lib/cn'
import { formatDateTime, formatRelative } from '@/lib/format'
import type { ChatMessage, Conversation } from '../mocks'
import { CLIENT_PATHS } from '../nav'
import { clientKeys } from '../services/keys'
import { fetchConversations, requestAgent, sendChatMessage } from '../services/messages'

// Messagerie (CDC §13.5, §14) : assistant IA et support Paradis Direct
export function MessagesPage() {
  const { t } = useTranslation('client')
  const user = useCurrentUser()
  const query = useQuery({ queryKey: clientKeys.conversations(user.id), queryFn: () => fetchConversations(user.id) })
  const [selected, setSelected] = useState<string | null>(null)
  // Sur mobile : liste OU conversation ; sur grand écran : les deux côte à côte
  const [mobileThread, setMobileThread] = useState(false)

  const open = (id: string) => {
    setSelected(id)
    setMobileThread(true)
  }

  return (
    <>
      <PageHeader title={t('messages.title')} subtitle={t('messages.subtitle')} />
      <QueryState query={query} skeleton={<Skeleton className="h-[32rem] w-full rounded-2xl" />}>
        {(list) => {
          const current = list.find((c) => c.id === selected) ?? list[0]
          return (
            <Card className="grid grid-cols-1 h-[calc(100dvh-16rem)] min-h-[28rem] overflow-hidden lg:h-[calc(100dvh-14rem)] lg:grid-cols-[20rem_1fr]">
              <aside className={cn('overflow-y-auto border-navy-50 lg:block lg:border-r', mobileThread ? 'hidden' : 'block')} aria-label={t('messages.conversations')}>
                <ul className="divide-y divide-navy-50">
                  {list.map((c) => {
                    const last = c.messages[c.messages.length - 1]
                    const active = c.id === current?.id
                    return (
                      <li key={c.id}>
                        <button
                          type="button"
                          onClick={() => open(c.id)}
                          aria-current={active ? 'true' : undefined}
                          className={cn('flex w-full gap-3 px-4 py-4 text-left transition-colors', active ? 'bg-mist-blue' : 'hover:bg-navy-50')}
                        >
                          <ConversationIcon kind={c.kind} />
                          <span className="min-w-0 flex-1">
                            <span className="flex items-baseline justify-between gap-2">
                              <span className="truncate font-semibold text-navy-700">{t(`messages.kinds.${c.kind}`)}</span>
                              <span className="shrink-0 text-xs text-navy-300">{formatRelative(c.updatedAt)}</span>
                            </span>
                            {last && <span className="mt-0.5 block truncate text-sm text-navy-400">{messageText(t, last)}</span>}
                          </span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              </aside>
              {current && (
                <Thread
                  key={current.id}
                  conversation={current}
                  className={cn('lg:flex', mobileThread ? 'flex' : 'hidden')}
                  onBack={() => setMobileThread(false)}
                  onOpen={(id) => open(id)}
                />
              )}
            </Card>
          )
        }}
      </QueryState>
    </>
  )
}

type T = TFunction<'client'>
const messageText = (t: T, m: ChatMessage) => (m.bodyKey ? t(m.bodyKey) : (m.body ?? ''))

function ConversationIcon({ kind }: { kind: Conversation['kind'] }) {
  return (
    <span aria-hidden className={cn('grid size-10 shrink-0 place-items-center rounded-full', kind === 'assistant' ? 'bg-brand-50 text-brand-500' : 'bg-turquoise-50 text-turquoise-600')}>
      <FontAwesomeIcon icon={kind === 'assistant' ? faRobot : faHeadset} />
    </span>
  )
}

function Thread({ conversation: c, className, onBack, onOpen }: { conversation: Conversation; className?: string; onBack: () => void; onOpen: (id: string) => void }) {
  const { t } = useTranslation('client')
  const user = useCurrentUser()
  const toast = useToast()
  const queryClient = useQueryClient()
  const [draft, setDraft] = useState('')
  const endRef = useRef<HTMLDivElement>(null)
  const key = clientKeys.conversations(user.id)

  const send = useMutation({
    mutationFn: (body: string) => sendChatMessage(user.id, c.id, body),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: key }),
    onError: () => toast.error(t('errors.generic')),
  })
  const handoff = useMutation({
    mutationFn: () => requestAgent(user.id),
    onSuccess: async (conv) => {
      await queryClient.invalidateQueries({ queryKey: key })
      onOpen(conv.id)
      toast.success(t('messages.handoffToast'))
    },
  })

  const count = c.messages.length + (send.isPending ? 1 : 0)
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end', behavior: 'smooth' })
  }, [count])

  const submit = (e?: FormEvent) => {
    e?.preventDefault()
    const body = draft.trim()
    if (!body || send.isPending) return
    setDraft('')
    send.mutate(body)
  }
  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      submit()
    }
  }

  return (
    <section className={cn('min-h-0 flex-col', className)} aria-label={t(`messages.kinds.${c.kind}`)}>
      <header className="flex items-center gap-3 border-b border-navy-50 px-4 py-3">
        <IconButton icon={faArrowLeft} label={t('messages.back')} onClick={onBack} className="-ml-2 lg:hidden" />
        <ConversationIcon kind={c.kind} />
        <div className="min-w-0">
          <p className="font-semibold text-navy-700">{t(`messages.kinds.${c.kind}`)}</p>
          <p className="text-xs text-navy-400">{t(`messages.kindHints.${c.kind}`)}</p>
        </div>
      </header>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto bg-surface/60 p-4" role="log" aria-live="polite">
        {c.messages.map((m) => {
          if (m.author === 'system')
            return (
              <p key={m.id} className="mx-auto max-w-md rounded-full bg-navy-50 px-4 py-1.5 text-center text-xs text-navy-500">
                {messageText(t, m)}
              </p>
            )
          const mine = m.author === 'client'
          return (
            <div key={m.id} className={cn('flex gap-2.5', mine && 'flex-row-reverse')}>
              {mine ? (
                <Avatar name={`${user.firstName} ${user.lastName}`} className="size-8" />
              ) : (
                <span aria-hidden className={cn('grid size-8 shrink-0 place-items-center rounded-full text-sm', m.author === 'assistant' ? 'bg-brand-50 text-brand-500' : 'bg-turquoise-50 text-turquoise-600')}>
                  <FontAwesomeIcon icon={m.author === 'assistant' ? faRobot : faHeadset} />
                </span>
              )}
              <div className={cn('max-w-[80%]', mine && 'text-right')}>
                <div
                  className={cn(
                    'inline-block rounded-2xl px-4 py-2.5 text-left text-sm whitespace-pre-line',
                    mine ? 'rounded-tr-md bg-navy-700 text-white' : 'rounded-tl-md bg-white text-navy-700 ring-1 ring-navy-100/70',
                  )}
                >
                  {!mine && m.authorName && <p className="mb-0.5 text-xs font-semibold text-turquoise-600">{m.authorName}</p>}
                  {messageText(t, m)}
                </div>
                <p className="mt-1 text-[0.6875rem] text-navy-300">
                  <time dateTime={m.at} title={formatDateTime(m.at)}>
                    {formatRelative(m.at)}
                  </time>
                </p>
                {m.handoff && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    <Button size="sm" variant="secondary" icon={faUserTie} onClick={() => handoff.mutate()} loading={handoff.isPending}>
                      {t('messages.talkToAgent')}
                    </Button>
                    <Button size="sm" variant="outline" to={CLIENT_PATHS.newClaim}>
                      {t('messages.openClaim')}
                    </Button>
                  </div>
                )}
              </div>
            </div>
          )
        })}
        {send.isPending && (
          <>
            <div className="flex flex-row-reverse gap-2.5">
              <div className="max-w-[80%] rounded-2xl rounded-tr-md bg-navy-700/80 px-4 py-2.5 text-sm whitespace-pre-line text-white">{send.variables}</div>
            </div>
            <p className="flex items-center gap-2 text-xs text-navy-400" role="status">
              <span className="flex gap-1" aria-hidden>
                <span className="size-1.5 animate-bounce rounded-full bg-navy-300" />
                <span className="size-1.5 animate-bounce rounded-full bg-navy-300 [animation-delay:150ms]" />
                <span className="size-1.5 animate-bounce rounded-full bg-navy-300 [animation-delay:300ms]" />
              </span>
              {t(c.kind === 'assistant' ? 'messages.assistantTyping' : 'messages.agentTyping')}
            </p>
          </>
        )}
        <div ref={endRef} />
      </div>

      <form onSubmit={submit} className="flex items-end gap-2 border-t border-navy-50 p-3">
        <label htmlFor={`draft-${c.id}`} className="sr-only">
          {t('messages.inputLabel')}
        </label>
        <textarea
          id={`draft-${c.id}`}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={onKeyDown}
          rows={1}
          maxLength={1000}
          placeholder={t(c.kind === 'assistant' ? 'messages.placeholderAssistant' : 'messages.placeholderSupport')}
          className="max-h-32 min-h-11 flex-1 resize-none rounded-xl bg-white px-4 py-2.5 text-[0.9375rem] text-navy-700 ring-1 ring-navy-100 outline-none ring-inset placeholder:text-navy-300 focus:ring-2 focus:ring-turquoise-500"
        />
        <Button type="submit" icon={faPaperPlane} disabled={!draft.trim()} loading={send.isPending} aria-label={t('common:actions.send')} className="px-4">
          <span className="max-sm:sr-only">{t('common:actions.send')}</span>
        </Button>
      </form>
    </section>
  )
}
