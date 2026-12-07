import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useTranslation } from 'react-i18next'
import type { Attachment } from '@/domain/types'
import { cn } from '@/lib/cn'
import { formatFileSize } from '../lib/files'
import { KIND_ICONS } from './AttachmentPicker'

// Pièces jointes d'un message (vignettes pour les photos)
export function AttachmentList({ attachments, className, inverted }: { attachments: Attachment[]; className?: string; inverted?: boolean }) {
  const { t } = useTranslation('client')
  if (attachments.length === 0) return null
  return (
    <ul className={cn('flex flex-wrap gap-2', className)} aria-label={t('files.attachments')}>
      {attachments.map((a) => (
        <li key={a.id}>
          <a
            href={a.url}
            target="_blank"
            rel="noreferrer"
            download={a.kind === 'photo' ? undefined : a.name}
            className={cn(
              'flex max-w-64 items-center gap-2.5 rounded-xl p-1.5 pr-3 text-left ring-1 ring-inset',
              inverted ? 'bg-white/10 ring-white/20 hover:bg-white/15' : 'bg-white ring-navy-100 hover:bg-navy-50',
            )}
          >
            {a.kind === 'photo' ? (
              <img src={a.url} alt="" className="size-10 shrink-0 rounded-lg object-cover" />
            ) : (
              <span className={cn('grid size-10 shrink-0 place-items-center rounded-lg', inverted ? 'bg-white/10' : 'bg-navy-50 text-navy-400')}>
                <FontAwesomeIcon icon={KIND_ICONS[a.kind]} />
              </span>
            )}
            <span className="min-w-0">
              <span className="block truncate text-sm font-medium">{a.name}</span>
              <span className={cn('block text-xs', inverted ? 'opacity-75' : 'text-navy-400')}>{formatFileSize(a.size)}</span>
            </span>
          </a>
        </li>
      ))}
    </ul>
  )
}
