import { faClockRotateLeft } from '@fortawesome/free-solid-svg-icons'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/EmptyState'
import { Skeleton } from '@/components/ui/Skeleton'
import { formatDateTime } from '@/lib/format'
import { ADMIN_QK } from '../hooks'
import { fetchAuditLogs } from '../services/audit'

// Historique des actions du journal d'audit pour un objet (fiche de détail)
export function AuditTrail({ objectId, title, className }: { objectId: string; title?: string; className?: string }) {
  const { t } = useTranslation('admin')
  const query = useQuery({ queryKey: [ADMIN_QK, 'audit'], queryFn: fetchAuditLogs })
  const entries = query.data?.filter((e) => e.objectId === objectId)

  return (
    <Card className={className}>
      <CardHeader title={title ?? t('common.history')} />
      <CardBody>
        {query.isPending ? (
          <Skeleton className="h-20 w-full" />
        ) : !entries?.length ? (
          <EmptyState icon={faClockRotateLeft} title={t('common.noHistory')} className="py-6" />
        ) : (
          <ol className="space-y-4 border-l border-navy-100 pl-5">
            {entries.map((e) => (
              <li key={e.id} className="relative">
                <span aria-hidden className="absolute top-1.5 -left-[1.4rem] size-2.5 rounded-full bg-navy-300 ring-4 ring-white" />
                <p className="text-sm font-semibold text-navy-700">{t(`auditActions.${e.action}`)}</p>
                <p className="text-xs text-navy-400">
                  {e.actorName} · {formatDateTime(e.at)}
                </p>
                {e.reason && <p className="mt-1 text-sm text-navy-500">{e.reason}</p>}
              </li>
            ))}
          </ol>
        )}
      </CardBody>
    </Card>
  )
}
