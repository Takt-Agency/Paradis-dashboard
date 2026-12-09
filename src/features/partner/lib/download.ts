import { api, cleanParams } from '@/lib/api'

// Téléchargement d'un fichier généré par l'API (CSV, Excel, PDF) : la session est portée par le cookie,
// on passe donc par le client HTTP (blob) puis par un lien temporaire, au lieu d'ouvrir l'URL directement.

/** Déclenche le téléchargement d'un blob sous le nom donné */
export function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** Nom de fichier annoncé par l'API (Content-Disposition), si le navigateur y a accès */
function headerFilename(disposition: unknown) {
  if (typeof disposition !== 'string') return undefined
  const utf8 = /filename\*=UTF-8''([^;]+)/i.exec(disposition)
  if (utf8) return decodeURIComponent(utf8[1])
  const plain = /filename="?([^";]+)"?/i.exec(disposition)
  return plain?.[1]
}

/**
 * Télécharge `GET path?params` de l'API. En cas d'erreur, le corps JSON ({ code, fields }) est relu depuis le blob
 * pour que les écrans affichent le même message qu'ailleurs (`error.code`).
 */
export async function downloadApiFile(path: string, params: Record<string, unknown> = {}, fallbackName: string) {
  try {
    const res = await api.get<Blob>(path, { params: cleanParams(params), responseType: 'blob' })
    saveBlob(res.data, headerFilename(res.headers['content-disposition']) ?? fallbackName)
  } catch (error) {
    const data = (error as { response?: { data?: unknown } })?.response?.data
    if (data instanceof Blob && data.type.includes('json')) {
      try {
        const parsed = JSON.parse(await data.text()) as { code?: string; message?: string; fields?: Record<string, string> }
        Object.assign(error as object, { code: parsed.code, fields: parsed.fields, ...(parsed.message ? { message: parsed.message } : {}) })
      } catch {
        // Corps illisible : l'erreur générique suffit
      }
    }
    throw error
  }
}
