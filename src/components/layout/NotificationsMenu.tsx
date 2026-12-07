import { faBell } from '@fortawesome/free-regular-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { useCurrentUser } from '@/auth/AuthProvider'
import { Menu } from '@/components/ui/Menu'
import { cn } from '@/lib/cn'
import { formatRelative } from '@/lib/format'
import { fetchNotifications, markAllNotificationsRead, markNotificationRead } from '@/services/notifications'

// Cloche de l'en-tête : compteur de non lues et dernières notifications.
// `allPath` : page « toutes les notifications » de l'espace (absente du back-office).
export function NotificationsMenu({ allPath }: { allPath?: string }) {
  const { t } = useTranslation()
  const user = useCurrentUser()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const key = ['notifications', user.id]
  const { data = [] } = useQuery({ queryKey: key, queryFn: () => fetchNotifications(user.id) })
  const unread = data.filter((n) => !n.read).length
  const refresh = () => queryClient.invalidateQueries({ queryKey: key })
  const markAll = useMutation({ mutationFn: () => markAllNotificationsRead(user.id), onSuccess: refresh })
  const markOne = useMutation({ mutationFn: markNotificationRead, onSuccess: refresh })

  return (
    <Menu
      className="w-[min(24rem,calc(100vw-2rem))] p-0"
      trigger={({ toggle, open }) => (
        <button
          type="button"
          onClick={toggle}
          aria-expanded={open}
          aria-label={`${t('notifications.title')}${unread ? ` — ${t('notifications.unread', { count: unread })}` : ''}`}
          className="relative grid size-11 place-items-center rounded-full bg-white text-navy-600 shadow-card ring-1 ring-navy-100/50 hover:text-navy-700"
        >
          <FontAwesomeIcon icon={faBell} className="text-lg" />
          {unread > 0 && (
            <span className="absolute -top-0.5 -right-0.5 grid min-w-5 place-items-center rounded-full bg-brand-500 ring-2 ring-white px-1 text-[0.625rem] leading-5 font-bold text-white">
              {unread}
            </span>
          )}
        </button>
      )}
    >
      {(close) => (
        <div>
          <div className="flex items-center justify-between border-b border-navy-50 px-4 py-3">
            <p className="font-semibold text-navy-700">{t('notifications.title')}</p>
            {unread > 0 && (
              <button type="button" onClick={() => markAll.mutate()} className="text-xs font-semibold text-turquoise-600 hover:underline">
                {t('notifications.markAllRead')}
              </button>
            )}
          </div>
          {data.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-navy-400">{t('notifications.empty')}</p>
          ) : (
            <ul className="max-h-96 overflow-y-auto p-1.5">
              {data.slice(0, 8).map((n) => (
                <li key={n.id}>
                  <button
                    type="button"
                    onClick={() => {
                      if (!n.read) markOne.mutate(n.id)
                      close()
                      if (n.to) navigate(n.to)
                    }}
                    className="flex w-full gap-3 rounded-xl px-3 py-2.5 text-left hover:bg-navy-50"
                  >
                    <span aria-hidden className={cn('mt-1.5 size-2 shrink-0 rounded-full', n.read ? 'bg-transparent' : 'bg-brand-500')} />
                    <span className="min-w-0">
                      <span className={cn('block text-sm', n.read ? 'text-navy-600' : 'font-semibold text-navy-700')}>{n.title}</span>
                      <span className="mt-0.5 block text-sm text-navy-400">{n.body}</span>
                      <span className="mt-1 block text-xs text-navy-300">{formatRelative(n.at)}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {allPath && (
            <button
              type="button"
              onClick={() => (close(), navigate(allPath))}
              className="block w-full border-t border-navy-50 px-4 py-3 text-center text-sm font-semibold text-turquoise-600 hover:bg-navy-50"
            >
              {t('notifications.seeAll')}
            </button>
          )}
        </div>
      )}
    </Menu>
  )
}
