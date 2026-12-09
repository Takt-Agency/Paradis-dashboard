import type { AttachmentKind, PickedFile } from '../lib/files'

// Règles des pièces jointes des réclamations (CDC §13.5) : lues depuis GET /public/rules → claimAttachments, avec repli sur les valeurs par défaut de l'API.
// Contrôles côté écran : type (MIME ou extension), taille par type, durée des vidéos (élément <video> caché), nombre par message.

export type ClaimAttachmentRules = {
  photoTypes: string[]
  photoMaxBytes: number
  videoTypes: string[]
  videoMaxBytes: number
  videoMaxSeconds: number
  documentTypes: string[]
  documentMaxBytes: number
  maxPerMessage: number
}

const MB = 1024 * 1024

export const DEFAULT_CLAIM_ATTACHMENT_RULES: ClaimAttachmentRules = {
  photoTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/heic'],
  photoMaxBytes: 10 * MB,
  videoTypes: ['video/mp4', 'video/quicktime', 'video/webm'],
  videoMaxBytes: 200 * MB,
  videoMaxSeconds: 180,
  documentTypes: [
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'text/plain',
  ],
  documentMaxBytes: 20 * MB,
  maxPerMessage: 10,
}

/** Extensions ↔ types MIME (le navigateur ne renseigne pas toujours `file.type`, notamment pour HEIC / MOV) */
const EXT_TO_MIME: Record<string, string> = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', heic: 'image/heic', heif: 'image/heic', gif: 'image/gif',
  mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm',
  pdf: 'application/pdf', txt: 'text/plain', csv: 'text/csv',
  doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
}

const MIME_LABEL: Record<string, string> = {
  'image/jpeg': 'JPEG', 'image/png': 'PNG', 'image/webp': 'WebP', 'image/heic': 'HEIC', 'image/gif': 'GIF',
  'video/mp4': 'MP4', 'video/quicktime': 'MOV', 'video/webm': 'WebM',
  'application/pdf': 'PDF', 'text/plain': 'TXT', 'text/csv': 'CSV', 'application/msword': 'DOC',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'DOCX',
  'application/vnd.ms-excel': 'XLS',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'XLSX',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'PPTX',
}

/** « JPEG, PNG, WebP, HEIC » */
export const formatLabels = (types: string[]) => types.map((m) => MIME_LABEL[m] ?? m.split('/').pop()?.toUpperCase() ?? m).join(', ')

const extensionsFor = (types: string[]) => Object.entries(EXT_TO_MIME).filter(([, mime]) => types.includes(mime)).map(([ext]) => `.${ext}`)

/** Attribut `accept` d'un sélecteur de fichiers pour une liste de types MIME */
export const acceptFor = (types: string[]) => [...types, ...extensionsFor(types)].join(',')

const extensionOf = (name: string) => name.split('.').pop()?.toLowerCase() ?? ''

/** Type MIME effectif d'un fichier : celui du navigateur, sinon déduit de l'extension */
export function mimeOf(file: Pick<File, 'name' | 'type'>) {
  const fromExt = EXT_TO_MIME[extensionOf(file.name)]
  // Le navigateur se trompe parfois (HEIC vu comme image/heif, MOV vide) : l'extension connue fait foi
  return fromExt ?? file.type ?? ''
}

/** Catégorie d'une pièce jointe selon les règles ; null si le type n'est pas accepté */
export function attachmentKindFor(file: Pick<File, 'name' | 'type'>, rules: ClaimAttachmentRules): AttachmentKind | null {
  const mime = mimeOf(file)
  if (rules.photoTypes.includes(mime)) return 'photo'
  if (rules.videoTypes.includes(mime)) return 'video'
  if (rules.documentTypes.includes(mime)) return 'file'
  return null
}

export const maxBytesFor = (kind: AttachmentKind, rules: ClaimAttachmentRules) =>
  kind === 'photo' ? rules.photoMaxBytes : kind === 'video' ? rules.videoMaxBytes : rules.documentMaxBytes

export type FileError =
  | { code: 'format'; name: string }
  | { code: 'size'; name: string; kind: AttachmentKind; size: number; max: number }
  | { code: 'duration'; name: string; seconds: number; max: number }
  | { code: 'unreadableVideo'; name: string }
  | { code: 'empty'; name: string }
  | { code: 'tooMany'; name: string }
  | { code: 'duplicate'; name: string }

/** Durée d'une vidéo (secondes) lue par un élément <video> hors écran ; rejette si le navigateur ne peut pas la décoder */
export function videoDuration(file: File, timeoutMs = 15_000): Promise<number> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const video = document.createElement('video')
    video.preload = 'metadata'
    video.muted = true
    const done = (fn: () => void) => {
      clearTimeout(timer)
      video.removeAttribute('src')
      video.load()
      URL.revokeObjectURL(url)
      fn()
    }
    const timer = setTimeout(() => done(() => reject(new Error('timeout'))), timeoutMs)
    video.onloadedmetadata = () => done(() => (Number.isFinite(video.duration) ? resolve(video.duration) : reject(new Error('unknownDuration'))))
    video.onerror = () => done(() => reject(new Error('unreadable')))
    video.src = url
  })
}

let seq = 0

/** Contrôle une sélection de fichiers selon les règles : fichiers acceptés et raison précise de chaque refus */
export async function validateAttachments(incoming: File[], current: PickedFile[], rules: ClaimAttachmentRules) {
  const accepted: PickedFile[] = []
  const errors: FileError[] = []
  for (const file of incoming) {
    const kind = attachmentKindFor(file, rules)
    if (!kind) {
      errors.push({ code: 'format', name: file.name })
      continue
    }
    if (file.size === 0) {
      errors.push({ code: 'empty', name: file.name })
      continue
    }
    const max = maxBytesFor(kind, rules)
    if (file.size > max) {
      errors.push({ code: 'size', name: file.name, kind, size: file.size, max })
      continue
    }
    if ([...current, ...accepted].some((p) => p.file.name === file.name && p.file.size === file.size)) {
      errors.push({ code: 'duplicate', name: file.name })
      continue
    }
    if (current.length + accepted.length >= rules.maxPerMessage) {
      errors.push({ code: 'tooMany', name: file.name })
      continue
    }
    if (kind === 'video') {
      try {
        const seconds = await videoDuration(file)
        if (seconds > rules.videoMaxSeconds) {
          errors.push({ code: 'duration', name: file.name, seconds: Math.round(seconds), max: rules.videoMaxSeconds })
          continue
        }
      } catch {
        errors.push({ code: 'unreadableVideo', name: file.name })
        continue
      }
    }
    accepted.push({ id: `file-${++seq}`, file, kind, previewUrl: kind === 'photo' ? URL.createObjectURL(file) : undefined })
  }
  return { accepted, errors }
}
