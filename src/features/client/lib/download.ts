import { addHours, parseISO } from 'date-fns'
import { api } from '@/lib/api'

/** Déclenche le téléchargement d'un Blob (fichier généré ou reçu de l'API) */
export function downloadBlob(name: string, blob: Blob) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** Déclenche le téléchargement d'un fichier généré dans le navigateur */
export function downloadFile(name: string, content: string, mime = 'text/plain;charset=utf-8') {
  downloadBlob(name, new Blob([content], { type: mime }))
}

/** Nom de fichier annoncé par l'API (Content-Disposition: attachment; filename="…") */
const attachmentName = (header: unknown) => {
  const m = typeof header === 'string' ? /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(header) : null
  return m ? decodeURIComponent(m[1]!) : undefined
}

/**
 * Télécharge un document généré par le back-end (PDF de confirmation, reçu…) avec la session en cookie.
 * Les erreurs métier ({ code }) sont relues depuis la réponse JSON pour garder `error.code` (409 invalidState…).
 */
export async function downloadApiFile(path: string, fallbackName: string) {
  try {
    const res = await api.get<Blob>(path, { responseType: 'blob' })
    downloadBlob(attachmentName(res.headers['content-disposition']) ?? fallbackName, res.data)
  } catch (error) {
    const data = (error as { response?: { data?: unknown } })?.response?.data
    if (data instanceof Blob && data.type.includes('json')) {
      try {
        const parsed = JSON.parse(await data.text()) as { code?: string; message?: string }
        if (parsed.code) Object.assign(error as object, { code: parsed.code, message: parsed.message ?? parsed.code })
      } catch {
        /* corps illisible : on garde l'erreur d'origine */
      }
    }
    throw error
  }
}

// Date au format iCalendar en UTC : 20261207T140000Z
const icsDate = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
// Échappement des champs texte (RFC 5545 §3.3.11)
const icsText = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n')

/** Fichier .ics d'un événement (« Ajouter au calendrier ») */
export function buildIcs(e: { uid: string; title: string; start: string; end?: string; location: string; description: string }) {
  const start = parseISO(e.start)
  const end = e.end ? parseISO(e.end) : addHours(start, 3)
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Paradis Direct//Espace Client//FR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${e.uid}@paradis-direct`,
    `DTSTAMP:${icsDate(new Date())}`,
    `DTSTART:${icsDate(start)}`,
    `DTEND:${icsDate(end)}`,
    `SUMMARY:${icsText(e.title)}`,
    `LOCATION:${icsText(e.location)}`,
    `DESCRIPTION:${icsText(e.description)}`,
    'BEGIN:VALARM',
    'TRIGGER:-P1D',
    'ACTION:DISPLAY',
    `DESCRIPTION:${icsText(e.title)}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n')
}
