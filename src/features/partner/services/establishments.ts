import type { Establishment } from '@/domain/types'
import { api } from '@/lib/api'
import { establishments, findUser } from '@/mocks/db'
import { mockError, mockId, mockResponse, USE_MOCKS } from '@/mocks/mock'
import { MEDIA_RULES } from '../lib/media'
import { establishmentDetails, setEstablishmentDetails } from '../mocks'
import type { EstablishmentFull, EstablishmentInput, MediaItem } from '../types'

// Établissements du partenaire hébergeur (CDC §15.2)

const full = (e: Establishment): EstablishmentFull => ({ ...e, ...establishmentDetails(e) })

export async function fetchMyEstablishments(partnerId: string): Promise<EstablishmentFull[]> {
  if (USE_MOCKS) {
    const list = establishments.filter((e) => e.partnerId === partnerId).toSorted((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    return mockResponse(list.map(full))
  }
  const { data } = await api.get<EstablishmentFull[]>('/establishments', { params: { partnerId: 'me' } })
  return data
}

export async function fetchEstablishment(partnerId: string, id: string): Promise<EstablishmentFull | null> {
  if (USE_MOCKS) {
    const e = establishments.find((x) => x.id === id && x.partnerId === partnerId)
    return mockResponse(e ? full(e) : null)
  }
  const { data } = await api.get<EstablishmentFull>(`/establishments/${id}`)
  return data
}

function applyInput(e: Establishment, input: EstablishmentInput) {
  const photos = input.media.filter((m) => m.kind === 'photo')
  Object.assign(e, {
    name: input.name,
    category: input.category,
    city: input.city,
    pricePerNight: input.pricePerNight,
    capacity: input.capacity,
    coverUrl: photos[0]?.url,
    photoCount: photos.length,
    videoCount: input.media.length - photos.length,
    updatedAt: new Date().toISOString(),
  })
  setEstablishmentDetails(e.id, {
    description: input.description,
    practicalInfo: input.practicalInfo,
    checkInTime: input.checkInTime,
    checkOutTime: input.checkOutTime,
    media: input.media,
  })
}

export async function saveEstablishment(partnerId: string, id: string | undefined, input: EstablishmentInput): Promise<EstablishmentFull> {
  if (USE_MOCKS) {
    let e = id ? establishments.find((x) => x.id === id && x.partnerId === partnerId) : undefined
    if (id && !e) return mockError('notFound')
    if (!e) {
      const partner = findUser(partnerId)
      e = {
        id: mockId('est'),
        name: input.name,
        category: input.category,
        city: input.city,
        photoCount: 0,
        videoCount: 0,
        pricePerNight: input.pricePerNight,
        capacity: input.capacity,
        status: 'draft',
        partnerId,
        partnerName: partner?.partner?.companyName ?? '',
        updatedAt: new Date().toISOString(),
      }
      establishments.unshift(e)
    }
    applyInput(e, input)
    return mockResponse(full(e))
  }
  const { data } = id ? await api.put<EstablishmentFull>(`/establishments/${id}`, input) : await api.post<EstablishmentFull>('/establishments', input)
  if (id) await api.patch('/media/order', { ownerType: 'establishment', ownerId: id, ids: input.media.map((m) => m.id) })
  return data
}

/** Soumission pour validation → statut « en attente » (minimum 8 photos) */
export async function submitEstablishment(partnerId: string, id: string) {
  if (USE_MOCKS) {
    const e = establishments.find((x) => x.id === id && x.partnerId === partnerId)
    if (!e) return mockError('notFound')
    if (e.photoCount < MEDIA_RULES.minEstablishmentPhotos) return mockError('notEnoughPhotos')
    e.status = 'pending'
    e.reviewNote = undefined
    e.updatedAt = new Date().toISOString()
    return mockResponse(null)
  }
  await api.post(`/establishments/${id}/submit`)
}

/** Envoi d'un média (photo / vidéo) — l'API renvoie l'URL définitive */
export async function uploadMedia(file: File, meta: { kind: 'photo' | 'video'; width?: number; height?: number; lowRes?: boolean }): Promise<MediaItem> {
  if (USE_MOCKS) {
    return mockResponse({ id: mockId('media'), url: URL.createObjectURL(file), name: file.name, size: file.size, ...meta }, 500)
  }
  const form = new FormData()
  form.append('file', file)
  const { data } = await api.post<MediaItem>('/media', form)
  return data
}
