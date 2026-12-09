import { faNoteSticky } from '@fortawesome/free-regular-svg-icons'
import { faPen } from '@fortawesome/free-solid-svg-icons'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router-dom'
import { TextArea } from '@/components/forms/inputs'
import { Alert } from '@/components/ui/Alert'
import { StatusBadge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { DescriptionList } from '@/components/ui/DescriptionList'
import { EmptyState } from '@/components/ui/EmptyState'
import { PageHeader } from '@/components/ui/PageHeader'
import { QueryState } from '@/components/ui/QueryState'
import { Skeleton } from '@/components/ui/Skeleton'
import { cn } from '@/lib/cn'
import { formatAmount, formatDateTime } from '@/lib/format'
import { NotFoundPage } from '@/pages/NotFoundPage'
import { AuditTrail } from '../components/AuditTrail'
import { EstablishmentEditDialog } from '../components/catalog/EstablishmentEditDialog'
import { EstablishmentReviewActions } from '../components/catalog/EstablishmentReviewActions'
import { RoomTypesCard } from '../components/catalog/RoomTypesCard'
import { ADMIN_QK, useAdminMutation, useCan } from '../hooks'
import { ADMIN_PATHS } from '../nav'
import { addEstablishmentNote, fetchEstablishment, type EstablishmentDetail } from '../services/catalog'

// Fiche établissement : galerie, informations, notes internes, décisions et historique
export function EstablishmentDetailPage() {
  const { id = '' } = useParams()
  const { t } = useTranslation('admin')
  const query = useQuery({ queryKey: [ADMIN_QK, 'establishments', id], queryFn: () => fetchEstablishment(id) })

  return (
    <QueryState query={query} skeleton={<Skeleton className="h-96 w-full" />}>
      {(detail) =>
        detail ? (
          <Detail detail={detail} />
        ) : (
          <>
            <PageHeader title={t('common.notFound')} breadcrumb={[{ label: t('establishments.title'), to: ADMIN_PATHS.establishments }]} />
            <NotFoundPage inline />
          </>
        )
      }
    </QueryState>
  )
}

function Detail({ detail }: { detail: EstablishmentDetail }) {
  const { t } = useTranslation('admin')
  const can = useCan()
  const { establishment: e, details, gallery, notes } = detail
  const [current, setCurrent] = useState(0)
  const [editing, setEditing] = useState(false)
  const image = gallery[Math.min(current, gallery.length - 1)]

  return (
    <>
      <PageHeader
        title={e.name}
        breadcrumb={[{ label: t('establishments.title'), to: ADMIN_PATHS.establishments }, { label: e.name }]}
        subtitle={
          <span className="inline-flex flex-wrap items-center gap-2">
            <StatusBadge family="establishment" status={e.status} />
            <span>
              {t(`common:domain.categories.${e.category}`)} · {e.city}
            </span>
          </span>
        }
        actions={
          <>
            {can('catalog', 'manage') && (
              <Button variant="outline" size="sm" icon={faPen} onClick={() => setEditing(true)}>
                {t('common:actions.edit')}
              </Button>
            )}
            <EstablishmentReviewActions establishment={e} />
          </>
        }
      />
      {editing && <EstablishmentEditDialog establishment={e} details={details} onClose={() => setEditing(false)} />

      {e.reviewNote && (
        <Alert tone="warning" title={t('establishments.detail.reviewNote')} className="mb-6">
          {e.reviewNote}
        </Alert>
      )}
      {e.status === 'suspended' && (
        <Alert tone="danger" title={t('establishments.detail.suspendedTitle')} className="mb-6">
          {t('establishments.detail.suspendedBody')}{' '}
          <Link to={ADMIN_PATHS.partner(e.partnerId)} className="font-semibold underline">
            {e.partnerName}
          </Link>
        </Alert>
      )}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <Card className="overflow-hidden">
            {image ? (
              <>
                <img src={image} alt="" className="aspect-[16/9] w-full bg-navy-50 object-cover" />
                {gallery.length > 1 && (
                  <div className="no-scrollbar flex gap-2 overflow-x-auto p-3">
                    {gallery.map((src, i) => (
                      <button
                        key={src + i}
                        type="button"
                        onClick={() => setCurrent(i)}
                        aria-label={t('establishments.detail.photo', { index: i + 1 })}
                        aria-current={i === current || undefined}
                        className={cn('shrink-0 overflow-hidden rounded-xl ring-2 transition', i === current ? 'ring-brand-500' : 'ring-transparent opacity-70 hover:opacity-100')}
                      >
                        <img src={src} alt="" className="h-16 w-24 object-cover" />
                      </button>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <EmptyState title={t('establishments.detail.noPhotos')} />
            )}
          </Card>

          <Card>
            <CardHeader title={t('establishments.detail.info')} />
            <CardBody>
              <DescriptionList
                columns={3}
                items={[
                  { label: t('establishments.columns.category'), value: t(`common:domain.categories.${e.category}`) },
                  { label: t('common.city'), value: e.city },
                  { label: t('establishments.columns.price'), value: formatAmount(e.pricePerNight) },
                  { label: t('establishments.columns.capacity'), value: t('common:domain.guests', { count: e.capacity }) },
                  { label: t('establishments.columns.media'), value: t('establishments.mediaCount', { photos: e.photoCount, videos: e.videoCount }) },
                  {
                    label: t('common.partner'),
                    value: (
                      <Link to={ADMIN_PATHS.partner(e.partnerId)} className="text-navy-700 underline-offset-2 hover:text-brand-600 hover:underline">
                        {e.partnerName}
                      </Link>
                    ),
                  },
                  { label: t('common.updatedAt'), value: formatDateTime(e.updatedAt) },
                  { label: t('establishments.form.address'), value: [details.address, details.district].filter(Boolean).join(', ') || t('common.none') },
                  { label: t('establishments.form.hours'), value: t('establishments.form.hoursValue', { checkIn: details.checkInTime, checkOut: details.checkOutTime }) },
                ]}
              />
              {details.description && (
                <div className="mt-5">
                  <p className="text-xs font-medium tracking-wide text-navy-400 uppercase">{t('establishments.form.description')}</p>
                  <p className="mt-1 text-sm whitespace-pre-line text-navy-600">{details.description}</p>
                </div>
              )}
              {details.practicalInfo && (
                <div className="mt-4">
                  <p className="text-xs font-medium tracking-wide text-navy-400 uppercase">{t('establishments.form.practicalInfo')}</p>
                  <p className="mt-1 text-sm whitespace-pre-line text-navy-600">{details.practicalInfo}</p>
                </div>
              )}
            </CardBody>
          </Card>

          <RoomTypesCard establishmentId={e.id} rooms={details.roomTypes} />
        </div>

        <div className="space-y-6">
          <NotesCard establishmentId={e.id} notes={notes} />
          <AuditTrail objectId={e.id} />
        </div>
      </div>
    </>
  )
}

/** Notes internes de l'équipe (jamais visibles du partenaire) */
function NotesCard({ establishmentId, notes }: { establishmentId: string; notes: EstablishmentDetail['notes'] }) {
  const { t } = useTranslation('admin')
  const [body, setBody] = useState('')
  const mutation = useAdminMutation(addEstablishmentNote, { success: t('establishments.notes.added'), onSuccess: () => setBody('') })

  return (
    <Card>
      <CardHeader title={t('establishments.notes.title')} subtitle={t('establishments.notes.subtitle')} />
      <CardBody className="space-y-4">
        <form
          className="space-y-3"
          onSubmit={(ev) => {
            ev.preventDefault()
            if (body.trim()) mutation.mutate({ id: establishmentId, body })
          }}
        >
          <TextArea label={t('establishments.notes.label')} rows={3} value={body} onChange={(ev) => setBody(ev.target.value)} placeholder={t('establishments.notes.placeholder')} />
          <Button type="submit" size="sm" variant="secondary" disabled={!body.trim()} loading={mutation.isPending}>
            {t('common:actions.add')}
          </Button>
        </form>
        {notes.length === 0 ? (
          <EmptyState icon={faNoteSticky} title={t('establishments.notes.empty')} className="py-4" />
        ) : (
          <ul className="space-y-3">
            {notes.map((n) => (
              <li key={n.id} className="rounded-xl bg-surface p-3">
                <p className="text-sm text-navy-700">{n.body}</p>
                <p className="mt-1 text-xs text-navy-400">
                  {n.authorName} · {formatDateTime(n.at)}
                </p>
              </li>
            ))}
          </ul>
        )}
      </CardBody>
    </Card>
  )
}
