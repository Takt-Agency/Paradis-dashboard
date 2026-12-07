import type { Attachment } from '@/domain/types'
import i18n from '@/i18n'

// Pièces jointes des réclamations (CDC §13.5) : formats et tailles maximales par type
export const ATTACHMENT_RULES = {
  photo: { extensions: ['jpg', 'jpeg', 'png', 'webp', 'heic', 'heif'], maxBytes: 10 * 1024 * 1024 },
  video: { extensions: ['mp4', 'mov'], maxBytes: 200 * 1024 * 1024 },
  file: { extensions: ['pdf', 'docx', 'xlsx', 'txt'], maxBytes: 20 * 1024 * 1024 },
} as const

export const MAX_ATTACHMENTS = 10

export type AttachmentKind = Attachment['kind']

/** Attribut `accept` des sélecteurs de fichiers */
export const ACCEPT_ALL = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
  'video/mp4',
  'video/quicktime',
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/plain',
  ...Object.values(ATTACHMENT_RULES).flatMap((r) => r.extensions.map((e) => `.${e}`)),
].join(',')

export const ACCEPT_PHOTO = 'image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif'
export const ACCEPT_VIDEO = 'video/mp4,video/quicktime,.mov,.mp4'

const extensionOf = (name: string) => name.split('.').pop()?.toLowerCase() ?? ''

/** Type de pièce jointe déduit de l'extension (le type MIME est peu fiable pour HEIC / MOV) */
export function attachmentKind(name: string): AttachmentKind | null {
  const ext = extensionOf(name)
  const entry = (Object.entries(ATTACHMENT_RULES) as [AttachmentKind, { extensions: readonly string[] }][]).find(([, r]) => r.extensions.includes(ext))
  return entry?.[0] ?? null
}

/** Taille lisible : « 2,4 Mo » / « 2.4 MB » */
export function formatFileSize(bytes: number) {
  const lang = i18n.resolvedLanguage === 'en' ? 'en-GB' : 'fr-FR'
  const mb = bytes / (1024 * 1024)
  if (mb >= 1) return new Intl.NumberFormat(lang, { style: 'unit', unit: 'megabyte', maximumFractionDigits: 1 }).format(mb)
  return new Intl.NumberFormat(lang, { style: 'unit', unit: 'kilobyte', maximumFractionDigits: 0 }).format(Math.max(1, bytes / 1024))
}

export type PickedFile = { id: string; file: File; kind: AttachmentKind; previewUrl?: string }

export type FileError =
  | { code: 'format'; name: string }
  | { code: 'size'; name: string; kind: AttachmentKind; size: number; max: number }
  | { code: 'empty'; name: string }
  | { code: 'tooMany'; name: string }
  | { code: 'duplicate'; name: string }

let seq = 0

/** Contrôle une sélection de fichiers : renvoie les fichiers acceptés et la raison précise de chaque refus */
export function validateFiles(incoming: File[], current: PickedFile[]) {
  const accepted: PickedFile[] = []
  const errors: FileError[] = []
  for (const file of incoming) {
    const kind = attachmentKind(file.name)
    if (!kind) {
      errors.push({ code: 'format', name: file.name })
      continue
    }
    if (file.size === 0) {
      errors.push({ code: 'empty', name: file.name })
      continue
    }
    const max = ATTACHMENT_RULES[kind].maxBytes
    if (file.size > max) {
      errors.push({ code: 'size', name: file.name, kind, size: file.size, max })
      continue
    }
    if ([...current, ...accepted].some((p) => p.file.name === file.name && p.file.size === file.size)) {
      errors.push({ code: 'duplicate', name: file.name })
      continue
    }
    if (current.length + accepted.length >= MAX_ATTACHMENTS) {
      errors.push({ code: 'tooMany', name: file.name })
      continue
    }
    accepted.push({ id: `file-${++seq}`, file, kind, previewUrl: kind === 'photo' ? URL.createObjectURL(file) : undefined })
  }
  return { accepted, errors }
}

/** Pièces jointes envoyées : en démo, l'URL locale du fichier tient lieu de lien de téléchargement */
export const toAttachments = (files: PickedFile[]): Attachment[] =>
  files.map((p) => ({ id: p.id, name: p.file.name, kind: p.kind, size: p.file.size, url: p.previewUrl ?? URL.createObjectURL(p.file) }))
