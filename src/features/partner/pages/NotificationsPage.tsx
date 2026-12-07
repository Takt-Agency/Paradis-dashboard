import { faBell, faCheckDouble } from '@fortawesome/free-solid-svg-icons'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/EmptyState'
import { PageHeader } from '@/components/ui/PageHeader'
import { QueryState } from '@/components/ui/QueryState'
import { cn } from '@/lib/cn'
import { formatDateTime, formatRelative } from '@/lib/format'
import { fetchNotifications, markAllNotificationsRead, markNotificationRead } from '@/services/notifications'
import { usePartnerAccess } from '../hooks/usePartnerAccess'

// Notifications du partenaire (CDC §18) — même source que la cloche de l'en-tête
export function NotificationsPage() {
  const { t } = useTranslation('partner')
  const { user } = usePartnerAccess()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const key = ['notifications', user.id]
  const query = useQuery({ queryKey: key, queryFn: () => fetchNotifications(user.id) })
  const refresh = () => queryClient.invalidateQueries({ queryKey: key })
  const markAll = useMutation({ mutationFn: () => markAllNotificationsRead(user.id), onSuccess: refresh })
  const markOne = useMutation({ mutationFn: markNotificationRead, onSuccess: refresh })
  const unread = query.data?.filter((n) => !n.read).length ?? 0

  return (
    <>
      <PageHeader
        title={t('notifications.title')}
        subtitle={t('common:notifications.unread', { count: unread })}
        actions={
          <Button variant="outline" icon={faCheckDouble} onClick={() => markAll.mutate()} disabled={unread === 0} loading={markAll.isPending}>
            {t('common:notifications.markAllRead')}
          </Button>
        }
      />
      <QueryState query={query}>
        {(list) => (
          <Card>
            {list.length === 0 ? (
              <EmptyState icon={faBell} title={t('common:notifications.empty')} />
            ) : (
              <ul className="divide-y divide-navy-50">
                {list.map((n) => (
                  <li key={n.id}>
                    <button
                      type="button"
                      onClick={() => {
                        if (!n.read) markOne.mutate(n.id)
                        if (n.to) navigate(n.to)
                      }}
                      className="flex w-full gap-4 px-5 py-4 text-left hover:bg-mist-blue sm:px-6"
                    >
                      <span aria-hidden className={cn('mt-1.5 size-2.5 shrink-0 rounded-full', n.read ? 'bg-navy-100' : 'bg-brand-500')} />
                      <span className="min-w-0 flex-1">
                        <span className={cn('block', n.read ? 'text-navy-600' : 'font-semibold text-navy-700')}>
                          {n.title}
                          {!n.read && <span className="sr-only"> · {t('notifications.unread')}</span>}
                        </span>
                        <span className="mt-0.5 block text-sm text-navy-500">{n.body}</span>
                      </span>
                      <time dateTime={n.at} title={formatDateTime(n.at)} className="shrink-0 text-xs text-navy-400">
                        {formatRelative(n.at)}
                      </time>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        )}
      </QueryState>
    </>
  )
}
