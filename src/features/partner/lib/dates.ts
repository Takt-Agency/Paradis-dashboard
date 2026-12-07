import { format, parseISO } from 'date-fns'
import { enGB, fr } from 'date-fns/locale'
import i18n from '@/i18n'

// Petits utilitaires de dates propres à l'espace (les formats d'affichage restent dans lib/format.ts)

export const dateLocale = () => (i18n.resolvedLanguage === 'en' ? enGB : fr)

const toDate = (value: string | Date) => (typeof value === 'string' ? parseISO(value) : value)

/** Clé de jour locale : 2026-12-07 */
export const dayKey = (value: string | Date) => format(toDate(value), 'yyyy-MM-dd')

/** Valeur pour <input type="datetime-local"> */
export const toDateTimeInput = (value?: string) => (value ? format(toDate(value), "yyyy-MM-dd'T'HH:mm") : '')

/** Valeur pour <input type="date"> */
export const toDateInput = (value?: string) => (value ? format(toDate(value), 'yyyy-MM-dd') : '')

/** Saisie locale → ISO */
export const fromInput = (value: string) => (value ? new Date(value).toISOString() : '')

/** « déc. 2026 » / « Dec 2026 » */
export const formatMonth = (value: string | Date, pattern = 'MMM yyyy') => format(toDate(value), pattern, { locale: dateLocale() })
