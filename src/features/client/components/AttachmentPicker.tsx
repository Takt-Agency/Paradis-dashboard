import type { IconDefinition } from '@fortawesome/fontawesome-svg-core'
import { faFileLines, faImage } from '@fortawesome/free-regular-svg-icons'
import { faCamera, faPaperclip, faVideo, faXmark } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useQuery } from '@tanstack/react-query'
import { useRef, useState, type ChangeEvent, type DragEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Spinner } from '@/components/ui/Spinner'
import { cn } from '@/lib/cn'
import { formatFileSize, type AttachmentKind, type PickedFile } from '../lib/files'
import { fetchClaimAttachmentRules } from '../services/claims'
import { acceptFor, DEFAULT_CLAIM_ATTACHMENT_RULES, formatLabels, validateAttachments, type ClaimAttachmentRules, type FileError } from './attachmentRules'

export const KIND_ICONS: Record<AttachmentKind, IconDefinition> = { photo: faImage, video: faVideo, file: faFileLines }

/** Règles des pièces jointes (GET /public/rules) ; valeurs par défaut tant que la réponse n'est pas là ou si l'appel échoue */
export function useClaimAttachmentRules(): ClaimAttachmentRules {
  const query = useQuery({ queryKey: ['public', 'rules', 'claimAttachments'], queryFn: fetchClaimAttachmentRules, staleTime: 10 * 60_000, retry: 1 })
  return query.data ?? DEFAULT_CLAIM_ATTACHMENT_RULES
}

/** Message précis pour chaque fichier refusé */
export function useFileErrorMessage(rules: ClaimAttachmentRules = DEFAULT_CLAIM_ATTACHMENT_RULES) {
  const { t } = useTranslation('client')
  const formats = [formatLabels(rules.photoTypes), formatLabels(rules.videoTypes), formatLabels(rules.documentTypes)].filter(Boolean).join(', ')
  return (e: FileError) => {
    switch (e.code) {
      case 'size':
        return t(`files.errors.size.${e.kind}`, { name: e.name, size: formatFileSize(e.size), max: formatFileSize(e.max) })
      case 'duration':
        return t('files.errors.duration', { name: e.name, seconds: e.seconds, max: e.max })
      case 'format':
        return t('files.errors.format', { name: e.name, formats })
      default:
        return t(`files.errors.${e.code}`, { name: e.name, max: rules.maxPerMessage })
    }
  }
}

type Props = {
  files: PickedFile[]
  onChange: (files: PickedFile[]) => void
  compact?: boolean
  disabled?: boolean
}

// Sélection des pièces jointes : appareil photo / caméra sur mobile, fichiers, glisser-déposer ; contrôle des formats, tailles et durées selon les règles de la plateforme
export function AttachmentPicker({ files, onChange, compact, disabled }: Props) {
  const { t } = useTranslation('client')
  const rules = useClaimAttachmentRules()
  const [errors, setErrors] = useState<FileError[]>([])
  const [dragging, setDragging] = useState(false)
  const [checking, setChecking] = useState(false)
  const photoRef = useRef<HTMLInputElement>(null)
  const videoRef = useRef<HTMLInputElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const inputs = { photo: photoRef, video: videoRef, file: fileRef }
  const errorMessage = useFileErrorMessage(rules)
  const allowVideo = rules.videoTypes.length > 0

  const add = async (list: File[]) => {
    if (list.length === 0) return
    setChecking(true)
    try {
      const { accepted, errors: refused } = await validateAttachments(list, files, rules)
      setErrors(refused)
      if (accepted.length) onChange([...files, ...accepted])
    } finally {
      setChecking(false)
    }
  }
  const onInput = (e: ChangeEvent<HTMLInputElement>) => {
    void add(Array.from(e.target.files ?? []))
    e.target.value = ''
  }
  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    setDragging(false)
    if (!disabled) void add(Array.from(e.dataTransfer.files))
  }
  const remove = (p: PickedFile) => {
    if (p.previewUrl) URL.revokeObjectURL(p.previewUrl)
    onChange(files.filter((f) => f.id !== p.id))
  }

  const full = files.length >= rules.maxPerMessage
  const buttons = [
    { key: 'photo', icon: faCamera, label: t('files.takePhoto'), className: 'sm:hidden', show: true },
    { key: 'video', icon: faVideo, label: t('files.recordVideo'), className: 'sm:hidden', show: allowVideo },
    { key: 'file', icon: faPaperclip, label: t('files.chooseFiles'), className: '', show: true },
  ] as const
  const acceptAll = acceptFor([...rules.photoTypes, ...rules.videoTypes, ...rules.documentTypes])

  return (
    <div className="space-y-3">
      {/* Sur mobile, `capture` ouvre directement l'appareil photo ou la caméra */}
      <input ref={inputs.photo} type="file" accept={acceptFor(rules.photoTypes)} capture="environment" className="sr-only" tabIndex={-1} onChange={onInput} aria-hidden />
      <input ref={inputs.video} type="file" accept={acceptFor(rules.videoTypes)} capture="environment" className="sr-only" tabIndex={-1} onChange={onInput} aria-hidden />
      <input ref={inputs.file} type="file" multiple accept={acceptAll} className="sr-only" tabIndex={-1} onChange={onInput} aria-hidden />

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
          <div className="flex flex-wrap items-center gap-2">
            {buttons
              .filter((b) => b.show)
              .map((b) => (
                <button
                  key={b.key}
                  type="button"
                  disabled={disabled || full || checking}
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
            {checking && (
              <span className="inline-flex items-center gap-2 text-xs text-navy-400" role="status">
                <Spinner className="size-3.5" />
                {t('files.checking')}
              </span>
            )}
          </div>
        </div>
        {!compact && (
          <p className="mt-3 text-xs text-navy-400 sm:text-center">
            {t(allowVideo ? 'files.rules' : 'files.rulesNoVideo', {
              photoFormats: formatLabels(rules.photoTypes),
              photo: formatFileSize(rules.photoMaxBytes),
              videoFormats: formatLabels(rules.videoTypes),
              video: formatFileSize(rules.videoMaxBytes),
              seconds: rules.videoMaxSeconds,
              fileFormats: formatLabels(rules.documentTypes),
              file: formatFileSize(rules.documentMaxBytes),
              max: rules.maxPerMessage,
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
          <p className="mb-2 text-xs font-medium text-navy-400">{t('files.count', { count: files.length, max: rules.maxPerMessage })}</p>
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
