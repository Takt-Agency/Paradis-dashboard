import { api, cleanParams } from './api'

// Téléchargement d'un document binaire de l'API (PDF, Excel, CSV) : l'appel passe par axios pour porter le cookie de session,
// puis le fichier est proposé au navigateur sous le nom donné par l'en-tête Content-Disposition.

/** Nom de fichier de l'en-tête `Content-Disposition: attachment; filename="…"; filename*=UTF-8''…` */
export function filenameFromDisposition(header: string | undefined): string | undefined {
  if (!header) return undefined
  const utf8 = /filename\*=UTF-8''([^;]+)/i.exec(header)
  if (utf8) {
    try {
      return decodeURIComponent(utf8[1].trim())
    } catch {
      /* en-tête mal encodé : on tente la forme simple */
    }
  }
  const plain = /filename="?([^";]+)"?/i.exec(header)
  return plain ? plain[1].trim() : undefined
}

/** Nom de repli : dernier segment du chemin (confirmation.pdf, export.xlsx…) */
const fallbackName = (url: string) => url.split('?')[0].split('/').filter(Boolean).at(-1) ?? 'document'

/** Propose un Blob au téléchargement */
export function saveBlob(blob: Blob, filename: string) {
  const href = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = href
  a.download = filename
  document.body.append(a)
  a.click()
  a.remove()
  // Laisse au navigateur le temps d'ouvrir le flux avant de libérer l'URL
  setTimeout(() => URL.revokeObjectURL(href), 1000)
}

/**
 * GET d'un endpoint binaire puis téléchargement. Les erreurs de l'API (409 `invalidState`, 403…) remontent
 * avec leur `code` métier : la réponse d'erreur est du JSON reçu en Blob, décodé ici pour l'intercepteur des écrans.
 */
export async function downloadFile(url: string, params: Record<string, unknown> = {}, filename?: string): Promise<string> {
  try {
    const response = await api.get<Blob>(url, { params: cleanParams(params), responseType: 'blob' })
    const name = filename ?? filenameFromDisposition(response.headers['content-disposition'] as string | undefined) ?? fallbackName(url)
    saveBlob(response.data, name)
    return name
  } catch (error) {
    const data = (error as { response?: { data?: unknown } }).response?.data
    if (data instanceof Blob && data.type.includes('json')) {
      try {
        const parsed = JSON.parse(await data.text()) as { code?: string; message?: string; fields?: unknown }
        if (parsed.code) Object.assign(error as object, { code: parsed.code, fields: parsed.fields, message: parsed.message ?? parsed.code })
      } catch {
        /* corps illisible : l'erreur d'origine suffit */
      }
    }
    throw error
  }
}

/** Code HTTP d'une erreur axios (undefined hors réponse) */
export const httpStatus = (error: unknown) => (error as { response?: { status?: number } }).response?.status
