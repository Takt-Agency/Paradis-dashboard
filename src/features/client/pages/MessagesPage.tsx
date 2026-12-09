import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useCurrentUser } from '@/auth/AuthProvider'
import { ConversationIcon, ConversationThread, messageText } from '@/components/messaging/ConversationThread'
import { Card } from '@/components/ui/Card'
import { PageHeader } from '@/components/ui/PageHeader'
import { QueryState } from '@/components/ui/QueryState'
import { Skeleton } from '@/components/ui/Skeleton'
import { cn } from '@/lib/cn'
import { formatRelative } from '@/lib/format'
import { clientKeys } from '../services/keys'
import { fetchConversations, markMessagesSeen } from '../services/messages'

// Messagerie (CDC §13.5, §14) : assistant IA et support Paradis Direct. Le fil est partagé avec la bulle de l'assistant.
export function MessagesPage() {
  const { t } = useTranslation('client')
  const user = useCurrentUser()
  const query = useQuery({ queryKey: clientKeys.conversations(user.id), queryFn: () => fetchConversations(user.id) })
  // Les réponses affichées ici sont lues : le badge de la bulle se remet à zéro
  useEffect(() => {
    if (query.data) markMessagesSeen(user.id)
  }, [query.data, user.id])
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
                <ConversationThread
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
