import { api, fetchAll, fetchPage, type ListParams, type Paginated } from '@/lib/api'
import { inFilter, mockError, mockPage, mockResponse, USE_MOCKS } from '@/mocks/mock'
import { mediaItems, mediaRequirements, type MediaItem, type MediaKind, type MediaRequirements, type MediaStatus } from '../demo/catalog'
import type { Actor } from '../types'
import { logAudit } from './audit'

// Modération des photos et vidéos des fiches (CDC §16.3)

/* ---------- API → types de l'écran ---------- */

type ApiMedia = Omit<MediaItem, 'width' | 'height' | 'format' | 'partnerName'> & {
  name: string
  width?: number
  height?: number
  partnerName?: string
}

/** Extension du fichier (jpg, png, webp, mp4…) */
const formatOf = (name: string) => {
  const ext = name.split('?')[0].split('.').pop()?.toLowerCase() ?? ''
  return ext === 'jpeg' ? 'jpg' : ext
}

const toMediaItem = (m: ApiMedia): MediaItem => ({
  ...m,
  width: m.width ?? 0,
  height: m.height ?? 0,
  format: formatOf(m.name),
  partnerName: m.partnerName ?? '',
})

/** Exigences : réglages « media » de l'API (octets, types MIME) ↔ formulaire (Mo, extensions) */
type ApiMediaSettings = {
  photoTypes: string[]
  photoMaxBytes: number
  photoMinWidth: number
  photoMinHeight: number
  videoTypes: string[]
  videoMaxBytes: number
  documentTypes: string[]
  documentMaxBytes: number
  minPhotosToSubmit: number
}

const MIME: Record<string, string> = {
  jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', heic: 'image/heic', mp4: 'video/mp4', mov: 'video/quicktime',
}
const EXT = Object.fromEntries(Object.entries(MIME).map(([ext, mime]) => [mime, ext]))

const toRequirements = (s: ApiMediaSettings): MediaRequirements => ({
  minWidth: s.photoMinWidth,
  minHeight: s.photoMinHeight,
  formats: [...s.photoTypes, ...s.videoTypes].map((t) => EXT[t] ?? t.split('/').pop() ?? t),
  maxPhotoMb: Math.round(s.photoMaxBytes / 1_000_000),
  maxVideoMb: Math.round(s.videoMaxBytes / 1_000_000),
  minPhotos: s.minPhotosToSubmit,
})

export async function fetchMedia(): Promise<MediaItem[]> {
  if (USE_MOCKS) return mockResponse([...mediaItems].sort((a, b) => a.uploadedAt.localeCompare(b.uploadedAt)))
  return (await fetchAll<ApiMedia>('/admin/media')).map(toMediaItem)
}

/** Filtres de la liste (comme l'API) : ?status=pending,approved&ownerType=…&ownerId=…&kind=photo|video */
const filterMedia = (params: ListParams) =>
  mediaItems.filter(
    (m) => inFilter(params.status, m.status) && inFilter(params.ownerType, m.ownerType) && (!params.ownerId || m.ownerId === params.ownerId) && (!params.kind || m.kind === params.kind),
  )

/** Une page de la file de modération : tri createdAt / -createdAt uniquement (défaut : plus anciens d'abord), recherche sur le nom, filtres côté serveur */
export async function fetchMediaPage(params: ListParams): Promise<Paginated<MediaItem>> {
  if (USE_MOCKS)
    return mockPage(filterMedia(params), params, { search: (m) => [m.ownerLabel, m.partnerName], sorters: { createdAt: (m) => m.uploadedAt }, defaultSort: 'createdAt' })
  const page = await fetchPage<ApiMedia>('/admin/media', params)
  return { ...page, items: page.items.map(toMediaItem) }
}

export type MediaSummary = { total: number; byStatus: Partial<Record<MediaStatus, number>>; byKind: Partial<Record<MediaKind, number>> }

/** Répartition des médias (cartes KPI), indépendante des filtres */
export async function fetchMediaSummary(): Promise<MediaSummary> {
  if (USE_MOCKS) {
    const byStatus: MediaSummary['byStatus'] = {}
    const byKind: MediaSummary['byKind'] = {}
    for (const m of mediaItems) {
      byStatus[m.status] = (byStatus[m.status] ?? 0) + 1
      byKind[m.kind] = (byKind[m.kind] ?? 0) + 1
    }
    return mockResponse({ total: mediaItems.length, byStatus, byKind })
  }
  const { data } = await api.get<MediaSummary>('/admin/media/summary')
  return data
}

export async function approveMedia(vars: { id: string }, actor: Actor) {
  if (USE_MOCKS) {
    const m = mediaItems.find((x) => x.id === vars.id)
    if (!m) return mockError('notFound')
    m.status = 'approved'
    m.reason = undefined
    logAudit(actor, 'mediaApprove', { type: 'media', id: m.id, label: m.ownerLabel })
    return mockResponse(m, 200)
  }
  await api.post(`/admin/media/${vars.id}/approve`)
}

export async function rejectMedia(vars: { id: string; reason: string }, actor: Actor) {
  if (USE_MOCKS) {
    const m = mediaItems.find((x) => x.id === vars.id)
    if (!m) return mockError('notFound')
    m.status = 'rejected'
    m.reason = vars.reason
    logAudit(actor, 'mediaReject', { type: 'media', id: m.id, label: m.ownerLabel }, vars.reason)
    return mockResponse(m, 200)
  }
  await api.post(`/admin/media/${vars.id}/reject`, { reason: vars.reason })
}

export async function fetchMediaRequirements(): Promise<MediaRequirements> {
  if (USE_MOCKS) return mockResponse(mediaRequirements, 150)
  const { data } = await api.get<ApiMediaSettings>('/admin/media-requirements')
  return toRequirements(data)
}

export async function saveMediaRequirements(values: MediaRequirements, actor: Actor) {
  if (USE_MOCKS) {
    Object.assign(mediaRequirements, values)
    logAudit(actor, 'mediaRequirements', { type: 'settings', id: 'media', label: 'Exigences médias' })
    return mockResponse(mediaRequirements)
  }
  const { data: current } = await api.get<ApiMediaSettings>('/admin/media-requirements')
  const mimes = values.formats.map((f) => MIME[f.toLowerCase()] ?? f)
  const { data } = await api.put<ApiMediaSettings>('/admin/media-requirements', {
    ...current,
    photoMinWidth: values.minWidth,
    photoMinHeight: values.minHeight,
    photoTypes: mimes.filter((m) => m.startsWith('image/')),
    videoTypes: mimes.filter((m) => m.startsWith('video/')),
    photoMaxBytes: Math.round(values.maxPhotoMb * 1_000_000),
    videoMaxBytes: Math.round(values.maxVideoMb * 1_000_000),
    minPhotosToSubmit: values.minPhotos,
  })
  return toRequirements(data)
}

/** Écarts d'un média par rapport aux exigences (clés i18n `media.issues.*`) */
export function mediaIssues(m: MediaItem, req: MediaRequirements) {
  const issues: ('resolution' | 'size' | 'format' | 'orientation')[] = []
  if (m.kind === 'photo' && (Math.max(m.width, m.height) < req.minWidth || Math.min(m.width, m.height) < req.minHeight)) issues.push('resolution')
  if (m.size > (m.kind === 'photo' ? req.maxPhotoMb : req.maxVideoMb) * 1_000_000) issues.push('size')
  if (!req.formats.includes(m.format)) issues.push('format')
  if (m.height > m.width) issues.push('orientation')
  return issues
}
