import { faComments, faFaceSmile, faHeadset, faRobot } from '@fortawesome/free-solid-svg-icons'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { ProgressBar } from '@/components/ui/ProgressBar'
import { QueryState } from '@/components/ui/QueryState'
import { Skeleton } from '@/components/ui/Skeleton'
import { StatCard } from '@/components/ui/StatCard'
import { formatNumber, formatPercent } from '@/lib/format'
import { ADMIN_QK } from '../../hooks'
import { ADMIN_PATHS } from '../../nav'
import { fetchAssistantInsights } from '../../services/assistant'
import { pick, useDataLang } from './LangSwitch'

const delta = (current: number, previous: number) => (previous ? (current - previous) / previous : undefined)

// Onglet « Indicateurs » : 30 derniers jours comparés aux 30 précédents
export function AssistantInsights() {
  const { t } = useTranslation('admin')
  const lang = useDataLang()
  const query = useQuery({ queryKey: [ADMIN_QK, 'assistant', 'insights'], queryFn: fetchAssistantInsights })

  return (
    <QueryState
      query={query}
      skeleton={
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-32" />
          ))}
        </div>
      }
    >
      {(d) => {
        const max = Math.max(...d.topQuestions.map((q) => q.count), 1)
        return (
          <div className="space-y-6">
            <p className="text-sm text-navy-400">{t('assistant.insights.period')}</p>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <StatCard label={t('assistant.insights.conversations')} value={formatNumber(d.current.conversations)} icon={faComments} delta={delta(d.current.conversations, d.previous.conversations)} hint={t('common:period.vsPrevious')} />
              <StatCard
                label={t('assistant.insights.resolution')}
                value={formatPercent(d.resolutionRate)}
                icon={faRobot}
                delta={delta(d.resolutionRate, d.previousResolutionRate)}
                hint={t('common:period.vsPrevious')}
              />
              <StatCard
                label={t('assistant.insights.transfers')}
                value={formatNumber(d.current.transfers)}
                icon={faHeadset}
                delta={delta(d.current.transfers, d.previous.transfers)}
                deltaInverted
                hint={t('common:period.vsPrevious')}
                to={`${ADMIN_PATHS.assistant}?transferred=1`}
              />
              <StatCard
                label={t('assistant.insights.satisfaction')}
                value={`${d.current.satisfaction.toFixed(1)} / 5`}
                icon={faFaceSmile}
                delta={delta(d.current.satisfaction, d.previous.satisfaction)}
                hint={t('common:period.vsPrevious')}
              />
            </div>
            <Card>
              <CardHeader title={t('assistant.insights.topQuestions')} subtitle={t('assistant.insights.topQuestionsHint')} />
              <CardBody>
                <ol className="space-y-4">
                  {d.topQuestions.map((q, i) => (
                    <li key={i}>
                      <div className="mb-1.5 flex items-center justify-between gap-3 text-sm">
                        <span className="font-medium text-navy-700">{pick(q.question, lang)}</span>
                        <span className="text-navy-400">{formatNumber(q.count)}</span>
                      </div>
                      <ProgressBar value={q.count} max={max} tone={i === 0 ? 'brand' : 'navy'} label={pick(q.question, lang)} />
                    </li>
                  ))}
                </ol>
              </CardBody>
            </Card>
          </div>
        )
      }}
    </QueryState>
  )
}
