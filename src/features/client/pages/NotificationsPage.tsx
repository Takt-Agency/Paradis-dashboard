import { faBell } from '@fortawesome/free-regular-svg-icons'
import { faCheckDouble, faChevronRight } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { useCurrentUser } from '@/auth/AuthProvider'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/EmptyState'
import { PageHeader } from '@/components/ui/PageHeader'
import { QueryState } from '@/components/ui/QueryState'
import { Skeleton } from '@/components/ui/Skeleton'
import { Tabs } from '@/components/ui/Tabs'
import { useToast } from '@/components/ui/Toast'
import type { AppNotification } from '@/domain/types'
import { cn } from '@/lib/cn'
import { formatDateTime, formatRelative } from '@/lib/format'
import { fetchNotifications, markAllNotificationsRead, markNotificationRead } from '@/services/notifications'
import { notificationsKey } from '../services/keys'

// Toutes les notifications (CDC §13.7) — même cache que la cloche de l'en-tête
export function NotificationsPage() {
  const { t } = useTranslation('client')
  const user = useCurrentUser()
  const toast = useToast()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const key = notificationsKey(user.id)
  const [tab, setTab] = useState<'all' | 'unread'>('all')
  const query = useQuery({ queryKey: key, queryFn: () => fetchNotifications(user.id) })
  const refresh = () => queryClient.invalidateQueries({ queryKey: key })

  const markAll = useMutation({
    mutationFn: () => markAllNotificationsRead(user.id),
    onSuccess: () => {
      void refresh()
      toast.success(t('notificationsPage.allRead'))
    },
  })
  const markOne = useMutation({ mutationFn: markNotificationRead, onSuccess: refresh })

  const openNotification = (n: AppNotification) => {
    if (!n.read) markOne.mutate(n.id)
    if (n.to) navigate(n.to)
  }

  const unread = (query.data ?? []).filter((n) => !n.read).length

  return (
    <>
      <PageHeader
        title={t('notificationsPage.title')}
        subtitle={t('common:notifications.unread', { count: unread })}
        actions={
          unread > 0 && (
            <Button variant="outline" icon={faCheckDouble} onClick={() => markAll.mutate()} loading={markAll.isPending}>
              {t('common:notifications.markAllRead')}
            </Button>
          )
        }
      />
      <Tabs
        className="mb-4"
        value={tab}
        onChange={setTab}
        items={[
          { key: 'all', label: t('notificationsPage.all'), count: query.data?.length },
          { key: 'unread', label: t('notificationsPage.unread'), count: unread },
        ]}
      />
      <QueryState query={query} skeleton={<Skeleton className="h-64 w-full rounded-2xl" />}>
        {(list) => {
          const visible = tab === 'unread' ? list.filter((n) => !n.read) : list
          return (
            <Card>
              {visible.length === 0 ? (
                <EmptyState icon={faBell} title={t(tab === 'unread' ? 'notificationsPage.noUnread' : 'common:notifications.empty')} />
              ) : (
                <ul className="divide-y divide-navy-50">
                  {visible.map((n) => (
                    <li key={n.id} className={cn('flex items-start gap-3 px-4 py-4 sm:px-5', !n.read && 'bg-mist-blue/60')}>
                      <span aria-hidden className={cn('mt-0.5 grid size-10 shrink-0 place-items-center rounded-xl', n.read ? 'bg-navy-50 text-navy-300' : 'bg-brand-50 text-brand-500')}>
                        <FontAwesomeIcon icon={faBell} />
                      </span>
                      <button type="button" onClick={() => openNotification(n)} className="min-w-0 flex-1 text-left" disabled={!n.to && n.read}>
                        <span className="flex items-center gap-2">
                          {!n.read && <span className="size-2 shrink-0 rounded-full bg-brand-500" role="img" aria-label={t('notificationsPage.unreadLabel')} />}
                          <span className={cn('text-[0.9375rem]', n.read ? 'text-navy-600' : 'font-semibold text-navy-700')}>{n.title}</span>
                        </span>
                        <span className="mt-0.5 block text-sm text-navy-500">{n.body}</span>
                        <time dateTime={n.at} title={formatDateTime(n.at)} className="mt-1 block text-xs text-navy-300">
                          {formatRelative(n.at)}
                        </time>
                      </button>
                      <div className="flex shrink-0 items-center gap-1">
                        {!n.read && (
                          <Button size="sm" variant="ghost" onClick={() => markOne.mutate(n.id)} className="max-sm:hidden">
                            {t('notificationsPage.markRead')}
                          </Button>
                        )}
                        {n.to && <FontAwesomeIcon icon={faChevronRight} className="text-xs text-navy-300" aria-hidden />}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          )
        }}
      </QueryState>
    </>
  )
}
