import { api } from '@/lib/api'
import { downloadFile } from '@/lib/download'
import { claims, establishments, events, leases, listings, payouts, rents, users } from '@/mocks/db'
import { mockResponse, USE_MOCKS } from '@/mocks/mock'
import { dailyStats, type DailyStat } from '../mocks'
import type { StatsPeriod } from '../types'
import { downloadCsv } from '../utils/csv'

// Indicateurs du tableau de bord (CDC §16.1) : période choisie comparée à la période précédente

/** Valeur sur la période et sur la période précédente (même durée) */
/** trend : valeurs successives sur la période (mini-courbe), regroupées en 12 points au plus */
export type Metric = { value: number; previous: number; trend?: number[] }

export type QueueItem = { id: string; label: string; sub: string; at?: string }

export type SeriesPoint = { date: string; bookings: number; collected: number }

/** Période du tableau de bord : un préréglage, ou une plage personnalisée (≤ 400 jours côté API) */
export type StatsQuery = { period: StatsPeriod } | { period: 'custom'; from: string; to: string }

export type AdminStats = {
  period: StatsPeriod | 'custom'
  from: string
  to: string
  /** Plage effectivement couverte (jours calendaires) */
  range?: { from: string; to: string; days: number }
  catalog: {
    users: number
    /** Nombre cumulé d'inscrits sur la période (mini-courbe) */
    usersTrend?: number[]
    partnersActive: number
    partnersPending: number
    partnersBlocked: number
    establishments: number
    events: number
    listings: number
  }
  activity: {
    bookings: Metric
    modifications: Metric
    cancellationsClient: Metric
    cancellationsPartner: Metric
    cancellationsAdmin: Metric
    ticketsSold: Metric
  }
  finance: {
    collected: Metric
    payouts: Metric
    refunds: Metric
    serviceFees: Metric
    pendingApproval: { count: number; amount: number }
  }
  reliability: { penalties: Metric; blockedPartners: number; atThreshold: number }
  support: { openClaims: number; avgFirstResponseHours: Metric; overdue48h: Metric }
  assistant: { conversations: Metric; aiResolutionRate: Metric; transfers: Metric; satisfaction: Metric }
  agency: { rentsCollected: Metric; unpaidCount: number; unpaidAmount: number; leasesToSign: number }
  queue: { partners: QueueItem[]; establishments: QueueItem[]; events: QueueItem[]; listings: QueueItem[] }
  /** Évolution : par jour (≤ 90 j) ou par mois (12 mois) */
  series: SeriesPoint[]
  granularity: 'day' | 'month'
}

/** Nombre de jours couverts par la période */
export const PERIOD_DAYS: Record<StatsPeriod, number> = { today: 1, '7d': 7, '30d': 30, '90d': 90, '12m': 365 }

/** Variation relative (undefined si pas de base de comparaison) */
export const deltaOf = (m: Metric) => (m.previous ? (m.value - m.previous) / m.previous : undefined)

type NumKey = { [K in keyof DailyStat]: DailyStat[K] extends number ? K : never }[keyof DailyStat]

const sum = (rows: DailyStat[], key: NumKey) => rows.reduce((acc, r) => acc + r[key], 0)

/** Regroupe les jours en 12 paquets au plus pour la mini-courbe */
function buckets(rows: DailyStat[], value: (chunk: DailyStat[]) => number, max = 12) {
  const size = Math.max(1, Math.ceil(rows.length / max))
  const out: number[] = []
  for (let i = 0; i < rows.length; i += size) out.push(value(rows.slice(i, i + size)))
  return out
}
const metric = (cur: DailyStat[], prev: DailyStat[], key: NumKey): Metric => ({
  value: sum(cur, key),
  previous: sum(prev, key),
  trend: buckets(cur, (chunk) => sum(chunk, key)),
})
const ratio = (cur: DailyStat[], prev: DailyStat[], num: NumKey, den: NumKey): Metric => ({
  value: sum(cur, den) ? sum(cur, num) / sum(cur, den) : 0,
  previous: sum(prev, den) ? sum(prev, num) / sum(prev, den) : 0,
  trend: buckets(cur, (chunk) => (sum(chunk, den) ? sum(chunk, num) / sum(chunk, den) : 0)),
})

/** Regroupement par mois d'une liste de jours */
function monthly(rows: DailyStat[]): SeriesPoint[] {
  const byMonth = new Map<string, SeriesPoint>()
  rows.forEach((r) => {
    const key = `${r.date.slice(0, 7)}-01`
    const p = byMonth.get(key) ?? { date: key, bookings: 0, collected: 0 }
    p.bookings += r.bookings
    p.collected += r.collected
    byMonth.set(key, p)
  })
  return [...byMonth.values()]
}

function buildSeries(period: StatsPeriod | 'custom', cur: DailyStat[] = []): { series: SeriesPoint[]; granularity: 'day' | 'month' } {
  if (period === 'custom') {
    // Plage personnalisée : par jour jusqu'à 90 jours, par mois au-delà (comme l'API)
    if (cur.length > 90) return { series: monthly(cur), granularity: 'month' }
    return { series: cur.map((r) => ({ date: r.date, bookings: r.bookings, collected: r.collected })), granularity: 'day' }
  }
  if (period === '12m') {
    const rows = dailyStats.slice(-365)
    const byMonth = new Map<string, SeriesPoint>()
    rows.forEach((r) => {
      const key = `${r.date.slice(0, 7)}-01`
      const p = byMonth.get(key) ?? { date: key, bookings: 0, collected: 0 }
      p.bookings += r.bookings
      p.collected += r.collected
      byMonth.set(key, p)
    })
    return { series: [...byMonth.values()], granularity: 'month' }
  }
  // « Aujourd'hui » : la semaine écoulée donne du contexte au graphique
  const days = Math.max(PERIOD_DAYS[period], 7)
  return { series: dailyStats.slice(-days).map((r) => ({ date: r.date, bookings: r.bookings, collected: r.collected })), granularity: 'day' }
}

/** Jours couverts par la requête : préréglage (fin = aujourd'hui) ou plage [from, to] bornée aux données de démo */
function windowOf(q: StatsQuery): { cur: DailyStat[]; prev: DailyStat[] } {
  if (q.period !== 'custom') {
    const days = PERIOD_DAYS[q.period]
    return { cur: dailyStats.slice(-days), prev: dailyStats.slice(-2 * days, -days) }
  }
  const start = dailyStats.findIndex((r) => r.date >= q.from)
  const endIdx = dailyStats.findLastIndex((r) => r.date <= q.to)
  if (start < 0 || endIdx < start) return { cur: dailyStats.slice(-1), prev: dailyStats.slice(-2, -1) }
  const cur = dailyStats.slice(start, endIdx + 1)
  return { cur, prev: dailyStats.slice(Math.max(0, start - cur.length), start) }
}

function computeStats(q: StatsQuery): AdminStats {
  const { cur, prev } = windowOf(q)
  const period = q.period
  const partners = users.filter((u) => u.roles.includes('partner'))
  const now = Date.now()
  const unpaid = rents.filter((r) => r.status === 'late' || (r.status === 'due' && new Date(r.dueDate).getTime() < now))
  const toApprove = payouts.filter((p) => p.requiresApproval && p.status === 'scheduled')

  return {
    period,
    from: cur[0].date,
    to: cur[cur.length - 1].date,
    range: { from: cur[0].date, to: cur[cur.length - 1].date, days: cur.length },
    catalog: {
      users: users.length,
      usersTrend: buckets(cur, (chunk) => users.filter((u) => u.createdAt.slice(0, 10) <= chunk[chunk.length - 1].date).length),
      partnersActive: partners.filter((p) => p.status === 'active').length,
      partnersPending: partners.filter((p) => p.status === 'pending').length,
      partnersBlocked: partners.filter((p) => p.status === 'blocked').length,
      establishments: establishments.length,
      events: events.length,
      listings: listings.length,
    },
    activity: {
      bookings: metric(cur, prev, 'bookings'),
      modifications: metric(cur, prev, 'modifications'),
      cancellationsClient: metric(cur, prev, 'cancellationsClient'),
      cancellationsPartner: metric(cur, prev, 'cancellationsPartner'),
      cancellationsAdmin: metric(cur, prev, 'cancellationsAdmin'),
      ticketsSold: metric(cur, prev, 'ticketsSold'),
    },
    finance: {
      collected: metric(cur, prev, 'collected'),
      payouts: metric(cur, prev, 'payouts'),
      refunds: metric(cur, prev, 'refunds'),
      serviceFees: metric(cur, prev, 'serviceFees'),
      pendingApproval: { count: toApprove.length, amount: toApprove.reduce((a, p) => a + p.net, 0) },
    },
    reliability: {
      penalties: metric(cur, prev, 'penalties'),
      blockedPartners: partners.filter((p) => p.status === 'blocked').length,
      atThreshold: partners.filter((p) => p.status !== 'blocked' && p.partner && p.partner.cancellationCount >= p.partner.cancellationTolerance).length,
    },
    support: {
      openClaims: claims.filter((c) => ['open', 'inProgress', 'waitingClient', 'forwarded'].includes(c.status)).length,
      avgFirstResponseHours: ratio(cur, prev, 'firstResponseHours', 'firstResponses'),
      overdue48h: metric(cur, prev, 'overdue48h'),
    },
    assistant: {
      conversations: metric(cur, prev, 'conversations'),
      aiResolutionRate: ratio(cur, prev, 'aiResolved', 'conversations'),
      transfers: metric(cur, prev, 'transfers'),
      satisfaction: ratio(cur, prev, 'satisfactionSum', 'satisfactionCount'),
    },
    agency: {
      rentsCollected: metric(cur, prev, 'rentsCollected'),
      unpaidCount: unpaid.length,
      unpaidAmount: unpaid.reduce((a, r) => a + r.amount, 0),
      leasesToSign: leases.filter((l) => l.signatureStatus === 'toSign' || l.signatureStatus === 'partiallySigned').length,
    },
    queue: {
      partners: partners
        .filter((p) => p.status === 'pending')
        .map((p) => ({ id: p.id, label: p.partner?.companyName ?? `${p.firstName} ${p.lastName}`, sub: p.email, at: p.createdAt })),
      establishments: establishments
        .filter((e) => e.status === 'pending')
        .map((e) => ({ id: e.id, label: e.name, sub: `${e.partnerName} · ${e.city}`, at: e.updatedAt })),
      events: events.filter((e) => e.status === 'pending').map((e) => ({ id: e.id, label: e.title, sub: `${e.organizerName} · ${e.city}` })),
      listings: listings.filter((l) => l.status === 'pending').map((l) => ({ id: l.id, label: l.title, sub: `${l.ownerName} · ${l.city}` })),
    },
    ...buildSeries(period, cur),
  }
}

/** Paramètres d'URL de l'API : `period=` ou `from&to` */
export const statsParams = (q: StatsQuery) => (q.period === 'custom' ? { from: q.from, to: q.to } : { period: q.period })

/** `from` ≤ `to`, toutes deux au format yyyy-MM-dd, et au plus 400 jours */
export function isValidRange(from: string, to: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to) || from > to) return false
  return (new Date(to).getTime() - new Date(from).getTime()) / 86_400_000 <= 400
}

export async function fetchAdminStats(q: StatsQuery): Promise<AdminStats> {
  if (USE_MOCKS) return mockResponse(computeStats(q), 300)
  const { data } = await api.get<AdminStats>('/admin/stats', { params: statsParams(q) })
  return data
}

/** Export Excel des indicateurs de la période (démo : CSV de l'évolution journalière) */
export async function exportAdminStats(q: StatsQuery): Promise<string> {
  if (USE_MOCKS) {
    const stats = computeStats(q)
    const name = `tableau-de-bord_${stats.from}_${stats.to}.csv`
    downloadCsv(name, ['date', 'bookings', 'collected'], stats.series.map((p) => [p.date, p.bookings, p.collected]))
    return mockResponse(name, 200)
  }
  return downloadFile('/admin/stats/export.xlsx', statsParams(q))
}
