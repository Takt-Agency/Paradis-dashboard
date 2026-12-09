import { api } from '@/lib/api'
import type { MediaItem } from '../types'

// Médias via l'API : l'envoi se fait avant l'enregistrement de la fiche (POST /uploads → PUT du fichier
// → contrôle serveur), puis à l'enregistrement les envois sont rattachés à la fiche, les médias retirés
// sont supprimés et l'ordre est appliqué (la première photo est la couverture).

type OwnerType = 'establishment' | 'event' | 'listing'

/** Envois contrôlés par l'API mais pas encore rattachés à une fiche (id = uploadId) */
const pendingUploads = new Set<string>()

export async function uploadFile(file: File, meta: { kind: 'photo' | 'video'; lowRes?: boolean }): Promise<MediaItem> {
  const contentType = file.type || (meta.kind === 'video' ? 'video/mp4' : 'image/jpeg')
  const { data } = await api.post<{ uploadId: string; upload: { method: 'PUT'; url: string } }>('/uploads', {
    purpose: 'media',
    fileName: file.name,
    contentType,
    size: file.size,
  })
  const put = await fetch(data.upload.url, { method: 'PUT', headers: { 'Content-Type': contentType }, body: file })
  if (!put.ok) throw Object.assign(new Error('uploadFailed'), { code: 'uploadRejected' })
  const { data: checked } = await api.post<{ uploadId: string; url: string; size: number; width?: number; height?: number }>(`/uploads/${data.uploadId}/complete`)
  pendingUploads.add(checked.uploadId)
  return { id: checked.uploadId, kind: meta.kind, url: checked.url, name: file.name, size: checked.size, width: checked.width, height: checked.height, lowRes: meta.lowRes }
}

/** Aligne les médias de la fiche sur la liste du formulaire */
export async function syncMedia(ownerType: OwnerType, ownerId: string, wanted: MediaItem[]) {
  const { data: current } = await api.get<MediaItem[]>('/partner/media', { params: { ownerType, ownerId } })
  const ids: string[] = []
  for (const m of wanted) {
    if (pendingUploads.has(m.id)) {
      const { data: created } = await api.post<MediaItem>('/partner/media', { ownerType, ownerId, uploadId: m.id })
      pendingUploads.delete(m.id)
      ids.push(created.id)
    } else if (current.some((c) => c.id === m.id)) {
      ids.push(m.id)
    }
  }
  for (const c of current) if (!ids.includes(c.id)) await api.delete(`/partner/media/${c.id}`)
  if (ids.length) await api.patch('/partner/media/order', { ownerType, ownerId, ids })
}
