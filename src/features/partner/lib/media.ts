// Contrôles des médias à l'upload (CDC §7) — revérifiés par l'API

export const MEDIA_RULES = {
  photoTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'],
  photoExtensions: ['jpg', 'jpeg', 'png', 'webp', 'heic', 'heif'],
  photoMaxBytes: 15 * 1024 * 1024,
  minWidth: 1920,
  minHeight: 1080,
  videoTypes: ['video/mp4', 'video/quicktime'],
  videoExtensions: ['mp4', 'mov'],
  videoMaxBytes: 300 * 1024 * 1024,
  /** Minimum de photos pour soumettre un établissement */
  minEstablishmentPhotos: 8,
} as const

export type MediaCheck =
  | { ok: true; kind: 'photo' | 'video'; width?: number; height?: number; lowRes?: boolean; unverified?: boolean }
  | { ok: false; error: 'format' | 'photoTooLarge' | 'videoTooLarge' | 'portrait' | 'square' | 'videoNotAllowed' }

const extension = (name: string) => name.split('.').pop()?.toLowerCase() ?? ''

/** Lit largeur / hauteur d'une image ; null si le navigateur ne sait pas la décoder (HEIC) */
function readImageSize(file: File): Promise<{ width: number; height: number } | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file)
    const image = new Image()
    image.onload = () => {
      resolve({ width: image.naturalWidth, height: image.naturalHeight })
      URL.revokeObjectURL(url)
    }
    image.onerror = () => {
      resolve(null)
      URL.revokeObjectURL(url)
    }
    image.src = url
  })
}

export async function checkMediaFile(file: File, allowVideo: boolean): Promise<MediaCheck> {
  const ext = extension(file.name)
  const isPhoto = (MEDIA_RULES.photoTypes as readonly string[]).includes(file.type) || (MEDIA_RULES.photoExtensions as readonly string[]).includes(ext)
  const isVideo = (MEDIA_RULES.videoTypes as readonly string[]).includes(file.type) || (MEDIA_RULES.videoExtensions as readonly string[]).includes(ext)

  if (isVideo) {
    if (!allowVideo) return { ok: false, error: 'videoNotAllowed' }
    if (file.size > MEDIA_RULES.videoMaxBytes) return { ok: false, error: 'videoTooLarge' }
    return { ok: true, kind: 'video' }
  }
  if (!isPhoto) return { ok: false, error: 'format' }
  if (file.size > MEDIA_RULES.photoMaxBytes) return { ok: false, error: 'photoTooLarge' }

  const size = await readImageSize(file)
  // HEIC non lisible par la plupart des navigateurs : orientation contrôlée par l'API
  if (!size) return { ok: true, kind: 'photo', unverified: true }
  if (size.width === size.height) return { ok: false, error: 'square' }
  if (size.width < size.height) return { ok: false, error: 'portrait' }
  const lowRes = size.width < MEDIA_RULES.minWidth || size.height < MEDIA_RULES.minHeight
  return { ok: true, kind: 'photo', width: size.width, height: size.height, lowRes }
}

/** Taille lisible : 2,4 Mo */
export const formatFileSize = (bytes: number, unit: { kb: string; mb: string }) =>
  bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1)} ${unit.mb}` : `${Math.max(1, Math.round(bytes / 1024))} ${unit.kb}`
