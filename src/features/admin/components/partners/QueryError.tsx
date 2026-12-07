import type { UseQueryResult } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'

// Erreur de chargement d'une liste (le DataTable gère déjà l'état de chargement)
export function QueryError({ query, children }: { query: Pick<UseQueryResult, 'isError' | 'refetch'>; children: ReactNode }) {
  const { t } = useTranslation()
  if (!query.isError) return <>{children}</>
  return (
    <div className="p-4 sm:p-5">
      <Alert
        tone="danger"
        title={t('states.error')}
        action={
          <Button size="sm" variant="outline" onClick={() => query.refetch()}>
            {t('actions.retry')}
          </Button>
        }
      />
    </div>
  )
}
