import type { Establishment } from '@/domain/types'
import { api } from '@/lib/api'
import { establishments } from '@/mocks/db'
import { mockResponse, USE_MOCKS } from '@/mocks/mock'
import { favoritesByUser } from '../mocks'

// Hébergements enregistrés en favoris depuis le site public (CDC §13.1)

export async function fetchFavorites(userId: string): Promise<Establishment[]> {
  if (USE_MOCKS) {
    const ids = favoritesByUser[userId] ?? []
    // Seuls les hébergements encore visibles sur le site sont proposés
    return mockResponse(establishments.filter((e) => ids.includes(e.id) && e.status === 'approved'))
  }
  const { data } = await api.get<Establishment[]>('/me/favorites')
  return data
}

export async function removeFavorite(userId: string, establishmentId: string): Promise<null> {
  if (USE_MOCKS) {
    favoritesByUser[userId] = (favoritesByUser[userId] ?? []).filter((id) => id !== establishmentId)
    return mockResponse(null, 200)
  }
  await api.delete(`/me/favorites/${establishmentId}`)
  return null
}

