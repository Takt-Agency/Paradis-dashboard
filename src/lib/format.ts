import { differenceInHours, format, formatDistanceToNowStrict, parseISO } from 'date-fns'
import { enGB, fr } from 'date-fns/locale'
import i18n from '@/i18n'

const locale = () => (i18n.resolvedLanguage === 'en' ? enGB : fr)
const toDate = (value: string | Date) => (typeof value === 'string' ? parseISO(value) : value)

/** Montant en FCFA : « 45 000 FCFA » / « 45,000 FCFA » */
export const formatAmount = (amount: number) =>
  `${formatNumber(Math.round(amount))} FCFA`

/** Nombre avec séparateur de milliers — espace insécable normale : l'espace fine (U+202F) du français est presque invisible en gras */
export const formatNumber = (value: number) =>
  new Intl.NumberFormat(i18n.resolvedLanguage === 'en' ? 'en-GB' : 'fr-FR').format(value).replace(/ /g, ' ')

/** Pourcentage : 0.42 → « 42 % » */
export const formatPercent = (ratio: number) =>
  new Intl.NumberFormat(i18n.resolvedLanguage === 'en' ? 'en-GB' : 'fr-FR', { style: 'percent', maximumFractionDigits: 0 }).format(ratio)

/** 12 nov. 2026 */
export const formatDate = (value: string | Date) => format(toDate(value), 'd MMM yyyy', { locale: locale() })

/** 12 nov. 2026, 14:00 */
export const formatDateTime = (value: string | Date) => format(toDate(value), 'd MMM yyyy, HH:mm', { locale: locale() })

/** 12 – 15 nov. 2026 */
export const formatDateRange = (start: string | Date, end: string | Date) =>
  `${format(toDate(start), 'd MMM', { locale: locale() })} – ${formatDate(end)}`

/** « il y a 3 heures » / « dans 2 jours » */
export const formatRelative = (value: string | Date) =>
  formatDistanceToNowStrict(toDate(value), { addSuffix: true, locale: locale() })

/** Heures restantes avant une échéance (négatif si dépassée) — sert aux règles 72 h / 48 h */
export const hoursUntil = (value: string | Date, now = new Date()) => differenceInHours(toDate(value), now)
