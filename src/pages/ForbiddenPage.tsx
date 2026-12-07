import { faLock } from '@fortawesome/free-solid-svg-icons'
import { useTranslation } from 'react-i18next'
import { useAuth } from '@/auth/AuthProvider'
import { Button } from '@/components/ui/Button'
import { EmptyState } from '@/components/ui/EmptyState'
import { defaultSpace, ROUTES } from '@/lib/routes'

// Accès refusé — plein écran, ou `inline` à l'intérieur d'un espace
export function ForbiddenPage({ inline = false }: { inline?: boolean }) {
  const { t } = useTranslation()
  const { user } = useAuth()
  const content = (
    <EmptyState
      icon={faLock}
      title={t('errors.forbiddenTitle')}
      description={t('errors.forbiddenBody')}
      action={<Button to={user ? defaultSpace(user) : ROUTES.login}>{t('errors.goHome')}</Button>}
    />
  )
  return inline ? content : <div className="grid min-h-dvh place-items-center bg-surface p-6">{content}</div>
}
