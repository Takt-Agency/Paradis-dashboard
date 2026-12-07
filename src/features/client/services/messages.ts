import { api } from '@/lib/api'
import { mockId, mockResponse, USE_MOCKS } from '@/mocks/mock'
import { conversations, type Conversation } from '../mocks'

// Messagerie : assistant IA et conversations avec le support (CDC §13.5, §14). Démo locale.

function ensureAssistant(userId: string) {
  if (!conversations.some((c) => c.userId === userId && c.kind === 'assistant')) {
    const now = new Date().toISOString()
    conversations.push({
      id: mockId('conv'),
      userId,
      kind: 'assistant',
      updatedAt: now,
      messages: [{ id: mockId('cm'), author: 'assistant', bodyKey: 'messages.demo.welcome', at: now }],
    })
  }
}

export async function fetchConversations(userId: string): Promise<Conversation[]> {
  if (USE_MOCKS) {
    ensureAssistant(userId)
    return mockResponse(conversations.filter((c) => c.userId === userId).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)), 250)
  }
  const { data } = await api.get<Conversation[]>('/conversations')
  return data
}

export async function sendChatMessage(userId: string, conversationId: string, body: string): Promise<Conversation | undefined> {
  if (USE_MOCKS) {
    const conv = conversations.find((c) => c.id === conversationId && c.userId === userId)
    if (!conv) return mockResponse(undefined)
    const now = new Date().toISOString()
    conv.messages.push({ id: mockId('cm'), author: 'client', body: body.trim(), at: now })
    // Réponse de démonstration : l'assistant propose de passer la main, le support accuse réception
    conv.messages.push(
      conv.kind === 'assistant'
        ? { id: mockId('cm'), author: 'assistant', bodyKey: 'messages.demo.autoReply', at: new Date(Date.now() + 1000).toISOString(), handoff: true }
        : { id: mockId('cm'), author: 'support', authorName: 'Nadège Kpossou', bodyKey: 'messages.demo.supportAutoReply', at: new Date(Date.now() + 1000).toISOString() },
    )
    conv.updatedAt = now
    return mockResponse(conv, 900)
  }
  const { data } = await api.post<Conversation>(`/conversations/${conversationId}/messages`, { body })
  return data
}

/** « Parler à un agent » : ouvre (ou reprend) la conversation avec le support */
export async function requestAgent(userId: string): Promise<Conversation> {
  if (USE_MOCKS) {
    const now = new Date().toISOString()
    let conv = conversations.find((c) => c.userId === userId && c.kind === 'support')
    if (!conv) {
      conv = { id: mockId('conv'), userId, kind: 'support', updatedAt: now, messages: [] }
      conversations.push(conv)
    }
    conv.messages.push({ id: mockId('cm'), author: 'system', bodyKey: 'messages.demo.handoff', at: now })
    conv.updatedAt = now
    return mockResponse(conv, 400)
  }
  const { data } = await api.post<Conversation>('/conversations/handoff')
  return data
}
