import { faArrowLeft, faArrowRight, faCloudArrowUp, faStar, faTrashCan, faTriangleExclamation, faVideo } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useId, useRef, useState, type DragEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert } from '@/components/ui/Alert'
import { IconButton } from '@/components/ui/Button'
import { Spinner } from '@/components/ui/Spinner'
import { cn } from '@/lib/cn'
import { checkMediaFile, formatFileSize, MEDIA_RULES } from '../lib/media'
import { uploadMedia } from '../services/establishments'
import type { MediaItem } from '../types'

type Props = {
  value: MediaItem[]
  onChange: (media: MediaItem[]) => void
  disabled?: boolean
  allowVideo?: boolean
  /** Minimum de photos requis pour soumettre (affiché en compteur) */
  minPhotos?: number
}

type Problem = { name: string; message: string; tone: 'danger' | 'warning' }

const move = <T,>(list: T[], from: number, to: number) => {
  const copy = [...list]
  const [item] = copy.splice(from, 1)
  copy.splice(to, 0, item)
  return copy
}

// Galerie médias : contrôles à l'upload (CDC §7), photo principale, réordonnancement (glisser-déposer + boutons)
export function MediaGallery({ value, onChange, disabled, allowVideo = true, minPhotos }: Props) {
  const { t } = useTranslation('partner')
  const inputId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState(0)
  const [problems, setProblems] = useState<Problem[]>([])
  const [dragIndex, setDragIndex] = useState<number | null>(null)
  const [overIndex, setOverIndex] = useState<number | null>(null)
  const [fileOver, setFileOver] = useState(false)
  const [announce, setAnnounce] = useState('')
  const photos = value.filter((m) => m.kind === 'photo').length
  const units = { kb: t('media.units.kb'), mb: t('media.units.mb') }

  const accept = [...MEDIA_RULES.photoTypes, ...(allowVideo ? MEDIA_RULES.videoTypes : []), '.heic', '.heif', ...(allowVideo ? ['.mov'] : [])].join(',')

  async function addFiles(files: FileList | File[]) {
    const list = Array.from(files)
    if (!list.length) return
    setProblems([])
    setUploading((n) => n + list.length)
    const added: MediaItem[] = []
    const found: Problem[] = []
    for (const file of list) {
      const check = await checkMediaFile(file, allowVideo)
      if (!check.ok) {
        found.push({ name: file.name, message: t(`media.errors.${check.error}`), tone: 'danger' })
      } else {
        try {
          added.push(await uploadMedia(file, { kind: check.kind, width: check.width, height: check.height, lowRes: check.lowRes }))
          if (check.lowRes) found.push({ name: file.name, message: t('media.warnings.lowRes', { width: check.width, height: check.height }), tone: 'warning' })
          if (check.unverified) found.push({ name: file.name, message: t('media.warnings.unverified'), tone: 'warning' })
        } catch {
          found.push({ name: file.name, message: t('media.errors.upload'), tone: 'danger' })
        }
      }
      setUploading((n) => n - 1)
    }
    setProblems(found)
    if (added.length) {
      onChange([...value, ...added])
      setAnnounce(t('media.added', { count: added.length }))
    }
  }

  const reorder = (from: number, to: number) => {
    if (to < 0 || to >= value.length || from === to) return
    onChange(move(value, from, to))
    setAnnounce(t('media.moved', { position: to + 1, total: value.length }))
  }

  const onDropItem = (e: DragEvent, index: number) => {
    e.preventDefault()
    setOverIndex(null)
    if (dragIndex !== null) reorder(dragIndex, index)
    setDragIndex(null)
  }

  const coverIndex = value.findIndex((m) => m.kind === 'photo')

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-navy-500">
          {minPhotos ? t('media.photoCountMin', { count: photos, min: minPhotos }) : t('media.photoCount', { count: photos })}
          {allowVideo && ` · ${t('media.videoCount', { count: value.length - photos })}`}
        </p>
        {minPhotos !== undefined && photos < minPhotos && <span className="text-xs font-semibold text-amber-700">{t('media.missing', { count: minPhotos - photos })}</span>}
      </div>

      {/* Zone de dépôt */}
      <label
        htmlFor={inputId}
        onDragOver={(e) => {
          if (disabled || dragIndex !== null) return
          e.preventDefault()
          setFileOver(true)
        }}
        onDragLeave={() => setFileOver(false)}
        onDrop={(e) => {
          if (disabled || dragIndex !== null) return
          e.preventDefault()
          setFileOver(false)
          void addFiles(e.dataTransfer.files)
        }}
        className={cn(
          'mt-3 flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed px-4 py-6 text-center transition-colors',
          disabled ? 'cursor-not-allowed border-navy-100 bg-surface opacity-60' : 'cursor-pointer border-navy-200 hover:border-turquoise-500 hover:bg-mist-blue',
          fileOver && 'border-turquoise-500 bg-turquoise-50',
        )}
      >
        {uploading > 0 ? <Spinner className="text-xl text-brand-500" /> : <FontAwesomeIcon icon={faCloudArrowUp} className="text-2xl text-navy-300" />}
        <span className="text-sm font-semibold text-navy-700">{uploading > 0 ? t('media.uploading', { count: uploading }) : t('media.drop')}</span>
        <span className="text-xs text-navy-400">{allowVideo ? t('media.rulesWithVideo') : t('media.rules')}</span>
        <input
          ref={inputRef}
          id={inputId}
          type="file"
          multiple
          accept={accept}
          disabled={disabled}
          className="sr-only"
          onChange={(e) => {
            if (e.target.files) void addFiles(e.target.files)
            e.target.value = ''
          }}
        />
      </label>

      {problems.length > 0 && (
        <div className="mt-3 space-y-2">
          {problems.map((p, i) => (
            <Alert key={`${p.name}-${i}`} tone={p.tone} title={p.name}>
              {p.message}
            </Alert>
          ))}
        </div>
      )}

      <p aria-live="polite" className="sr-only">
        {announce}
      </p>

      {value.length > 0 && (
        <>
          <p className="mt-4 text-xs text-navy-400">{t('media.reorderHint')}</p>
          <ul className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {value.map((m, i) => (
              <li
                key={m.id}
                draggable={!disabled}
                onDragStart={(e) => {
                  setDragIndex(i)
                  e.dataTransfer.effectAllowed = 'move'
                }}
                onDragEnd={() => {
                  setDragIndex(null)
                  setOverIndex(null)
                }}
                onDragOver={(e) => {
                  if (dragIndex === null) return
                  e.preventDefault()
                  setOverIndex(i)
                }}
                onDrop={(e) => onDropItem(e, i)}
                className={cn(
                  'group overflow-hidden rounded-2xl bg-white ring-1 ring-navy-100',
                  !disabled && 'cursor-grab active:cursor-grabbing',
                  dragIndex === i && 'opacity-40',
                  overIndex === i && dragIndex !== i && 'ring-2 ring-turquoise-500',
                )}
              >
                <div className="relative aspect-video bg-navy-50">
                  {m.kind === 'photo' ? (
                    <img src={m.url} alt="" className="size-full object-cover" draggable={false} />
                  ) : (
                    <div className="grid size-full place-items-center text-2xl text-navy-300">
                      <FontAwesomeIcon icon={faVideo} />
                    </div>
                  )}
                  {i === coverIndex && (
                    <span className="absolute top-2 left-2 rounded-full bg-brand-500 px-2 py-0.5 text-[0.6875rem] font-bold text-white">{t('media.cover')}</span>
                  )}
                  {m.lowRes && (
                    <span title={t('media.lowResBadge')} className="absolute top-2 right-2 grid size-6 place-items-center rounded-full bg-amber-500 text-[0.65rem] text-white">
                      <FontAwesomeIcon icon={faTriangleExclamation} />
                      <span className="sr-only">{t('media.lowResBadge')}</span>
                    </span>
                  )}
                </div>
                <div className="px-2.5 pt-2">
                  <p className="truncate text-xs font-medium text-navy-700">{m.name}</p>
                  <p className="text-[0.6875rem] text-navy-400">
                    {i + 1} · {formatFileSize(m.size, units)}
                    {m.width && m.height ? ` · ${m.width}×${m.height}` : ''}
                  </p>
                </div>
                <div className="flex items-center justify-between px-1 pb-1">
                  <div className="flex">
                    <IconButton icon={faArrowLeft} label={t('media.moveUp', { name: m.name })} disabled={disabled || i === 0} onClick={() => reorder(i, i - 1)} className="size-8 text-xs" />
                    <IconButton
                      icon={faArrowRight}
                      label={t('media.moveDown', { name: m.name })}
                      disabled={disabled || i === value.length - 1}
                      onClick={() => reorder(i, i + 1)}
                      className="size-8 text-xs"
                    />
                  </div>
                  <div className="flex">
                    {m.kind === 'photo' && i !== coverIndex && (
                      <IconButton icon={faStar} label={t('media.setCover', { name: m.name })} disabled={disabled} onClick={() => reorder(i, 0)} className="size-8 text-xs" />
                    )}
                    <IconButton
                      icon={faTrashCan}
                      label={t('media.remove', { name: m.name })}
                      disabled={disabled}
                      onClick={() => onChange(value.filter((x) => x.id !== m.id))}
                      className="size-8 text-xs hover:text-red-600"
                    />
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}
