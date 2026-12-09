import { addDays, differenceInCalendarDays, parseISO, subDays } from 'date-fns'
import type { Booking } from '@/domain/types'
import { RULES } from '@/domain/rules'
import { api } from '@/lib/api'
import { applications, bookings, claims, establishments, events, findUser, leases, rents } from '@/mocks/db'
import { mockFieldsError, mockResponse, USE_MOCKS } from '@/mocks/mock'
import { downloadCsv } from '../lib/csv'
import { dayKey } from '../lib/dates'
import { downloadApiFile } from '../lib/download'
import { PARTNER_PATHS } from '../nav'
import type { DateRange, PartnerStats, PeriodKey, StatsPeriod } from '../types'
import { bookedNights } from './availability'
import { partnerPayouts } from './finance'
import { effectiveRentStatus } from './rentals'

// Indicateurs du tableau de bord partenaire (CDC §15.1) : période préréglée ou plage personnalisée (≤ 400 jours)

export const PERIOD_DAYS: Record<PeriodKey, number> = { '7d': 7, '30d': 30, '90d': 90, '12m': 365 }

/** Plage la plus longue acceptée par `?from&to` */
export const MAX_RANGE_DAYS = 400

const ACTIVE: Booking['status'][] = ['confirmed', 'modified']
const OCCUPYING: Booking['status'][] = ['confirmed', 'modified', 'completed']
const OCCUPANCY_DAYS = 30

/** Plage par défaut d'une période personnalisée : le mois en cours */
export const currentMonthRange = (now = new Date()): DateRange => ({ from: `${dayKey(now).slice(0, 7)}-01`, to: dayKey(now) })

/** Paramètres de `GET /partner/stats` et de son export */
export const statsParams = (period: StatsPeriod, range: DateRange) => (period === 'custom' ? { from: range.from, to: range.to } : { period })

/** Plage de jours d'une période (préréglage : se termine aujourd'hui) */
export function periodRange(period: StatsPeriod, range: DateRange, now = new Date()): DateRange {
  if (period === 'custom') return range
  return { from: dayKey(subDays(now, PERIOD_DAYS[period] - 1)), to: dayKey(now) }
}

/** Validation locale d'une plage personnalisée : même règle que l'API (`to` ≥ `from`, ≤ 400 jours) */
export function rangeError(range: DateRange): 'required' | 'order' | 'tooLong' | undefined {
  if (!range.from || !range.to) return 'required'
  if (range.to < range.from) return 'order'
  if (differenceInCalendarDays(parseISO(range.to), parseISO(range.from)) + 1 > MAX_RANGE_DAYS) return 'tooLong'
  return undefined
}

export async function fetchPartnerStats(partnerId: string, period: StatsPeriod, range: DateRange = currentMonthRange()): Promise<PartnerStats> {
  const now = new Date()
  if (!USE_MOCKS) {
    const { data } = await api.get<PartnerStats>('/partner/stats', { params: statsParams(period, range) })
    return data
  }
  const err = period === 'custom' ? rangeError(range) : undefined
  if (err) return mockFieldsError('validation', { to: err })
  const effective = periodRange(period, range, now)
  const from = parseISO(effective.from)
  const to = addDays(parseISO(effective.to), 1)
  const inPeriod = (iso?: string) => Boolean(iso) && new Date(iso!) >= from && new Date(iso!) < to
  const user = findUser(partnerId)

  /* Hébergement */
  const myBookings = bookings.filter((b) => b.partnerId === partnerId)
  const periodBookings = myBookings.filter((b) => inPeriod(b.createdAt))
  const in7 = addDays(now, 7)
  const soon = (iso: string) => new Date(iso) >= now && new Date(iso) <= in7
  const movements = myBookings
    .filter((b) => ACTIVE.includes(b.status))
    .flatMap((b) => [
      ...(soon(b.checkIn) ? [{ kind: 'arrival' as const, at: b.checkIn }] : []),
      ...(soon(b.checkOut) ? [{ kind: 'departure' as const, at: b.checkOut }] : []),
    ].map((m) => ({ ...m, bookingId: b.id, reference: b.reference, clientName: b.clientName, establishmentName: b.establishmentName, guests: b.guests })))
    .toSorted((a, b) => a.at.localeCompare(b.at))

  const horizon = new Set(Array.from({ length: OCCUPANCY_DAYS }, (_, i) => dayKey(addDays(now, i))))
  const occupancy = establishments
    .filter((e) => e.partnerId === partnerId && e.status !== 'draft')
    .map((e) => {
      const nights = new Set(
        myBookings.filter((b) => b.establishmentId === e.id && OCCUPYING.includes(b.status)).flatMap((b) => bookedNights(b.checkIn, b.checkOut)).filter((d) => horizon.has(d)),
      )
      return { establishmentId: e.id, name: e.name, rate: nights.size / OCCUPANCY_DAYS }
    })

  /* Événements */
  const myEvents = events.filter((e) => e.organizerId === partnerId && ['published', 'pending', 'soldOut'].includes(e.status))
  const eventStats = myEvents.map((e) => ({
    eventId: e.id, title: e.title, startAt: e.startAt, status: e.status,
    sold: e.ticketTypes.reduce((s, tt) => s + tt.sold, 0), capacity: e.ticketTypes.reduce((s, tt) => s + tt.capacity, 0),
  }))

  /* Loyers */
  const myLeases = new Set(leases.filter((l) => l.landlordId === partnerId).map((l) => l.id))
  const myRents = rents.filter((r) => myLeases.has(r.leaseId))
  const late = myRents.filter((r) => effectiveRentStatus(r, now) === 'late')

  /* Revenus */
  const myPayouts = partnerPayouts(partnerId)
  const donePeriod = myPayouts.filter((p) => p.status === 'done' && inPeriod(p.executedAt ?? p.scheduledAt))
  const next = myPayouts.filter((p) => p.status === 'scheduled' && new Date(p.scheduledAt) >= subDays(now, 1)).toSorted((a, b) => a.scheduledAt.localeCompare(b.scheduledAt))[0]
  const revenueByMonth = Array.from({ length: 12 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - 11 + i, 1)
    const month = dayKey(d).slice(0, 7)
    const net = myPayouts.filter((p) => p.status === 'done' && dayKey(p.executedAt ?? p.scheduledAt).startsWith(month)).reduce((s, p) => s + p.net, 0)
    return { month, net }
  })

  /* À faire */
  const todo: PartnerStats['todo'] = [
    ...establishments
      .filter((e) => e.partnerId === partnerId && e.reviewNote)
      .map((e) => ({ kind: 'review' as const, id: e.id, label: e.name, note: e.reviewNote, at: e.updatedAt, to: PARTNER_PATHS.establishment(e.id) })),
    ...events
      .filter((e) => e.organizerId === partnerId && e.reviewNote)
      .map((e) => ({ kind: 'review' as const, id: e.id, label: e.title, note: e.reviewNote, to: PARTNER_PATHS.editEvent(e.id) })),
    ...applications
      .filter((a) => a.ownerId === partnerId && (a.status === 'visitRequested' || a.status === 'submitted'))
      .map((a) => ({
        kind: a.status === 'visitRequested' ? ('visit' as const) : ('application' as const),
        id: a.id, label: `${a.applicantName} · ${a.listingTitle}`, at: a.visitAt ?? a.createdAt, to: PARTNER_PATHS.applications,
      })),
    ...claims
      .filter((c) => c.partnerId === partnerId && !['resolved', 'closed', 'rejected'].includes(c.status))
      .map((c) => ({ kind: 'claim' as const, id: c.id, label: `${c.number} · ${c.subject}`, at: c.updatedAt, to: PARTNER_PATHS.claim(c.id) })),
  ]

  return mockResponse({
    period,
    range: { ...effective, days: differenceInCalendarDays(to, from) },
    bookings: {
      total: periodBookings.length,
      modified: periodBookings.filter((b) => b.status === 'modified' || b.versions.length > 0).length,
      cancelled: periodBookings.filter((b) => b.status.startsWith('cancelled') || Boolean(b.cancellation)).length,
    },
    movements,
    occupancy,
    events: eventStats,
    rents: {
      collected: myRents.filter((r) => r.status === 'paid' && inPeriod(r.paidAt)).reduce((s, r) => s + r.amount, 0),
      unpaid: late.reduce((s, r) => s + r.amount, 0),
      unpaidCount: late.length,
    },
    revenue: {
      net: donePeriod.reduce((s, p) => s + p.net, 0),
      penalties: donePeriod.reduce((s, p) => s + p.penalties, 0),
      nextPayout: next && { amount: next.net, at: next.scheduledAt },
    },
    revenueByMonth,
    cancellations: { count: user?.partner?.cancellationCount ?? 0, tolerance: user?.partner?.cancellationTolerance ?? RULES.partnerCancellationTolerance },
    todo,
  })
}

/** Export Excel du tableau de bord (`GET /partner/stats/export.xlsx`, mêmes paramètres) — en démo, un CSV des indicateurs */
export async function exportPartnerStats(partnerId: string, period: StatsPeriod, range: DateRange, labels: { header: string[]; rows: (s: PartnerStats) => (string | number)[][] }) {
  const effective = periodRange(period, range)
  const name = `tableau-de-bord_${effective.from}_${effective.to}`
  if (USE_MOCKS) {
    const s = await fetchPartnerStats(partnerId, period, range)
    downloadCsv(`${name}.csv`, labels.header, labels.rows(s))
    return
  }
  await downloadApiFile('/partner/stats/export.xlsx', statsParams(period, range), `${name}.xlsx`)
}
