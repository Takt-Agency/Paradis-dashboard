import { faBell } from '@fortawesome/free-regular-svg-icons'
import { faCheckDouble, faChevronRight, faSliders } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { useCurrentUser } from '@/auth/AuthProvider'
import { Button } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/EmptyState'
import { PageHeader } from '@/components/ui/PageHeader'
import { QueryState } from '@/components/ui/QueryState'
import { Skeleton } from '@/components/ui/Skeleton'
import { Tabs } from '@/components/ui/Tabs'
import { useToast } from '@/components/ui/Toast'
import type { AppNotification } from '@/domain/types'
import { cn } from '@/lib/cn'
import { formatDateTime, formatRelative } from '@/lib/format'
import {
  fetchNotificationPreferences,
  fetchNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  updateNotificationPreferences,
  type NotificationPreference,
  type NotificationPrefsInput,
} from '@/services/notifications'
import { Toggle } from '../components/Toggle'
import { GROUP_ICONS, notificationIcon, type NotificationGroup } from '../lib/notificationKinds'
import { notificationsKey } from '../services/keys'

// Toutes les notifications (CDC §13.7) — même cache que la cloche de l'en-tête — et préférences par type (e-mail / in-app)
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
                        <FontAwesomeIcon icon={notificationIcon(n.kind)} />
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

      <PreferencesCard />
    </>
  )
}

/** Ordre d'affichage des catégories ; les catégories inconnues suivent */
const GROUP_ORDER: string[] = ['booking', 'payment', 'event', 'rental', 'claim', 'messaging']

/** Préférences par type de notification : interrupteurs e-mail / in-app, enregistrés immédiatement (mise à jour optimiste) */
function PreferencesCard() {
  const { t, i18n } = useTranslation('client')
  const user = useCurrentUser()
  const toast = useToast()
  const queryClient = useQueryClient()
  const key = [...notificationsKey(user.id), 'preferences'] as const
  const query = useQuery({ queryKey: key, queryFn: () => fetchNotificationPreferences(user.id) })
  const lang = i18n.resolvedLanguage === 'en' ? 'en' : 'fr'

  const update = useMutation({
    mutationFn: (prefs: NotificationPrefsInput) => updateNotificationPreferences(user.id, prefs),
    onMutate: async (prefs) => {
      await queryClient.cancelQueries({ queryKey: key })
      const previous = queryClient.getQueryData<NotificationPreference[]>(key)
      queryClient.setQueryData<NotificationPreference[]>(key, (list) => list?.map((p) => (prefs[p.key] ? { ...p, ...prefs[p.key] } : p)))
      return { previous }
    },
    onError: (_error, _prefs, context) => {
      if (context?.previous) queryClient.setQueryData(key, context.previous)
      toast.error(t('errors.generic'))
    },
    onSuccess: (list) => queryClient.setQueryData(key, list),
  })

  const setPref = (p: NotificationPreference, channel: 'email' | 'inApp', value: boolean) => update.mutate({ [p.key]: { [channel]: value } })

  return (
    <Card className="mt-6">
      <CardHeader title={t('notificationsPage.preferences.title')} subtitle={t('notificationsPage.preferences.subtitle')} icon={faSliders} />
      <CardBody className="pt-4">
        <QueryState query={query} skeleton={<Skeleton className="h-40 w-full rounded-2xl" />}>
          {(items) => {
            if (items.length === 0) return <p className="text-sm text-navy-400">{t('notificationsPage.preferences.none')}</p>
            const categories = [...new Set(items.map((p) => p.category))].sort((a, b) => {
              const ia = GROUP_ORDER.indexOf(a)
              const ib = GROUP_ORDER.indexOf(b)
              return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib)
            })
            return (
              <div className="space-y-6">
                {categories.map((category) => {
                  const icon = GROUP_ICONS[category as NotificationGroup] ?? faBell
                  return (
                    <section key={category} aria-labelledby={`prefs-${category}`}>
                      <h3 id={`prefs-${category}`} className="flex items-center gap-2 text-sm font-semibold tracking-wide text-navy-500 uppercase">
                        <FontAwesomeIcon icon={icon} className="text-navy-300" />
                        {t(`notificationsPage.preferences.categories.${category}`, { defaultValue: category })}
                      </h3>
                      <ul className="mt-2 divide-y divide-navy-50 rounded-2xl bg-surface px-4 ring-1 ring-navy-100/60">
                        {items
                          .filter((p) => p.category === category)
                          .map((p) => (
                            <li key={p.key} className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between">
                              <p className="min-w-0 text-sm text-navy-700">{p.description[lang] ?? p.description.fr}</p>
                              <div className="flex shrink-0 flex-wrap items-center gap-4">
                                {p.hasEmail && <Toggle checked={p.email} onChange={(v) => setPref(p, 'email', v)} label={t('notificationsPage.preferences.email')} />}
                                {p.hasNotif && <Toggle checked={p.inApp} onChange={(v) => setPref(p, 'inApp', v)} label={t('notificationsPage.preferences.inApp')} />}
                              </div>
                            </li>
                          ))}
                      </ul>
                    </section>
                  )
                })}
                <p className="text-xs text-navy-400">{t('notificationsPage.preferences.hint')}</p>
              </div>
            )
          }}
        </QueryState>
      </CardBody>
    </Card>
  )
}
