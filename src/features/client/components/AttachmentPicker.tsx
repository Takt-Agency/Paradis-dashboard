import type { IconDefinition } from '@fortawesome/fontawesome-svg-core'
import { faFileLines, faImage } from '@fortawesome/free-regular-svg-icons'
import { faCamera, faPaperclip, faVideo, faXmark } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useRef, useState, type ChangeEvent, type DragEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/cn'
import { ACCEPT_ALL, ACCEPT_PHOTO, ACCEPT_VIDEO, ATTACHMENT_RULES, formatFileSize, MAX_ATTACHMENTS, validateFiles, type AttachmentKind, type FileError, type PickedFile } from '../lib/files'

export const KIND_ICONS: Record<AttachmentKind, IconDefinition> = { photo: faImage, video: faVideo, file: faFileLines }

/** Message précis pour chaque fichier refusé */
export function useFileErrorMessage() {
  const { t } = useTranslation('client')
  return (e: FileError) =>
    e.code === 'size'
      ? t(`files.errors.size.${e.kind}`, { name: e.name, size: formatFileSize(e.size), max: formatFileSize(e.max) })
      : t(`files.errors.${e.code}`, { name: e.name, max: MAX_ATTACHMENTS })
}

type Props = {
  files: PickedFile[]
  onChange: (files: PickedFile[]) => void
  compact?: boolean
  disabled?: boolean
}

// Sélection des pièces jointes : appareil photo / caméra sur mobile, fichiers, glisser-déposer ; contrôle des formats et tailles
export function AttachmentPicker({ files, onChange, compact, disabled }: Props) {
  const { t } = useTranslation('client')
  const [errors, setErrors] = useState<FileError[]>([])
  const [dragging, setDragging] = useState(false)
  const photoRef = useRef<HTMLInputElement>(null)
  const videoRef = useRef<HTMLInputElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const inputs = { photo: photoRef, video: videoRef, file: fileRef }
  const errorMessage = useFileErrorMessage()

  const add = (list: File[]) => {
    const { accepted, errors: refused } = validateFiles(list, files)
    setErrors(refused)
    if (accepted.length) onChange([...files, ...accepted])
  }
  const onInput = (e: ChangeEvent<HTMLInputElement>) => {
    add(Array.from(e.target.files ?? []))
    e.target.value = ''
  }
  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    setDragging(false)
    if (!disabled) add(Array.from(e.dataTransfer.files))
  }
  const remove = (p: PickedFile) => {
    if (p.previewUrl) URL.revokeObjectURL(p.previewUrl)
    onChange(files.filter((f) => f.id !== p.id))
  }

  const full = files.length >= MAX_ATTACHMENTS
  const buttons = [
    { key: 'photo', icon: faCamera, label: t('files.takePhoto'), className: 'sm:hidden' },
    { key: 'video', icon: faVideo, label: t('files.recordVideo'), className: 'sm:hidden' },
    { key: 'file', icon: faPaperclip, label: t('files.chooseFiles'), className: '' },
  ] as const

  return (
    <div className="space-y-3">
      {/* Sur mobile, `capture` ouvre directement l'appareil photo ou la caméra */}
      <input ref={inputs.photo} type="file" accept={ACCEPT_PHOTO} capture="environment" className="sr-only" tabIndex={-1} onChange={onInput} aria-hidden />
      <input ref={inputs.video} type="file" accept={ACCEPT_VIDEO} capture="environment" className="sr-only" tabIndex={-1} onChange={onInput} aria-hidden />
      <input ref={inputs.file} type="file" multiple accept={ACCEPT_ALL} className="sr-only" tabIndex={-1} onChange={onInput} aria-hidden />

      <div
        onDragOver={(e) => {
          e.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={cn(
          'rounded-2xl border-2 border-dashed transition-colors',
          compact ? 'border-transparent' : 'border-navy-100 p-4 sm:p-6',
          dragging && 'border-turquoise-500 bg-turquoise-50',
        )}
      >
        <div className={cn('flex flex-wrap items-center gap-2', !compact && 'sm:flex-col sm:text-center')}>
          {!compact && <p className="hidden text-sm text-navy-500 sm:block">{t('files.dropHint')}</p>}
          <div className="flex flex-wrap gap-2">
            {buttons.map((b) => (
              <button
                key={b.key}
                type="button"
                disabled={disabled || full}
                onClick={() => inputs[b.key].current?.click()}
                className={cn(
                  'inline-flex h-10 items-center gap-2 rounded-xl bg-white px-3.5 text-sm font-semibold text-navy-700 ring-1 ring-navy-100 ring-inset hover:bg-navy-50 disabled:opacity-50',
                  b.className,
                )}
              >
                <FontAwesomeIcon icon={b.icon} className="text-navy-400" />
                {b.label}
              </button>
            ))}
          </div>
        </div>
        {!compact && (
          <p className="mt-3 text-xs text-navy-400 sm:text-center">
            {t('files.rules', {
              photo: formatFileSize(ATTACHMENT_RULES.photo.maxBytes),
              video: formatFileSize(ATTACHMENT_RULES.video.maxBytes),
              file: formatFileSize(ATTACHMENT_RULES.file.maxBytes),
              max: MAX_ATTACHMENTS,
            })}
          </p>
        )}
      </div>

      <div aria-live="polite">
        {errors.length > 0 && (
          <ul className="space-y-1 rounded-xl bg-red-50 p-3 text-sm text-red-700 ring-1 ring-red-200 ring-inset" role="alert">
            {errors.map((e, i) => (
              <li key={`${e.name}-${i}`}>{errorMessage(e)}</li>
            ))}
          </ul>
        )}
      </div>

      {files.length > 0 && (
        <div>
          <p className="mb-2 text-xs font-medium text-navy-400">{t('files.count', { count: files.length, max: MAX_ATTACHMENTS })}</p>
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {files.map((p) => (
              <li key={p.id} className="flex items-center gap-3 rounded-xl bg-surface p-2 pr-1 ring-1 ring-navy-100/70 ring-inset">
                {p.previewUrl ? (
                  <img src={p.previewUrl} alt="" className="size-11 shrink-0 rounded-lg object-cover" />
                ) : (
                  <span className="grid size-11 shrink-0 place-items-center rounded-lg bg-white text-navy-400">
                    <FontAwesomeIcon icon={KIND_ICONS[p.kind]} />
                  </span>
                )}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-navy-700">{p.file.name}</span>
                  <span className="block text-xs text-navy-400">
                    {t(`files.kinds.${p.kind}`)} · {formatFileSize(p.file.size)}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => remove(p)}
                  aria-label={t('files.remove', { name: p.file.name })}
                  className="grid size-9 shrink-0 place-items-center rounded-lg text-navy-400 hover:bg-white hover:text-red-600"
                >
                  <FontAwesomeIcon icon={faXmark} />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
