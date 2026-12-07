import { faCompass } from '@fortawesome/free-regular-svg-icons'
import { useTranslation } from 'react-i18next'
import { useAuth } from '@/auth/AuthProvider'
import { Button } from '@/components/ui/Button'
import { EmptyState } from '@/components/ui/EmptyState'
import { defaultSpace, ROUTES } from '@/lib/routes'

// 404 — utilisée à la racine et à l'intérieur des espaces
export function NotFoundPage({ inline = false }: { inline?: boolean }) {
  const { t } = useTranslation()
  const { user } = useAuth()
  const content = (
    <EmptyState
      icon={faCompass}
      title={t('errors.notFoundTitle')}
      description={t('errors.notFoundBody')}
      action={<Button to={user ? defaultSpace(user) : ROUTES.login}>{t('errors.goHome')}</Button>}
    />
  )
  return inline ? content : <div className="grid min-h-dvh place-items-center bg-surface p-6">{content}</div>
}
