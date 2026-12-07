import { faPersonDigging } from '@fortawesome/free-solid-svg-icons'
import { useTranslation } from 'react-i18next'
import { Card } from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/EmptyState'
import { PageHeader } from '@/components/ui/PageHeader'

// Écran prévu mais pas encore développé
export function ComingSoon({ title }: { title: string }) {
  const { t } = useTranslation()
  return (
    <>
      <PageHeader title={title} />
      <Card>
        <EmptyState icon={faPersonDigging} title={t('errors.comingSoon')} />
      </Card>
    </>
  )
}
