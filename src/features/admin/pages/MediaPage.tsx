import { faBan, faCheck, faCircleCheck, faHourglassHalf, faImages, faPlay, faSliders, faTriangleExclamation, faXmark } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { FilterSelect } from '@/components/forms/inputs'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { ListFooter } from '@/components/ui/DataTable'
import { DescriptionList } from '@/components/ui/DescriptionList'
import { EmptyState } from '@/components/ui/EmptyState'
import { PageHeader } from '@/components/ui/PageHeader'
import { Skeleton } from '@/components/ui/Skeleton'
import { StatCard, StatGrid } from '@/components/ui/StatCard'
import { useListParams } from '@/hooks/useListParams'
import { cn } from '@/lib/cn'
import { formatNumber, formatRelative } from '@/lib/format'
import { MediaRequirementsDialog } from '../components/catalog/MediaRequirementsDialog'
import { ReasonDialog } from '../components/Dialogs'
import { ListToolbar } from '../components/ListToolbar'
import type { MediaItem, MediaRequirements, MediaStatus } from '../demo/catalog'
import { ADMIN_QK, useAdminMutation, useCan, useDialog } from '../hooks'
import { ADMIN_PATHS } from '../nav'
import { fetchEstablishments } from '../services/catalog'
import { approveMedia, fetchMediaPage, fetchMediaRequirements, fetchMediaSummary, mediaIssues, rejectMedia } from '../services/media'

const STATUS_TONE = { pending: 'warning', approved: 'success', rejected: 'danger' } as const
const REJECT_REASONS = ['quality', 'nonCompliant', 'watermark', 'orientation', 'duplicate', 'other'] as const

const mb = (bytes: number) => formatNumber(Math.round((bytes / 1_000_000) * 10) / 10)

/** Lien vers la fiche liée au média */
const ownerHref = (m: MediaItem) =>
  m.ownerType === 'establishment' ? ADMIN_PATHS.establishment(m.ownerId) : m.ownerType === 'event' ? `${ADMIN_PATHS.events}?q=${encodeURIComponent(m.ownerLabel)}` : `${ADMIN_PATHS.rentals}?tab=listings`

// Médias : file de modération des photos / vidéos paginée par l'API (filtres dans l'URL) et exigences de qualité
export function MediaPage() {
  const { t } = useTranslation('admin')
  const can = useCan()
  const list = useListParams({ filters: { status: 'pending', kind: '' }, pageSize: 12 })
  const { filters, setFilter, reset, activeCount } = list
  // « all » n'est pas un statut de l'API : aucun filtre de statut
  const apiParams = { ...list.params, status: filters.status === 'all' ? undefined : filters.status }
  const mediaQuery = useQuery({ queryKey: [ADMIN_QK, 'media', apiParams], queryFn: () => fetchMediaPage(apiParams), placeholderData: keepPreviousData })
  const summary = useQuery({ queryKey: [ADMIN_QK, 'media', 'summary'], queryFn: fetchMediaSummary })
  const reqQuery = useQuery({ queryKey: [ADMIN_QK, 'media', 'requirements'], queryFn: fetchMediaRequirements })
  // Fiches sous le minimum de photos (rappel aux partenaires)
  const estQuery = useQuery({ queryKey: [ADMIN_QK, 'establishments'], queryFn: fetchEstablishments })

  const reqDialog = useDialog()
  const reject = useDialog<MediaItem>()
  const [rejected, setRejected] = useState<MediaItem | null>(null)
  if (reject.value && reject.value !== rejected) setRejected(reject.value)

  const approve = useAdminMutation(approveMedia, { success: t('media.done.approved') })
  const rejectMutation = useAdminMutation(rejectMedia, { success: t('media.done.rejected'), onSuccess: reject.close })

  const items = mediaQuery.data?.items
  const req = reqQuery.data
  // Répartition par statut et par type (données non filtrées)
  const s = summary.data
  const pendingCount = s?.byStatus.pending ?? 0
  const stats = {
    total: s?.total ?? 0,
    photos: s?.byKind.photo ?? 0,
    videos: s?.byKind.video ?? 0,
    approved: s?.byStatus.approved ?? 0,
    rejected: s?.byStatus.rejected ?? 0,
  }
  const show = (n: number) => (s ? formatNumber(n) : '—')
  const belowMin = req ? (estQuery.data ?? []).filter((e) => e.status !== 'disabled' && e.photoCount < req.minPhotos) : []

  return (
    <>
      <PageHeader
        title={t('media.title')}
        subtitle={t('media.subtitle', { count: pendingCount })}
        actions={
          can('catalog', 'manage') && req ? (
            <Button variant="outline" icon={faSliders} onClick={() => reqDialog.open(true)}>
              {t('media.requirements.edit')}
            </Button>
          ) : undefined
        }
      />

      <StatGrid>
        <StatCard
          label={t('media.stats.total')}
          value={show(stats.total)}
          icon={faImages}
          hint={s ? t('media.stats.kindsHint', { photos: formatNumber(stats.photos), videos: formatNumber(stats.videos) }) : undefined}
          to={`${ADMIN_PATHS.media}?status=all`}
          accent="navy"
        />
        <StatCard
          label={t('media.stats.pending')}
          value={show(pendingCount)}
          icon={faHourglassHalf}
          tone={pendingCount ? 'warning' : 'default'}
          to={ADMIN_PATHS.media}
          accent="amber"
        />
        <StatCard label={t('media.stats.approved')} value={show(stats.approved)} icon={faCircleCheck} to={`${ADMIN_PATHS.media}?status=approved`} accent="turquoise" />
        <StatCard label={t('media.stats.rejected')} value={show(stats.rejected)} icon={faBan} to={`${ADMIN_PATHS.media}?status=rejected`} accent="brand" />
      </StatGrid>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1fr_22rem]">
        <Card>
          <ListToolbar activeCount={activeCount} onReset={reset}>
            <FilterSelect
              label={t('common.status')}
              value={filters.status}
              onChange={(e) => setFilter('status', e.target.value)}
              options={[
                { value: 'all', label: t('common.allStatuses') },
                ...(['pending', 'approved', 'rejected'] as MediaStatus[]).map((s) => ({ value: s, label: t(`media.status.${s}`) })),
              ]}
            />
            <FilterSelect
              label={t('media.kind')}
              value={filters.kind}
              onChange={(e) => setFilter('kind', e.target.value)}
              options={[
                { value: '', label: t('media.allKinds') },
                { value: 'photo', label: t('media.kinds.photo') },
                { value: 'video', label: t('media.kinds.video') },
              ]}
            />
          </ListToolbar>
          <CardBody>
            {mediaQuery.isPending || !req ? (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 2xl:grid-cols-3">
                {Array.from({ length: 3 }, (_, i) => (
                  <Skeleton key={i} className="aspect-[4/3] w-full" />
                ))}
              </div>
            ) : !items?.length ? (
              <EmptyState icon={faCircleCheck} title={filters.status === 'pending' ? t('media.queueEmpty') : t('common:states.noResults')} />
            ) : (
              <ul className={cn('grid grid-cols-1 gap-4 transition-opacity sm:grid-cols-2 2xl:grid-cols-3', mediaQuery.isFetching && 'opacity-60')} aria-busy={mediaQuery.isFetching || undefined}>
                {items.map((m) => (
                  <MediaCard
                    key={m.id}
                    item={m}
                    requirements={req}
                    canModerate={can('catalog', 'validate')}
                    approving={approve.isPending && approve.variables?.id === m.id}
                    onApprove={() => approve.mutate({ id: m.id })}
                    onReject={() => reject.open(m)}
                  />
                ))}
              </ul>
            )}
            {mediaQuery.data && items?.length ? (
              <ListFooter
                className="mt-5"
                total={mediaQuery.data.total}
                page={list.page}
                pageSize={list.pageSize}
                count={items.length}
                onPageChange={list.setPage}
                onPageSizeChange={list.setPageSize}
              />
            ) : null}
          </CardBody>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader title={t('media.requirements.title')} />
            <CardBody>
              {req ? (
                <DescriptionList
                  columns={1}
                  items={[
                    { label: t('media.requirements.resolution'), value: `${formatNumber(req.minWidth)} × ${formatNumber(req.minHeight)} px` },
                    { label: t('media.requirements.formats'), value: req.formats.map((f) => f.toUpperCase()).join(', ') },
                    { label: t('media.requirements.maxWeight'), value: t('media.requirements.maxWeightValue', { photo: req.maxPhotoMb, video: req.maxVideoMb }) },
                    { label: t('media.requirements.minPhotos'), value: formatNumber(req.minPhotos) },
                  ]}
                />
              ) : (
                <Skeleton className="h-40 w-full" />
              )}
            </CardBody>
          </Card>

          {belowMin.length > 0 && (
            <Card>
              <CardHeader title={t('media.belowMin.title')} subtitle={t('media.belowMin.subtitle', { count: req?.minPhotos })} />
              <CardBody>
                <ul className="space-y-2">
                  {belowMin.map((e) => (
                    <li key={e.id} className="flex items-center justify-between gap-3 text-sm">
                      <Link to={ADMIN_PATHS.establishment(e.id)} className="truncate font-medium text-navy-700 hover:text-brand-600 hover:underline">
                        {e.name}
                      </Link>
                      <Badge tone="warning">{t('media.belowMin.photos', { count: e.photoCount })}</Badge>
                    </li>
                  ))}
                </ul>
              </CardBody>
            </Card>
          )}
        </div>
      </div>

      {req && <MediaRequirementsDialog open={reqDialog.isOpen} onClose={reqDialog.close} initial={req} />}

      <ReasonDialog
        open={reject.isOpen}
        onClose={reject.close}
        onConfirm={(reason) => rejected && rejectMutation.mutate({ id: rejected.id, reason })}
        title={t('media.dialogs.rejectTitle')}
        confirmLabel={t('common:actions.reject')}
        tone="danger"
        loading={rejectMutation.isPending}
        presets={REJECT_REASONS.map((r) => ({ value: r, label: t(`media.reasons.${r}`) }))}
        required
      >
        {rejected && t('media.dialogs.rejectBody', { name: rejected.ownerLabel, partner: rejected.partnerName })}
      </ReasonDialog>
    </>
  )
}

function MediaCard({
  item: m,
  requirements,
  canModerate,
  approving,
  onApprove,
  onReject,
}: {
  item: MediaItem
  requirements: MediaRequirements
  canModerate: boolean
  approving: boolean
  onApprove: () => void
  onReject: () => void
}) {
  const { t } = useTranslation('admin')
  const issues = mediaIssues(m, requirements)

  return (
    <li className="flex flex-col overflow-hidden rounded-2xl ring-1 ring-navy-100">
      <div className="relative">
        <img src={m.url} alt="" loading="lazy" className="aspect-[4/3] w-full bg-navy-50 object-cover" />
        {m.kind === 'video' && (
          <span className="absolute inset-0 grid place-items-center">
            <span className="grid size-12 place-items-center rounded-full bg-navy-900/60 text-white">
              <FontAwesomeIcon icon={faPlay} />
            </span>
          </span>
        )}
        <Badge tone={STATUS_TONE[m.status]} className="absolute top-3 left-3 bg-white">
          {t(`media.status.${m.status}`)}
        </Badge>
      </div>
      <div className="flex flex-1 flex-col gap-3 p-4">
        <div className="min-w-0">
          <Link to={ownerHref(m)} className="block truncate font-semibold text-navy-700 hover:text-brand-600 hover:underline">
            {m.ownerLabel}
          </Link>
          <p className="truncate text-xs text-navy-400">
            {t(`media.owners.${m.ownerType}`)} · {m.partnerName}
          </p>
        </div>
        <p className="text-xs text-navy-500">
          {t(`media.kinds.${m.kind}`)} · {m.width} × {m.height} px · {t('media.sizeMb', { size: mb(m.size) })} · {m.format.toUpperCase()} · {formatRelative(m.uploadedAt)}
        </p>
        {issues.length > 0 && (
          <ul className="space-y-1">
            {issues.map((i) => (
              <li key={i} className="flex items-center gap-2 text-xs font-medium text-amber-700">
                <FontAwesomeIcon icon={faTriangleExclamation} />
                {t(`media.issues.${i}`, { width: requirements.minWidth, height: requirements.minHeight, max: m.kind === 'photo' ? requirements.maxPhotoMb : requirements.maxVideoMb })}
              </li>
            ))}
          </ul>
        )}
        {m.status === 'rejected' && m.reason && <p className="rounded-xl bg-red-50 p-2.5 text-xs text-red-700">{m.reason}</p>}
        {canModerate && m.status !== 'approved' && (
          <div className="mt-auto flex gap-2 pt-1">
            <Button size="sm" icon={faCheck} onClick={onApprove} loading={approving} className="flex-1">
              {t('media.actions.approve')}
            </Button>
            {m.status === 'pending' && (
              <Button size="sm" variant="outline" icon={faXmark} onClick={onReject} className="flex-1">
                {t('common:actions.reject')}
              </Button>
            )}
          </div>
        )}
      </div>
    </li>
  )
}
