import { api } from '@/lib/api'
import { establishments, events, listings } from '@/mocks/db'
import { mockError, mockId, mockResponse, USE_MOCKS } from '@/mocks/mock'
import { normalizeText } from '@/lib/text'
import { categories, contents, emailTemplates, places, type Category, type ContentPage, type EmailTemplate, type Place } from '../demo/referential'
import type { Actor } from '../types'
import { logAudit } from './audit'

// Référentiels : catégories, lieux / destinations, contenus, modèles d'emails (CDC §16, §18)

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

export type PlaceWithUsage = Place & { usage: number }

/** Offres situées dans ce lieu (établissements, événements, biens) */
function placeUsage(p: Pick<Place, 'name'>) {
  const n = normalizeText(p.name)
  return [...establishments, ...events, ...listings].filter((o) => normalizeText(o.city) === n).length
}

export async function fetchPlaces(): Promise<PlaceWithUsage[]> {
  if (USE_MOCKS) return mockResponse(places.map((p) => ({ ...p, usage: placeUsage(p) })), 200)
  // L'API ne stocke pas encore type (ville / site), mise en avant et description : valeurs neutres
  const { data } = await api.get<(Omit<PlaceWithUsage, 'kind' | 'featured' | 'description'> & { active: boolean })[]>('/admin/places')
  return data.map((p) => ({ kind: 'city', featured: false, description: { fr: '', en: '' }, ...p }))
}

export type PlaceInput = Omit<Place, 'id'> & { id?: string }

export async function savePlace(input: PlaceInput, actor: Actor): Promise<Place> {
  if (USE_MOCKS) {
    let place = input.id ? places.find((p) => p.id === input.id) : undefined
    if (input.id && !place) return mockError('notFound')
    if (place) Object.assign(place, input)
    else {
      place = { ...input, id: mockId('pl') }
      places.push(place)
    }
    logAudit(actor, input.id ? 'placeUpdate' : 'placeCreate', { type: 'place', id: place.id, label: place.name })
    return mockResponse(place)
  }
  const body = { name: input.name, department: input.department }
  const { data } = await mapErrors(
    input.id ? api.patch<Place>(`/admin/places/${input.id}`, body) : api.post<Place>('/admin/places', body),
    { inUse: 'placeInUse' },
  )
  return { ...input, ...data }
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

/* ---------- Modèles d'emails ---------- */

type ApiTemplate = { id: string; key: string; subject: EmailTemplate['subject']; body: EmailTemplate['body']; updatedAt: string }

/** Variables {{nom}} présentes dans le modèle */
const variablesOf = (t: ApiTemplate) => [
  ...new Set([t.subject.fr, t.subject.en, t.body.fr, t.body.en].flatMap((s) => [...s.matchAll(/\{\{\s*(\w+)\s*\}\}/g)].map((m) => m[1]))),
]

const toTemplate = (t: ApiTemplate): EmailTemplate => ({
  id: t.key,
  key: t.key,
  recipient: 'client',
  subject: t.subject,
  body: t.body,
  variables: variablesOf(t),
  active: true,
  updatedAt: t.updatedAt,
})

export async function fetchEmailTemplates(): Promise<EmailTemplate[]> {
  if (USE_MOCKS) return mockResponse(emailTemplates, 200)
  const { data } = await api.get<ApiTemplate[]>('/admin/email-templates')
  return data.map(toTemplate)
}

export async function saveEmailTemplate(input: Pick<EmailTemplate, 'id' | 'subject' | 'body' | 'active'>, actor: Actor): Promise<EmailTemplate> {
  if (USE_MOCKS) {
    const tpl = emailTemplates.find((e) => e.id === input.id)
    if (!tpl) return mockError('notFound')
    Object.assign(tpl, structuredClone(input), { updatedAt: new Date().toISOString() })
    logAudit(actor, 'emailTemplateUpdate', { type: 'emailTemplate', id: tpl.id, label: tpl.key })
    return mockResponse(tpl)
  }
  const { data } = await api.put<ApiTemplate>(`/admin/email-templates/${input.id}`, { subject: input.subject, body: input.body })
  return toTemplate(data)
}
