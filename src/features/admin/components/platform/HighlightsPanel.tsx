import { faArrowDown, faArrowUp, faImage, faLink, faPen, faPlus, faTrashCan } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useQuery } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Field, inputClass } from '@/components/forms/Field'
import { Checkbox, SelectField, TextField } from '@/components/forms/inputs'
import { Alert } from '@/components/ui/Alert'
import { Badge } from '@/components/ui/Badge'
import { Button, IconButton } from '@/components/ui/Button'
import { Card, CardHeader } from '@/components/ui/Card'
import { DataTable, type Column } from '@/components/ui/DataTable'
import { EmptyState } from '@/components/ui/EmptyState'
import { useToast } from '@/components/ui/Toast'
import type { Highlight, HighlightLinkType, Language, LocalizedText } from '@/domain/types'
import { cn } from '@/lib/cn'
import { formatDate } from '@/lib/format'
import { USE_MOCKS } from '@/mocks/mock'
import { ADMIN_QK, useAdminMutation, useCan, useDialog } from '../../hooks'
import {
  deleteHighlight,
  fetchHighlights,
  rememberMockUpload,
  reorderHighlights,
  saveHighlight,
  uploadHighlightImage,
  type HighlightInput,
  type LinkTarget,
} from '../../services/referential'
import { AdminConfirm, AdminModal } from '../Dialogs'
import { Thumb } from '../Thumb'
import { Toggle } from '../Toggle'
import { LangSwitch, missingLangs, pick, useDataLang } from './LangSwitch'
import { LinkTargetPicker } from './LinkTargetPicker'

const LINK_TYPES: HighlightLinkType[] = ['establishment', 'event', 'listing', 'url']

// Mises en avant de la page d'accueil (CDC §6 Contenus) : ordre, publication, période, lien vers une fiche ou une URL, image
export function HighlightsPanel() {
  const { t } = useTranslation('admin')
  const lang = useDataLang()
  const can = useCan()
  const editable = can('referential', 'manage')
  const query = useQuery({ queryKey: [ADMIN_QK, 'highlights'], queryFn: fetchHighlights })
  const form = useDialog<Highlight | 'new'>()
  const removing = useDialog<Highlight>()

  const publish = useAdminMutation(saveHighlight, { success: t('contents.highlights.saved') })
  const reorder = useAdminMutation(reorderHighlights, { success: t('contents.highlights.reordered') })
  const remove = useAdminMutation((id: string, actor) => deleteHighlight(id, actor), { success: t('contents.highlights.deleted'), onSuccess: removing.close })
  const busy = publish.isPending || reorder.isPending

  const rows = query.data ?? []
  const move = (h: Highlight, delta: -1 | 1) => {
    const ids = rows.map((x) => x.id)
    const i = ids.indexOf(h.id)
    const j = i + delta
    if (j < 0 || j >= ids.length) return
    ;[ids[i], ids[j]] = [ids[j], ids[i]]
    reorder.mutate(ids)
  }

  const linkLabel = (h: Highlight) => (h.link.type === 'url' ? h.link.url ?? h.url ?? '' : h.link.label ?? h.linkId ?? '')

  const columns: Column<Highlight>[] = [
    {
      key: 'title',
      header: t('contents.highlights.columns.title'),
      cell: (h) => (
        <div className="flex min-w-0 items-center gap-3">
          <Thumb src={h.imageUrl} className="size-12 rounded-xl" />
          <div className="min-w-0">
            <p className="truncate font-semibold text-navy-700">{pick(h.title, lang)}</p>
            {h.subtitle && <p className="truncate text-xs text-navy-400">{pick(h.subtitle, lang)}</p>}
          </div>
        </div>
      ),
    },
    {
      key: 'link',
      header: t('contents.highlights.columns.link'),
      hideBelow: 'md',
      className: 'max-w-xs',
      cell: (h) => (
        <div className="min-w-0">
          <Badge tone="neutral" dot={false} icon={faLink}>
            {t(`contents.highlights.linkTypes.${h.link.type}`)}
          </Badge>
          <p className="mt-1 truncate text-xs text-navy-400">{linkLabel(h)}</p>
        </div>
      ),
    },
    {
      key: 'period',
      header: t('contents.highlights.columns.period'),
      hideBelow: 'lg',
      cell: (h) => (h.startsAt || h.endsAt ? `${h.startsAt ? formatDate(h.startsAt) : '…'} – ${h.endsAt ? formatDate(h.endsAt) : '…'}` : t('contents.highlights.always')),
    },
    {
      key: 'published',
      header: t('contents.highlights.columns.published'),
      cell: (h) => (
        <Toggle
          checked={h.published}
          disabled={!editable || busy}
          onChange={(published) => publish.mutate({ id: h.id, title: h.title, linkType: h.linkType, published })}
          label={<span className="sr-only">{t('contents.highlights.fields.published')}</span>}
          className="justify-start"
        />
      ),
    },
  ]
  if (editable)
    columns.push({
      key: 'actions',
      header: t('common.actions'),
      align: 'right',
      cell: (h) => {
        const i = rows.indexOf(h)
        return (
          <div className="flex justify-end gap-1">
            <IconButton icon={faArrowUp} label={t('contents.highlights.moveUp')} disabled={busy || i === 0} onClick={() => move(h, -1)} />
            <IconButton icon={faArrowDown} label={t('contents.highlights.moveDown')} disabled={busy || i === rows.length - 1} onClick={() => move(h, 1)} />
            <IconButton icon={faPen} label={t('common:actions.edit')} onClick={() => form.open(h)} />
            <IconButton icon={faTrashCan} label={t('common:actions.delete')} onClick={() => removing.open(h)} className="hover:bg-red-50 hover:text-red-600" />
          </div>
        )
      },
    })

  return (
    <Card>
      <CardHeader
        title={t('contents.highlights.title')}
        subtitle={t('contents.highlights.subtitle')}
        action={
          editable && (
            <Button size="sm" icon={faPlus} onClick={() => form.open('new')}>
              {t('contents.highlights.new')}
            </Button>
          )
        }
      />
      <div className="mt-4">
        <DataTable rows={query.data} columns={columns} rowKey={(h) => h.id} loading={query.isPending} pageSize={0} fetching={query.isFetching && !query.isPending} empty={<EmptyState icon={faImage} title={t('contents.highlights.empty')} />} />
      </div>

      <AdminModal open={form.isOpen} onClose={form.close} title={form.value === 'new' ? t('contents.highlights.new') : t('contents.highlights.editTitle')} size="lg">
        {form.value && <HighlightForm key={form.value === 'new' ? 'new' : form.value.id} initial={form.value === 'new' ? undefined : form.value} onDone={form.close} />}
      </AdminModal>

      <AdminConfirm
        open={removing.isOpen}
        onClose={removing.close}
        onConfirm={() => removing.value && remove.mutate(removing.value.id)}
        title={t('contents.highlights.deleteTitle')}
        tone="danger"
        confirmLabel={t('common:actions.delete')}
        loading={remove.isPending}
      >
        <p className="text-sm text-navy-500">{t('categories.deleteBody', { name: removing.value ? pick(removing.value.title, lang) : '' })}</p>
      </AdminConfirm>
    </Card>
  )
}

const EMPTY: LocalizedText = { fr: '', en: '' }
const dateOnly = (iso?: string) => (iso ? iso.slice(0, 10) : '')

function HighlightForm({ initial, onDone }: { initial?: Highlight; onDone: () => void }) {
  const { t } = useTranslation('admin')
  const toast = useToast()
  const dataLang = useDataLang()
  const [lang, setLang] = useState<Language>(dataLang)
  const [title, setTitle] = useState<LocalizedText>(initial?.title ?? EMPTY)
  const [subtitle, setSubtitle] = useState<LocalizedText>(initial?.subtitle ?? EMPTY)
  const [linkType, setLinkType] = useState<HighlightLinkType>(initial?.linkType ?? 'establishment')
  const [target, setTarget] = useState<LinkTarget | undefined>(initial && initial.linkType !== 'url' && initial.linkId ? { id: initial.linkId, label: initial.link.label ?? initial.linkId } : undefined)
  const [url, setUrl] = useState(initial?.url ?? '')
  const [published, setPublished] = useState(initial?.published ?? false)
  const [startsAt, setStartsAt] = useState(dateOnly(initial?.startsAt))
  const [endsAt, setEndsAt] = useState(dateOnly(initial?.endsAt))
  // Image : aperçu courant, envoi à rattacher (`uploadId`), ou retrait explicite (null)
  const [image, setImage] = useState<{ url?: string; uploadId?: string | null }>({ url: initial?.imageUrl })
  const [uploading, setUploading] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  const save = useAdminMutation(saveHighlight, { success: t('contents.highlights.saved'), onSuccess: onDone })

  const missing = missingLangs(title)
  const hasSubtitle = subtitle.fr.trim() || subtitle.en.trim()
  const subtitleMissing = hasSubtitle ? missingLangs(subtitle) : []
  const urlValid = /^https?:\/\/\S+$/.test(url.trim())
  const linkValid = linkType === 'url' ? urlValid : Boolean(target)
  const datesValid = !startsAt || !endsAt || endsAt >= startsAt
  const valid = missing.length === 0 && subtitleMissing.length === 0 && linkValid && datesValid

  const pickFile = async (file: File | undefined) => {
    if (!file) return
    setUploading(true)
    try {
      const up = await uploadHighlightImage(file)
      if (USE_MOCKS) rememberMockUpload(up.uploadId, up.url)
      setImage({ url: up.url, uploadId: up.uploadId })
    } catch {
      toast.error(t('contents.highlights.uploadError'))
    } finally {
      setUploading(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  const submit = () => {
    if (!valid) return
    const input: HighlightInput = {
      id: initial?.id,
      title: { fr: title.fr.trim(), en: title.en.trim() },
      subtitle: hasSubtitle ? { fr: subtitle.fr.trim(), en: subtitle.en.trim() } : null,
      linkType,
      linkId: linkType === 'url' ? null : target?.id,
      url: linkType === 'url' ? url.trim() : null,
      published,
      startsAt: startsAt ? new Date(`${startsAt}T00:00:00`).toISOString() : null,
      endsAt: endsAt ? new Date(`${endsAt}T23:59:59`).toISOString() : null,
    }
    if (image.uploadId !== undefined) input.imageUploadId = image.uploadId
    save.mutate(input)
  }

  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault()
        submit()
      }}
    >
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-semibold text-navy-700">{t('contents.highlights.texts')}</p>
        <LangSwitch value={lang} onChange={setLang} missing={[...new Set([...missing, ...subtitleMissing])]} />
      </div>
      <TextField label={t('contents.highlights.fields.title', { lang: lang.toUpperCase() })} required value={title[lang]} onChange={(e) => setTitle({ ...title, [lang]: e.target.value })} />
      <TextField label={t('contents.highlights.fields.subtitle', { lang: lang.toUpperCase() })} value={subtitle[lang]} onChange={(e) => setSubtitle({ ...subtitle, [lang]: e.target.value })} />
      {(missing.length > 0 || subtitleMissing.length > 0) && (
        <p className="text-sm text-amber-700">{t('common.missingTranslationList', { langs: [...new Set([...missing, ...subtitleMissing])].map((l) => l.toUpperCase()).join(', ') })}</p>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)]">
        <SelectField
          label={t('contents.highlights.fields.linkType')}
          required
          value={linkType}
          onChange={(e) => {
            setLinkType(e.target.value as HighlightLinkType)
            setTarget(undefined)
          }}
          options={LINK_TYPES.map((k) => ({ value: k, label: t(`contents.highlights.linkTypes.${k}`) }))}
        />
        {linkType === 'url' ? (
          <TextField label={t('contents.highlights.fields.url')} required type="url" placeholder="https://" value={url} error={url && !urlValid ? t('contents.highlights.urlInvalid') : undefined} onChange={(e) => setUrl(e.target.value)} />
        ) : (
          <LinkTargetPicker type={linkType} value={target} onChange={setTarget} />
        )}
      </div>

      <Field label={t('contents.highlights.fields.image')} hint={t('contents.highlights.fields.imageHint')}>
        {(a11y) => (
          <div className="flex flex-wrap items-center gap-4">
            {image.url ? (
              <img src={image.url} alt="" className="h-20 w-32 rounded-xl bg-navy-50 object-cover ring-1 ring-navy-100" />
            ) : (
              <span className="grid h-20 w-32 place-items-center rounded-xl bg-navy-50 text-navy-300">
                <FontAwesomeIcon icon={faImage} />
              </span>
            )}
            <div className="flex flex-wrap gap-2">
              <input {...a11y} ref={fileRef} type="file" accept="image/*" className="sr-only" onChange={(e) => pickFile(e.target.files?.[0])} />
              <Button size="sm" variant="outline" loading={uploading} onClick={() => fileRef.current?.click()}>
                {image.url ? t('contents.highlights.replaceImage') : t('common:actions.upload')}
              </Button>
              {image.url && (
                <Button size="sm" variant="ghost" disabled={uploading} onClick={() => setImage({ url: undefined, uploadId: null })}>
                  {t('contents.highlights.removeImage')}
                </Button>
              )}
            </div>
          </div>
        )}
      </Field>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label={t('contents.highlights.fields.startsAt')}>{(a11y) => <input {...a11y} type="date" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} className={cn(inputClass, 'h-11')} />}</Field>
        <Field label={t('contents.highlights.fields.endsAt')} error={!datesValid ? t('contents.highlights.datesInvalid') : undefined}>
          {(a11y) => <input {...a11y} type="date" value={endsAt} min={startsAt || undefined} onChange={(e) => setEndsAt(e.target.value)} className={cn(inputClass, 'h-11')} />}
        </Field>
      </div>

      {!datesValid && <Alert tone="warning" title={t('contents.highlights.datesInvalid')} />}
      <Checkbox label={t('contents.highlights.fields.published')} description={t('contents.highlights.fields.publishedHint')} checked={published} onChange={(e) => setPublished(e.target.checked)} />

      <div className="flex flex-col-reverse gap-2 border-t border-navy-50 pt-4 sm:flex-row sm:justify-end">
        <Button variant="outline" onClick={onDone} disabled={save.isPending}>
          {t('common:actions.cancel')}
        </Button>
        <Button type="submit" loading={save.isPending} disabled={!valid || uploading}>
          {t('common:actions.save')}
        </Button>
      </div>
    </form>
  )
}
