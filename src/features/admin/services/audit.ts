import { fetchAll, fetchPage, type ListParams, type Paginated } from '@/lib/api'
import { inFilter, mockId, mockPage, mockResponse, USE_MOCKS } from '@/mocks/mock'
import { auditLogs } from '../mocks'
import type { Actor, AuditAction, AuditEntry, AuditObjectType } from '../types'

// Journal d'audit (CDC §16.6). En production, l'API trace elle-même chaque action sensible ;
// en démo, chaque service appelle `logAudit` après avoir modifié la base.

export async function fetchAuditLogs(): Promise<AuditEntry[]> {
  if (USE_MOCKS) return mockResponse([...auditLogs].sort((a, b) => b.at.localeCompare(a.at)), 250)
  return fetchAll<AuditEntry>('/admin/audit-logs')
}

/** Filtres du journal (comme l'API) : action(s), type d'objet, objet, auteur, période */
const filterAudit = (params: ListParams) =>
  auditLogs.filter(
    (e) =>
      inFilter(params.action, e.action) &&
      (!params.objectType || e.objectType === params.objectType) &&
      (!params.objectId || e.objectId === params.objectId) &&
      (!params.actorId || e.actorId === params.actorId) &&
      (!params.from || e.at >= String(params.from)) &&
      (!params.to || e.at <= String(params.to)),
  )

/** Une page du journal (tri fixe : date décroissante), recherche sur l'objet et le motif */
export async function fetchAuditLogsPage(params: ListParams): Promise<Paginated<AuditEntry>> {
  if (USE_MOCKS) return mockPage(filterAudit(params), params, { search: (e) => [e.objectLabel, e.actorName, e.reason], sorters: { at: (e) => e.at }, defaultSort: '-at' })
  return fetchPage<AuditEntry>('/admin/audit-logs', params)
}

/** Toutes les entrées correspondant aux filtres (export CSV) */
export async function fetchAuditLogsFiltered(params: ListParams): Promise<AuditEntry[]> {
  if (USE_MOCKS) return (await fetchAuditLogsPage({ ...params, page: 1, pageSize: 10_000 })).items
  return fetchAll<AuditEntry>('/admin/audit-logs', { ...params, page: undefined, pageSize: undefined })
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
