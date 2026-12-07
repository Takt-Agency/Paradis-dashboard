import { api } from '@/lib/api'
import { mockId, mockResponse, USE_MOCKS } from '@/mocks/mock'
import { auditLogs } from '../mocks'
import type { Actor, AuditAction, AuditEntry, AuditObjectType } from '../types'

// Journal d'audit (CDC §16.6). En production, l'API trace elle-même chaque action sensible ;
// en démo, chaque service appelle `logAudit` après avoir modifié la base.

export async function fetchAuditLogs(): Promise<AuditEntry[]> {
  if (USE_MOCKS) return mockResponse([...auditLogs].sort((a, b) => b.at.localeCompare(a.at)), 250)
  const { data } = await api.get<AuditEntry[]>('/audit-logs')
  return data
}

/** Ajoute une entrée au journal de démo (sans effet hors démo : l'API journalise côté serveur) */
export function logAudit(
  actor: Actor,
  action: AuditAction,
  object: { type: AuditObjectType; id: string; label: string },
  reason?: string,
) {
  if (!USE_MOCKS) return
  auditLogs.push({
    id: mockId('au'),
    at: new Date().toISOString(),
    actorId: actor.id,
    actorName: actor.name,
    action,
    objectType: object.type,
    objectId: object.id,
    objectLabel: object.label,
    reason: reason?.trim() || undefined,
  })
}

/** Entrées du journal relatives à un objet (fiches de détail) */
export function auditFor(objectId: string) {
  return [...auditLogs].filter((e) => e.objectId === objectId).sort((a, b) => b.at.localeCompare(a.at))
}
