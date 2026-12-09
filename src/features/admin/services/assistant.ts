import { api, fetchAll } from '@/lib/api'
import { mockError, mockId, mockResponse, USE_MOCKS } from '@/mocks/mock'
import {
  assistantSettings,
  conversations,
  knowledgeArticles,
  topQuestions,
  unansweredQuestions,
  type AssistantSettings,
  type Conversation,
  type KnowledgeArticle,
  type UnansweredQuestion,
} from '../demo/assistant'
import { dailyStats, type DailyStat } from '../mocks'
import type { Actor, Localized } from '../types'
import { logAudit } from './audit'
import { DEFAULT_API_SETTINGS, type Settings } from './settings'

// Assistant IA et messagerie (CDC §14, §16) : conversations, base de connaissances, paramètres, indicateurs

export async function fetchConversations(): Promise<Conversation[]> {
  if (USE_MOCKS) return mockResponse([...conversations].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)), 250)
  return fetchAll<Conversation>('/admin/assistant/conversations')
}

/** Un agent reprend une conversation transférée */
export async function takeOverConversation(id: string, actor: Actor): Promise<Conversation> {
  if (USE_MOCKS) {
    const c = conversations.find((x) => x.id === id)
    if (!c) return mockError('notFound')
    c.status = 'agentHandling'
    c.transferred = true
    c.agentName = actor.name
    c.updatedAt = new Date().toISOString()
    logAudit(actor, 'assistantTakeover', { type: 'conversation', id, label: c.visitorName })
    return mockResponse(c)
  }
  const { data } = await api.post<Conversation>(`/admin/assistant/conversations/${id}/take-over`)
  return data
}

export async function replyConversation({ id, body }: { id: string; body: string }, actor: Actor): Promise<Conversation> {
  if (USE_MOCKS) {
    const c = conversations.find((x) => x.id === id)
    if (!c) return mockError('notFound')
    const at = new Date().toISOString()
    c.messages.push({ id: mockId('cm'), from: 'agent', authorName: actor.name, body: body.trim(), at })
    c.status = 'agentHandling'
    c.agentName ??= actor.name
    c.updatedAt = at
    logAudit(actor, 'assistantReply', { type: 'conversation', id, label: c.visitorName })
    return mockResponse(c)
  }
  const { data } = await api.post<Conversation>(`/admin/assistant/conversations/${id}/messages`, { body })
  return data
}

export async function closeConversation(id: string, actor: Actor): Promise<Conversation> {
  if (USE_MOCKS) {
    const c = conversations.find((x) => x.id === id)
    if (!c) return mockError('notFound')
    c.status = 'closed'
    c.updatedAt = new Date().toISOString()
    logAudit(actor, 'assistantClose', { type: 'conversation', id, label: c.visitorName })
    return mockResponse(c)
  }
  const { data } = await api.post<Conversation>(`/admin/assistant/conversations/${id}/close`)
  return data
}

/* ---------- Questions sans réponse et base de connaissances ---------- */

export async function fetchUnanswered(): Promise<UnansweredQuestion[]> {
  if (USE_MOCKS) return mockResponse([...unansweredQuestions].sort((a, b) => b.occurrences - a.occurrences), 200)
  // Questions encore ouvertes, les plus fréquentes d'abord
  const rows = await fetchAll<UnansweredQuestion & { resolved?: boolean }>('/admin/assistant/unanswered')
  return rows.filter((q) => !q.resolved).sort((a, b) => b.occurrences - a.occurrences)
}

export async function fetchKnowledge(): Promise<KnowledgeArticle[]> {
  if (USE_MOCKS) return mockResponse([...knowledgeArticles].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)), 200)
  return fetchAll<KnowledgeArticle>('/admin/assistant/knowledge')
}

export type KnowledgeInput = Omit<KnowledgeArticle, 'id' | 'updatedAt'> & { id?: string; /** Question sans réponse traitée par cet article */ fromQuestionId?: string }

export async function saveKnowledge({ fromQuestionId, ...input }: KnowledgeInput, actor: Actor): Promise<KnowledgeArticle> {
  if (USE_MOCKS) {
    const updatedAt = new Date().toISOString()
    let article = input.id ? knowledgeArticles.find((a) => a.id === input.id) : undefined
    if (input.id && !article) return mockError('notFound')
    if (article) Object.assign(article, input, { updatedAt })
    else {
      article = { ...input, id: mockId('kb'), updatedAt }
      knowledgeArticles.push(article)
    }
    if (fromQuestionId) {
      const i = unansweredQuestions.findIndex((q) => q.id === fromQuestionId)
      if (i >= 0) unansweredQuestions.splice(i, 1)
    }
    logAudit(actor, input.id ? 'knowledgeUpdate' : 'knowledgeCreate', { type: 'knowledge', id: article.id, label: article.question.fr || article.question.en })
    return mockResponse(article)
  }
  const { data } = input.id
    ? await api.patch<KnowledgeArticle>(`/admin/assistant/knowledge/${input.id}`, { category: input.category, question: input.question, answer: input.answer, published: input.published })
    : await api.post<KnowledgeArticle>('/admin/assistant/knowledge', { category: input.category, question: input.question, answer: input.answer, published: input.published, fromQuestionId })
  return data
}

export async function deleteKnowledge(id: string, actor: Actor) {
  if (USE_MOCKS) {
    const i = knowledgeArticles.findIndex((a) => a.id === id)
    if (i < 0) return mockError('notFound')
    const [removed] = knowledgeArticles.splice(i, 1)
    logAudit(actor, 'knowledgeDelete', { type: 'knowledge', id, label: removed.question.fr || removed.question.en })
    return mockResponse(null)
  }
  await api.delete(`/admin/assistant/knowledge/${id}`)
}

/* ---------- Paramètres ---------- */

/** Horaires du support (groupe `support` des paramètres), transmis en lecture seule avec les réglages de l'assistant */
export type SupportHours = Settings['support']
export type AssistantSettingsResponse = AssistantSettings & { support?: SupportHours }

export async function fetchAssistantSettings(): Promise<AssistantSettingsResponse> {
  if (USE_MOCKS) return mockResponse({ ...assistantSettings, support: DEFAULT_API_SETTINGS.support }, 200)
  const { data } = await api.get<AssistantSettingsResponse>('/admin/assistant/settings')
  return data
}

export async function saveAssistantSettings({ support: _support, ...values }: AssistantSettingsResponse, actor: Actor): Promise<AssistantSettings> {
  if (USE_MOCKS) {
    Object.assign(assistantSettings, structuredClone(values))
    logAudit(actor, 'assistantSettings', { type: 'settings', id: 'assistant', label: 'Assistant IA' })
    return mockResponse(assistantSettings)
  }
  // Les horaires du support se modifient dans « Paramètres » : ils ne sont pas renvoyés ici
  const { data } = await api.put<AssistantSettings>('/admin/assistant/settings', values)
  return data
}

/* ---------- Indicateurs (30 jours vs 30 jours précédents) ---------- */

type Totals = { conversations: number; aiResolved: number; transfers: number; satisfaction: number }
export type AssistantInsights = {
  current: Totals
  previous: Totals
  /** Taux de résolution sans agent (0–1) */
  resolutionRate: number
  previousResolutionRate: number
  topQuestions: { question: Localized; count: number }[]
}

function totals(days: DailyStat[]): Totals {
  const sum = (k: keyof DailyStat) => days.reduce((acc, d) => acc + (d[k] as number), 0)
  const count = sum('satisfactionCount')
  return { conversations: sum('conversations'), aiResolved: sum('aiResolved'), transfers: sum('transfers'), satisfaction: count ? sum('satisfactionSum') / count : 0 }
}

export async function fetchAssistantInsights(): Promise<AssistantInsights> {
  if (USE_MOCKS) {
    const current = totals(dailyStats.slice(-30))
    const previous = totals(dailyStats.slice(-60, -30))
    const rate = (x: Totals) => (x.conversations ? x.aiResolved / x.conversations : 0)
    return mockResponse({ current, previous, resolutionRate: rate(current), previousResolutionRate: rate(previous), topQuestions }, 250)
  }
  const { data } = await api.get<AssistantInsights>('/admin/assistant/insights')
  return data
}
