import { faLock } from '@fortawesome/free-solid-svg-icons'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useCurrentUser } from '@/auth/AuthProvider'
import { canAdmin, type AccessLevel, type AdminModule } from '@/auth/permissions'
import { Card } from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/EmptyState'

// Protège un écran du back-office selon la permission du rôle (l'API revérifie toujours).
// `level` accepte les cinq niveaux de l'API et l'alias « manage » (= edit).
// Refus affiché dans le gabarit (menu conservé) plutôt qu'en pleine page.
export function RequireAdminModule({ module, level = 'view', children }: { module: AdminModule; level?: AccessLevel; children: ReactNode }) {
  const user = useCurrentUser()
  const { t } = useTranslation()
  if (canAdmin(user, module, level)) return <>{children}</>
  return (
    <Card>
      <EmptyState icon={faLock} title={t('errors.forbiddenTitle')} description={t('admin:common.forbiddenModule')} />
    </Card>
  )
}
