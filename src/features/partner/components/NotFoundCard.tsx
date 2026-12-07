import { faMagnifyingGlass } from '@fortawesome/free-solid-svg-icons'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/EmptyState'

// Fiche introuvable (identifiant inconnu ou appartenant à un autre partenaire)
export function NotFoundCard({ backTo }: { backTo: string }) {
  const { t } = useTranslation('partner')
  return (
    <Card>
      <EmptyState
        icon={faMagnifyingGlass}
        title={t('common:errors.notFoundTitle')}
        description={t('common:errors.notFoundBody')}
        action={<Button variant="outline" to={backTo}>{t('common:actions.back')}</Button>}
      />
    </Card>
  )
}
