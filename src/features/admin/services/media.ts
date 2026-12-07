import { api } from '@/lib/api'
import { mockError, mockResponse, USE_MOCKS } from '@/mocks/mock'
import { mediaItems, mediaRequirements, type MediaItem, type MediaRequirements } from '../demo/catalog'
import type { Actor } from '../types'
import { logAudit } from './audit'

// Modération des photos et vidéos des fiches (CDC §16.3)

export async function fetchMedia(): Promise<MediaItem[]> {
  if (USE_MOCKS) return mockResponse([...mediaItems].sort((a, b) => a.uploadedAt.localeCompare(b.uploadedAt)))
  const { data } = await api.get<MediaItem[]>('/media')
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
  await api.post(`/media/${vars.id}/approve`)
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
  await api.post(`/media/${vars.id}/reject`, { reason: vars.reason })
}

export async function fetchMediaRequirements(): Promise<MediaRequirements> {
  if (USE_MOCKS) return mockResponse(mediaRequirements, 150)
  const { data } = await api.get<MediaRequirements>('/settings/media')
  return data
}

export async function saveMediaRequirements(values: MediaRequirements, actor: Actor) {
  if (USE_MOCKS) {
    Object.assign(mediaRequirements, values)
    logAudit(actor, 'mediaRequirements', { type: 'settings', id: 'media', label: 'Exigences médias' })
    return mockResponse(mediaRequirements)
  }
  const { data } = await api.put<MediaRequirements>('/settings/media', values)
  return data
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
