import { faHeart as faHeartEmpty } from '@fortawesome/free-regular-svg-icons'
import { faArrowUpRightFromSquare, faHeart, faLocationDot, faUserGroup } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { useCurrentUser } from '@/auth/AuthProvider'
import { buttonClass } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/EmptyState'
import { PageHeader } from '@/components/ui/PageHeader'
import { QueryState } from '@/components/ui/QueryState'
import { Skeleton } from '@/components/ui/Skeleton'
import { useToast } from '@/components/ui/Toast'
import type { Establishment } from '@/domain/types'
import { SITE_URL } from '@/lib/env'
import { formatAmount } from '@/lib/format'
import { Cover } from '../components/Cover'
import { fetchFavorites, removeFavorite } from '../services/favorites'
import { clientKeys } from '../services/keys'

// Hébergements favoris (CDC §13.1)
export function FavoritesPage() {
  const { t } = useTranslation('client')
  const user = useCurrentUser()
  const toast = useToast()
  const queryClient = useQueryClient()
  const key = clientKeys.favorites(user.id)
  const query = useQuery({ queryKey: key, queryFn: () => fetchFavorites(user.id) })

  const remove = useMutation({
    mutationFn: (e: Establishment) => removeFavorite(user.id, e.id),
    // Retrait immédiat à l'écran, rétabli si l'appel échoue
    onMutate: async (e) => {
      await queryClient.cancelQueries({ queryKey: key })
      const previous = queryClient.getQueryData<Establishment[]>(key)
      queryClient.setQueryData<Establishment[]>(key, (list) => list?.filter((x) => x.id !== e.id))
      return { previous }
    },
    onError: (_err, _e, ctx) => {
      queryClient.setQueryData(key, ctx?.previous)
      toast.error(t('errors.generic'))
    },
    onSuccess: (_d, e) => toast.success(t('favorites.removed', { name: e.name })),
    onSettled: () => queryClient.invalidateQueries({ queryKey: key }),
  })

  return (
    <>
      <PageHeader title={t('favorites.title')} subtitle={t('favorites.subtitle')} />
      <QueryState
        query={query}
        skeleton={
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <Skeleton className="h-72 rounded-2xl" />
            <Skeleton className="h-72 rounded-2xl" />
          </div>
        }
      >
        {(list) =>
          list.length === 0 ? (
            <Card>
              <EmptyState
                icon={faHeartEmpty}
                title={t('favorites.emptyTitle')}
                description={t('favorites.emptyBody')}
                action={
                  <a href={`${SITE_URL}/hebergements`} className={buttonClass({})}>
                    {t('home.shortcuts.book')}
                  </a>
                }
              />
            </Card>
          ) : (
            <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {list.map((e) => (
                <li key={e.id}>
                  <article className="flex h-full flex-col overflow-hidden rounded-3xl bg-white shadow-card ring-1 ring-navy-100/40">
                    <div className="relative">
                      <Cover src={e.coverUrl} alt={e.name} className="h-48 w-full" />
                      <button
                        type="button"
                        onClick={() => remove.mutate(e)}
                        aria-label={t('favorites.remove', { name: e.name })}
                        title={t('favorites.remove', { name: e.name })}
                        className="absolute top-3 right-3 grid size-10 place-items-center rounded-full bg-white/95 text-brand-500 shadow-md transition-transform hover:scale-110"
                      >
                        <FontAwesomeIcon icon={faHeart} />
                      </button>
                      <span className="absolute bottom-3 left-3 rounded-full bg-white/95 px-3 py-1 text-xs font-semibold text-navy-700">
                        {t(`common:domain.categories.${e.category}`)}
                      </span>
                    </div>
                    <div className="flex flex-1 flex-col p-4">
                      <h3 className="font-display text-lg font-bold text-navy-700">{e.name}</h3>
                      <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-navy-400">
                        <span>
                          <FontAwesomeIcon icon={faLocationDot} className="mr-1.5 text-xs" />
                          {e.city}
                        </span>
                        <span>
                          <FontAwesomeIcon icon={faUserGroup} className="mr-1.5 text-xs" />
                          {t('favorites.capacity', { count: e.capacity })}
                        </span>
                      </p>
                      <div className="mt-auto flex items-end justify-between gap-3 pt-4">
                        <p className="text-sm text-navy-400">
                          {t('favorites.from')} <span className="font-display text-lg font-bold text-navy-700">{formatAmount(e.pricePerNight)}</span>{' '}
                          {t('favorites.perNight')}
                        </p>
                        <a href={`${SITE_URL}/hebergements?lieu=${encodeURIComponent(e.city)}`} className={buttonClass({ size: 'sm', variant: 'outline' })}>
                          {t('favorites.view')}
                          <FontAwesomeIcon icon={faArrowUpRightFromSquare} className="text-[0.75em]" />
                        </a>
                      </div>
                    </div>
                  </article>
                </li>
              ))}
            </ul>
          )
        }
      </QueryState>
    </>
  )
}
