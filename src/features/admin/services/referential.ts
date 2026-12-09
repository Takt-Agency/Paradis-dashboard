import type { Highlight, HighlightLinkType, Language, LocalizedText, NotificationCategory, NotificationTemplate } from '@/domain/types'
import { api, fetchPage, type Paginated } from '@/lib/api'
import { establishments, events, listings } from '@/mocks/db'
import { mockError, mockId, mockResponse, USE_MOCKS } from '@/mocks/mock'
import { highlights, NOTIFICATION_CATEGORIES, notificationDefaults, notificationTemplates, SAMPLE_VARS } from '@/mocks/platform'
import { normalizeText } from '@/lib/text'
import { categories, contents, places, type Category, type ContentPage, type Place } from '../demo/referential'
import type { Actor } from '../types'
import { logAudit } from './audit'

// Référentiels : catégories, lieux / destinations, contenus, mises en avant, modèles de notifications (CDC §6, §16, §18)

/** Codes d'erreur de l'API → codes connus des écrans (admin:errors.*) */
async function mapErrors<T>(promise: Promise<T>, codes: Record<string, string>): Promise<T> {
  try {
    return await promise
  } catch (error) {
    const code = (error as { code?: string }).code
    if (code && codes[code]) (error as { code?: string }).code = codes[code]
    throw error
  }
}

/* ---------- Catégories ---------- */

export type CategoryWithUsage = Category & { usage: number }

/** Nombre d'offres rattachées à une catégorie (la suppression est interdite si > 0) */
function categoryUsage(c: Pick<Category, 'type' | 'key'>) {
  if (c.type === 'establishment') return establishments.filter((e) => e.category === c.key).length
  if (c.type === 'event') return events.filter((e) => e.category === c.key).length
  return listings.filter((l) => l.type === c.key).length
}

export async function fetchCategories(): Promise<CategoryWithUsage[]> {
  if (USE_MOCKS) return mockResponse(categories.map((c) => ({ ...c, usage: categoryUsage(c) })), 200)
  const { data } = await api.get<CategoryWithUsage[]>('/admin/categories')
  return data
}

export type CategoryInput = Omit<Category, 'id'> & { id?: string }

export async function saveCategory(input: CategoryInput, actor: Actor): Promise<Category> {
  if (USE_MOCKS) {
    const duplicate = categories.some((c) => c.type === input.type && c.key === input.key && c.id !== input.id)
    if (duplicate) return mockError('categoryKeyTaken')
    let category = input.id ? categories.find((c) => c.id === input.id) : undefined
    if (input.id && !category) return mockError('notFound')
    if (category) Object.assign(category, input)
    else {
      category = { ...input, id: mockId('cat') }
      categories.push(category)
    }
    logAudit(actor, input.id ? 'categoryUpdate' : 'categoryCreate', { type: 'category', id: category.id, label: category.label.fr })
    return mockResponse(category)
  }
  const { id, ...body } = input
  const { data } = await mapErrors(
    id ? api.patch<Category>(`/admin/categories/${id}`, body) : api.post<Category>('/admin/categories', body),
    { conflict: 'categoryKeyTaken', inUse: 'categoryInUse' },
  )
  return data
}

export async function deleteCategory(id: string, actor: Actor) {
  if (USE_MOCKS) {
    const i = categories.findIndex((c) => c.id === id)
    if (i < 0) return mockError('notFound')
    if (categoryUsage(categories[i]) > 0) return mockError('categoryInUse')
    const [removed] = categories.splice(i, 1)
    logAudit(actor, 'categoryDelete', { type: 'category', id, label: removed.label.fr })
    return mockResponse(null)
  }
  await mapErrors(api.delete(`/admin/categories/${id}`), { inUse: 'categoryInUse' })
}

/* ---------- Lieux / destinations ---------- */

/** Type de lieu : ville, région ou site touristique (`type` côté API) */
export type PlaceKind = 'city' | 'region' | 'site'
export const PLACE_KINDS: PlaceKind[] = ['city', 'region', 'site']

export type PlaceRow = Omit<Place, 'kind'> & { kind: PlaceKind }
export type PlaceWithUsage = PlaceRow & { usage: number }

/** Offres situées dans ce lieu (établissements, événements, biens) */
function placeUsage(p: Pick<Place, 'name'>) {
  const n = normalizeText(p.name)
  return [...establishments, ...events, ...listings].filter((o) => normalizeText(o.city) === n).length
}

type ApiPlace = { id: string; name: string; department: string; type?: PlaceKind; description?: LocalizedText; featured: boolean; active: boolean; usage: number }
const fromApiPlace = (p: ApiPlace): PlaceWithUsage => ({
  id: p.id,
  name: p.name,
  department: p.department,
  kind: p.type ?? 'city',
  featured: p.featured,
  description: p.description ?? { fr: '', en: '' },
  usage: p.usage,
})

export async function fetchPlaces(): Promise<PlaceWithUsage[]> {
  if (USE_MOCKS) return mockResponse(places.map((p) => ({ ...p, usage: placeUsage(p) })), 200)
  const { data } = await api.get<ApiPlace[]>('/admin/places')
  return data.map(fromApiPlace)
}

export type PlaceInput = Omit<PlaceRow, 'id'> & { id?: string }

export async function savePlace(input: PlaceInput, actor: Actor): Promise<PlaceRow> {
  if (USE_MOCKS) {
    let place = input.id ? places.find((p) => p.id === input.id) : undefined
    if (input.id && !place) return mockError('notFound')
    if (place) Object.assign(place, input)
    else {
      place = { ...input, id: mockId('pl') } as Place
      places.push(place)
    }
    logAudit(actor, input.id ? 'placeUpdate' : 'placeCreate', { type: 'place', id: place.id, label: place.name })
    return mockResponse(place as PlaceRow)
  }
  const body = { name: input.name, department: input.department, type: input.kind, description: input.description, featured: input.featured }
  const { data } = await mapErrors(
    input.id ? api.patch<ApiPlace>(`/admin/places/${input.id}`, body) : api.post<ApiPlace>('/admin/places', body),
    { inUse: 'placeInUse' },
  )
  return fromApiPlace(data)
}

export async function deletePlace(id: string, actor: Actor) {
  if (USE_MOCKS) {
    const i = places.findIndex((p) => p.id === id)
    if (i < 0) return mockError('notFound')
    if (placeUsage(places[i]) > 0) return mockError('placeInUse')
    const [removed] = places.splice(i, 1)
    logAudit(actor, 'placeDelete', { type: 'place', id, label: removed.name })
    return mockResponse(null)
  }
  await mapErrors(api.delete(`/admin/places/${id}`), { inUse: 'placeInUse' })
}

/* ---------- Contenus ---------- */

export async function fetchContents(): Promise<ContentPage[]> {
  if (USE_MOCKS) return mockResponse(contents, 200)
  const { data } = await api.get<{ id: string; key: string; title: ContentPage['title']; body: ContentPage['body']; updatedAt: string }[]>('/admin/pages')
  return data.map((p) => ({ id: p.key, slug: p.key, title: p.title, body: p.body, published: true, updatedAt: p.updatedAt }))
}

export async function saveContent(input: Omit<ContentPage, 'updatedAt'>, actor: Actor): Promise<ContentPage> {
  if (USE_MOCKS) {
    const page = contents.find((c) => c.id === input.id)
    if (!page) return mockError('notFound')
    Object.assign(page, structuredClone(input), { updatedAt: new Date().toISOString() })
    logAudit(actor, 'contentUpdate', { type: 'content', id: page.id, label: page.title.fr })
    return mockResponse(page)
  }
  const { data } = await api.put<{ key: string; title: ContentPage['title']; body: ContentPage['body']; updatedAt: string }>(`/admin/pages/${input.id}`, {
    title: input.title,
    body: input.body,
  })
  return { id: data.key, slug: data.key, title: data.title, body: data.body, published: input.published, updatedAt: data.updatedAt }
}

/* ---------- Mises en avant de la page d'accueil ---------- */

export type HighlightInput = {
  id?: string
  title: LocalizedText
  subtitle?: LocalizedText | null
  linkType: HighlightLinkType
  linkId?: string | null
  url?: string | null
  /** Envoi contrôlé par l'API (POST /uploads) à rattacher ; null retire l'image */
  imageUploadId?: string | null
  published: boolean
  startsAt?: string | null
  endsAt?: string | null
}

/** Libellé et slug de la cible d'un lien (démo) */
function mockLinkTarget(type: HighlightLinkType, id?: string | null): Highlight['link'] {
  if (type === 'establishment') {
    const e = establishments.find((x) => x.id === id)
    return { type, id: id ?? undefined, label: e?.name, slug: e?.id }
  }
  if (type === 'event') {
    const e = events.find((x) => x.id === id)
    return { type, id: id ?? undefined, label: e?.title, slug: e?.id }
  }
  if (type === 'listing') {
    const l = listings.find((x) => x.id === id)
    return { type, id: id ?? undefined, label: l?.title, slug: l?.id }
  }
  return { type }
}

const sortedHighlights = () => [...highlights].sort((a, b) => a.position - b.position)

export async function fetchHighlights(): Promise<Highlight[]> {
  if (USE_MOCKS) return mockResponse(sortedHighlights(), 200)
  const { data } = await api.get<Highlight[]>('/admin/highlights')
  return data
}

/** Image envoyée avant l'enregistrement : identifiant à transmettre dans `imageUploadId` et aperçu */
export async function uploadHighlightImage(file: File): Promise<{ uploadId: string; url: string }> {
  if (USE_MOCKS) return mockResponse({ uploadId: mockId('up'), url: URL.createObjectURL(file) }, 400)
  const contentType = file.type || 'image/jpeg'
  const { data } = await api.post<{ uploadId: string; upload: { method: 'PUT'; url: string } }>('/uploads', { purpose: 'media', fileName: file.name, contentType, size: file.size })
  const put = await fetch(data.upload.url, { method: 'PUT', headers: { 'Content-Type': contentType }, body: file })
  if (!put.ok) throw Object.assign(new Error('uploadFailed'), { code: 'uploadRejected' })
  const { data: checked } = await api.post<{ uploadId: string; url: string }>(`/uploads/${data.uploadId}/complete`)
  return { uploadId: checked.uploadId, url: checked.url }
}

/** Aperçus des images envoyées en démo (uploadId → URL locale) */
const mockUploadUrls = new Map<string, string>()
export const rememberMockUpload = (uploadId: string, url: string) => mockUploadUrls.set(uploadId, url)

export async function saveHighlight(input: HighlightInput, actor: Actor): Promise<Highlight> {
  const { id, imageUploadId, ...body } = input
  if (USE_MOCKS) {
    const isUrl = body.linkType === 'url'
    if (isUrl ? !body.url : !body.linkId) return mockError('validation')
    if (body.startsAt && body.endsAt && body.endsAt < body.startsAt) return mockError('validation')
    const now = new Date().toISOString()
    const data = {
      title: body.title,
      subtitle: body.subtitle ?? undefined,
      linkType: body.linkType,
      linkId: isUrl ? undefined : body.linkId ?? undefined,
      url: isUrl ? body.url ?? undefined : undefined,
      link: isUrl ? { type: 'url' as const, url: body.url ?? undefined } : mockLinkTarget(body.linkType, body.linkId),
      published: body.published,
      startsAt: body.startsAt ?? undefined,
      endsAt: body.endsAt ?? undefined,
      updatedAt: now,
    }
    let h = id ? highlights.find((x) => x.id === id) : undefined
    if (id && !h) return mockError('notFound')
    if (h) Object.assign(h, data)
    else {
      h = { id: mockId('hl'), position: highlights.length, ...data }
      highlights.push(h)
    }
    if (imageUploadId === null) h.imageUrl = undefined
    else if (imageUploadId) h.imageUrl = mockUploadUrls.get(imageUploadId) ?? h.imageUrl
    logAudit(actor, 'contentUpdate', { type: 'content', id: h.id, label: h.title.fr })
    return mockResponse(h)
  }
  const payload = { ...body, imageUploadId, linkId: body.linkType === 'url' ? null : body.linkId, url: body.linkType === 'url' ? body.url : null }
  const { data } = id ? await api.patch<Highlight>(`/admin/highlights/${id}`, payload) : await api.post<Highlight>('/admin/highlights', payload)
  return data
}

export async function deleteHighlight(id: string, actor: Actor) {
  if (USE_MOCKS) {
    const i = highlights.findIndex((h) => h.id === id)
    if (i < 0) return mockError('notFound')
    const [removed] = highlights.splice(i, 1)
    highlights.forEach((h) => h.position > removed.position && h.position--)
    logAudit(actor, 'contentUpdate', { type: 'content', id, label: removed.title.fr })
    return mockResponse(null)
  }
  await api.delete(`/admin/highlights/${id}`)
}

/** Nouvel ordre d'affichage : tous les identifiants, dans l'ordre */
export async function reorderHighlights(ids: string[], actor: Actor): Promise<Highlight[]> {
  if (USE_MOCKS) {
    ids.forEach((id, i) => {
      const h = highlights.find((x) => x.id === id)
      if (h) h.position = i
    })
    logAudit(actor, 'contentUpdate', { type: 'content', id: 'highlights', label: 'Ordre des mises en avant' })
    return mockResponse(sortedHighlights())
  }
  const { data } = await api.put<Highlight[]>('/admin/highlights/order', { ids })
  return data
}

export type LinkTarget = { id: string; label: string; subtitle?: string }

/** Recherche d'une cible de lien parmi les fiches existantes (8 premiers résultats) */
export async function searchLinkTargets(type: Exclude<HighlightLinkType, 'url'>, q: string): Promise<LinkTarget[]> {
  if (USE_MOCKS) {
    const n = normalizeText(q)
    const match = (...fields: string[]) => !n || fields.some((f) => normalizeText(f).includes(n))
    const rows: LinkTarget[] =
      type === 'establishment'
        ? establishments.filter((e) => match(e.name, e.city)).map((e) => ({ id: e.id, label: e.name, subtitle: e.city }))
        : type === 'event'
          ? events.filter((e) => match(e.title, e.city)).map((e) => ({ id: e.id, label: e.title, subtitle: e.city }))
          : listings.filter((l) => match(l.title, l.city)).map((l) => ({ id: l.id, label: l.title, subtitle: `${l.district}, ${l.city}` }))
    return mockResponse(rows.slice(0, 8), 150)
  }
  const params = { q: q.trim() || undefined, pageSize: 8 }
  if (type === 'establishment') {
    const page = await fetchPage<{ id: string; name: string; city: string }>('/admin/establishments', params)
    return page.items.map((e) => ({ id: e.id, label: e.name, subtitle: e.city }))
  }
  const page: Paginated<{ id: string; title: string; city?: string }> = await fetchPage(type === 'event' ? '/admin/events' : '/admin/listings', params)
  return page.items.map((e) => ({ id: e.id, label: e.title, subtitle: e.city }))
}

/* ---------- Modèles de notifications (e-mail et in-app) ---------- */

export type NotificationTemplatesResponse = { categories: NotificationCategory[]; items: NotificationTemplate[] }

export async function fetchNotificationTemplates(): Promise<NotificationTemplatesResponse> {
  if (USE_MOCKS) return mockResponse({ categories: NOTIFICATION_CATEGORIES, items: notificationTemplates }, 200)
  const { data } = await api.get<NotificationTemplatesResponse>('/admin/notification-templates')
  return data
}

export type NotificationTemplateDraft = Partial<Pick<NotificationTemplate, 'subject' | 'body' | 'notifTitle' | 'notifBody'>>
export type NotificationTemplateInput = NotificationTemplateDraft & { emailEnabled?: boolean }

const textsOf = (t: NotificationTemplate) => JSON.stringify([t.subject, t.body, t.notifTitle, t.notifBody])

export async function saveNotificationTemplate({ key, ...input }: { key: string } & NotificationTemplateInput, actor: Actor): Promise<NotificationTemplate> {
  if (USE_MOCKS) {
    const tpl = notificationTemplates.find((t) => t.key === key)
    const base = notificationDefaults.find((t) => t.key === key)
    if (!tpl || !base) return mockError('notFound')
    if ((input.subject || input.body) && !tpl.hasEmail) return mockError('validation')
    if ((input.notifTitle || input.notifBody) && !tpl.hasNotif) return mockError('validation')
    Object.assign(tpl, structuredClone(input))
    tpl.customized = textsOf(tpl) !== textsOf(base)
    logAudit(actor, 'emailTemplateUpdate', { type: 'emailTemplate', id: key, label: key })
    return mockResponse(tpl)
  }
  const { data } = await api.put<NotificationTemplate>(`/admin/notification-templates/${key}`, input)
  return data
}

/** Retour au modèle par défaut du code */
export async function resetNotificationTemplate(key: string, actor: Actor): Promise<NotificationTemplate> {
  if (USE_MOCKS) {
    const i = notificationTemplates.findIndex((t) => t.key === key)
    const base = notificationDefaults.find((t) => t.key === key)
    if (i < 0 || !base) return mockError('notFound')
    notificationTemplates[i] = structuredClone(base)
    logAudit(actor, 'emailTemplateUpdate', { type: 'emailTemplate', id: key, label: key })
    return mockResponse(notificationTemplates[i])
  }
  const { data } = await api.post<NotificationTemplate>(`/admin/notification-templates/${key}/reset`)
  return data
}

export type NotificationPreview = { subject: string | null; body: string | null; notifTitle: string | null; notifBody: string | null; vars: Record<string, string | number> }

/** Remplace les variables {{nom}} par leur valeur (variable inconnue laissée telle quelle) */
export const fillVars = (text: string, vars: Record<string, string | number>) =>
  text.replace(/\{\{\s*(\w+)\s*\}\}/g, (match, name: string) => (name in vars ? String(vars[name]) : match))

/** Rendu du modèle (ou du brouillon en cours d'édition) avec des valeurs d'exemple */
export async function previewNotificationTemplate(key: string, lang: Language, draft?: NotificationTemplateDraft): Promise<NotificationPreview> {
  if (USE_MOCKS) {
    const tpl = notificationTemplates.find((t) => t.key === key)
    if (!tpl) return mockError('notFound')
    const render = (d: LocalizedText | undefined, current: LocalizedText | undefined) => {
      const text = (d ?? current)?.[lang]
      return text === undefined ? null : fillVars(text, SAMPLE_VARS)
    }
    return mockResponse(
      {
        subject: render(draft?.subject, tpl.subject),
        body: render(draft?.body, tpl.body),
        notifTitle: render(draft?.notifTitle, tpl.notifTitle),
        notifBody: render(draft?.notifBody, tpl.notifBody),
        vars: SAMPLE_VARS,
      },
      120,
    )
  }
  const { data } = await api.post<NotificationPreview>(`/admin/notification-templates/${key}/preview`, { lang, draft })
  return data
}
