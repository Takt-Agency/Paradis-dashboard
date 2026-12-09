import { faHeadset } from '@fortawesome/free-solid-svg-icons'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { DescriptionList } from '@/components/ui/DescriptionList'
import { Skeleton } from '@/components/ui/Skeleton'
import { ADMIN_QK, useCan } from '../../hooks'
import { ADMIN_PATHS } from '../../nav'
import { fetchAssistantSettings } from '../../services/assistant'

// Horaires du support (groupe `support` des paramètres) affichés en lecture seule dans l'assistant :
// ils se modifient dans « Paramètres » (délais en heures ouvrées, transferts vers un agent).
export function SupportHoursCard() {
  const { t } = useTranslation('admin')
  const can = useCan()
  const query = useQuery({ queryKey: [ADMIN_QK, 'assistant', 'settings'], queryFn: fetchAssistantSettings })
  const support = query.data?.support

  return (
    <Card>
      <CardHeader
        icon={faHeadset}
        title={t('assistant.settings.supportTitle')}
        subtitle={t('assistant.settings.supportSubtitle')}
        action={
          can('roles') && (
            <Button size="sm" variant="outline" to={ADMIN_PATHS.settings}>
              {t('assistant.settings.editInSettings')}
            </Button>
          )
        }
      />
      <CardBody>
        {query.isPending ? (
          <Skeleton className="h-24 w-full" />
        ) : !support ? (
          <p className="text-sm text-navy-400">{t('assistant.settings.supportUnavailable')}</p>
        ) : (
          <DescriptionList
            items={[
              { label: t('assistant.settings.supportDays'), value: support.days.length ? support.days.map((d) => t(`settings.weekdaysShort.${d}`)).join(', ') : t('common.none') },
              { label: t('assistant.settings.supportHours'), value: t('assistant.settings.supportRange', { open: support.open, close: support.close, timezone: support.timezone }) },
              { label: t('assistant.settings.supportHolidays'), value: support.holidays.length ? support.holidays.join(', ') : t('common.none') },
              { label: t('assistant.settings.supportContact'), value: [support.email, support.phone].filter(Boolean).join(' · ') || t('common.none') },
            ]}
          />
        )}
      </CardBody>
    </Card>
  )
}
