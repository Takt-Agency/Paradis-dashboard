import type { UseQueryResult } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert } from './Alert'
import { Button } from './Button'
import { Skeleton } from './Skeleton'

// Affiche chargement / erreur d'une requête, puis le contenu une fois les données reçues
export function QueryState<T>({ query, children, skeleton }: { query: UseQueryResult<T>; children: (data: T) => ReactNode; skeleton?: ReactNode }) {
  const { t } = useTranslation()
  if (query.isPending) return <>{skeleton ?? <Skeleton className="h-40 w-full" />}</>
  if (query.isError)
    return (
      <Alert tone="danger" title={t('states.error')} action={<Button size="sm" variant="outline" onClick={() => query.refetch()}>{t('actions.retry')}</Button>} />
    )
  return <>{children(query.data)}</>
}
