import { faCircle, faComments, faHeadset, faRobot, faXmark } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useQuery } from '@tanstack/react-query'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router-dom'
import { useCurrentUser } from '@/auth/AuthProvider'
import { ConversationThread } from '@/components/messaging/ConversationThread'
import { IconButton } from '@/components/ui/Button'
import { Skeleton } from '@/components/ui/Skeleton'
import { CLIENT_PATHS } from '@/features/client/nav'
import { clientKeys } from '@/features/client/services/keys'
import { fetchConversations, fetchSupportHours, lastSeenMessages, markMessagesSeen, unreadConversations } from '@/features/client/services/messages'
import { cn } from '@/lib/cn'
import { formatDateTime } from '@/lib/format'

type Props = {
  space: 'client' | 'partner'
  /** Barre d'onglets mobile en bas d'écran : la bulle se place au-dessus */
  aboveBottomNav?: boolean
}

// Bulle de l'assistant IA (CDC §3) : bouton flottant en bas à droite des espaces Client et Partenaire,
// panneau latéral reprenant la messagerie (assistant, puis agent du support), horaires du support dans l'en-tête.
export function AssistantBubble({ space, aboveBottomNav }: Props) {
  const { t } = useTranslation()
  const user = useCurrentUser()
  const { pathname } = useLocation()
  const [open, setOpen] = useState(false)
  const [selected, setSelected] = useState<string | null>(null)
  const [seenAt, setSeenAt] = useState(() => lastSeenMessages(user.id))
  const titleId = useId()
  const panelRef = useRef<HTMLDivElement>(null)

  // Nouvelles réponses toutes les 60 s tant que l'onglet est visible (TanStack Query ne rafraîchit pas un onglet caché)
  const conversations = useQuery({
    queryKey: clientKeys.conversations(user.id),
    queryFn: () => fetchConversations(user.id),
    refetchInterval: 60_000,
    refetchIntervalInBackground: false,
  })
  const hours = useQuery({ queryKey: ['public', 'support-hours'], queryFn: fetchSupportHours, staleTime: 5 * 60_000, retry: false })

  const list = conversations.data
  const unread = unreadConversations(list, seenAt)

  // Panneau ouvert : tout est considéré lu (badge remis à zéro, y compris quand une réponse arrive)
  useEffect(() => {
    if (!open) return
    markMessagesSeen(user.id)
    setSeenAt(lastSeenMessages(user.id))
  }, [open, user.id, list])

  // Fermeture à la navigation et à la touche Échap
  useEffect(() => setOpen(false), [pathname])
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('keydown', onKey)
    panelRef.current?.focus()
    return () => document.removeEventListener('keydown', onKey)
  }, [open])

  // La page Messagerie de l'Espace Client affiche déjà le fil : pas de bulle par-dessus
  if (space === 'client' && pathname.startsWith(CLIENT_PATHS.messages)) return null

  const current = list?.find((c) => c.id === selected) ?? list?.[0]
  const support = hours.data

  return (
    <>
      <motion.button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label={open ? t('assistant.close') : t('assistant.open')}
        aria-expanded={open}
        aria-controls={titleId}
        whileTap={{ scale: 0.94 }}
        className={cn(
          'fixed right-4 z-40 grid size-14 place-items-center rounded-full bg-gradient-to-br from-brand-500 to-brand-400 text-white shadow-xl ring-4 ring-white/70 transition-colors hover:from-brand-600 hover:to-brand-500 sm:right-6',
          aboveBottomNav ? 'bottom-24 lg:bottom-6' : 'bottom-6',
        )}
      >
        <FontAwesomeIcon icon={open ? faXmark : faComments} className="text-xl" />
        {!open && unread > 0 && (
          <span className="absolute -top-1 -right-1 grid min-w-6 place-items-center rounded-full bg-navy-700 px-1.5 py-0.5 text-xs font-bold text-white ring-2 ring-white" aria-label={t('assistant.unread', { count: unread })}>
            {unread}
          </span>
        )}
      </motion.button>

      <AnimatePresence>
        {open && (
          <motion.div
            ref={panelRef}
            role="dialog"
            aria-modal="false"
            aria-labelledby={titleId}
            tabIndex={-1}
            initial={{ opacity: 0, x: 32 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 32 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className={cn(
              'fixed right-0 z-40 flex w-full flex-col bg-white shadow-2xl outline-none sm:right-6 sm:w-[26rem] sm:rounded-3xl sm:ring-1 sm:ring-navy-100/60',
              'top-0 sm:top-auto sm:h-[min(40rem,calc(100dvh-7rem))]',
              aboveBottomNav ? 'bottom-20 sm:bottom-24 lg:bottom-24' : 'bottom-0 sm:bottom-24',
            )}
          >
            <header className="flex items-start gap-3 border-b border-navy-50 px-4 py-3 sm:rounded-t-3xl">
              <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-50 text-brand-500">
                <FontAwesomeIcon icon={current?.kind === 'support' ? faHeadset : faRobot} />
              </span>
              <div className="min-w-0 flex-1">
                <h2 id={titleId} className="font-display text-base font-bold text-navy-700">
                  {t('assistant.title')}
                </h2>
                {support && (
                  <p className="mt-0.5 flex items-center gap-1.5 text-xs text-navy-400">
                    <FontAwesomeIcon icon={faCircle} className={cn('text-[0.4rem]', support.openNow ? 'text-emerald-500' : 'text-navy-300')} />
                    {support.openNow
                      ? t('assistant.supportOpen', { close: support.close })
                      : support.nextOpening
                        ? t('assistant.supportClosedUntil', { when: formatDateTime(support.nextOpening) })
                        : t('assistant.supportClosed')}
                  </p>
                )}
              </div>
              <IconButton icon={faXmark} label={t('assistant.close')} onClick={() => setOpen(false)} className="-mt-1 -mr-2" />
            </header>

            {list && list.length > 1 && (
              <div role="tablist" aria-label={t('assistant.conversations')} className="flex gap-1.5 border-b border-navy-50 px-3 py-2">
                {list.map((c) => {
                  const active = c.id === current?.id
                  return (
                    <button
                      key={c.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setSelected(c.id)}
                      className={cn(
                        'inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-semibold transition-colors',
                        active ? 'bg-navy-700 text-white' : 'bg-navy-50 text-navy-500 hover:bg-navy-100',
                      )}
                    >
                      <FontAwesomeIcon icon={c.kind === 'assistant' ? faRobot : faHeadset} />
                      {t(`client:messages.kinds.${c.kind}`)}
                    </button>
                  )
                })}
              </div>
            )}

            {conversations.isPending ? (
              <div className="flex-1 space-y-3 p-4">
                <Skeleton className="h-16 w-3/4 rounded-2xl" />
                <Skeleton className="ml-auto h-10 w-1/2 rounded-2xl" />
                <Skeleton className="h-16 w-2/3 rounded-2xl" />
              </div>
            ) : conversations.isError ? (
              <p className="flex-1 p-6 text-center text-sm text-navy-400">{t('states.error')}</p>
            ) : current ? (
              <ConversationThread key={current.id} conversation={current} className="flex flex-1" hideHeader onOpen={setSelected} claimPath={space === 'client' ? CLIENT_PATHS.newClaim : undefined} />
            ) : null}
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}
