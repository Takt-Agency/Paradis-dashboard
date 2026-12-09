import type { TFunction } from 'i18next'

const KNOWN = ['notFound', 'readOnly', 'tooLate', 'notEnoughPhotos', 'invalidPassword', 'invalidCode', 'invalidState', 'conflict', 'datesBooked', 'validation'] as const

/** Code métier d'une erreur de service (API ou mock) */
export const errorCode = (error: unknown) => (error as { code?: string })?.code

/** Champs en erreur d'un 422 / 409 de l'API (`{ titleEn: 'required' }`, `{ dates: '2026-12-24,2026-12-25' }`) */
export const errorFields = (error: unknown): Record<string, string> => {
  const fields = (error as { fields?: unknown })?.fields
  return fields && typeof fields === 'object' ? (fields as Record<string, string>) : {}
}

/** Message lisible d'une erreur de service (code métier de l'API ou du mock) */
export function errorMessage(t: TFunction, error: unknown) {
  const code = errorCode(error)
  return code && (KNOWN as readonly string[]).includes(code) ? t(`partner:errors.${code}`) : t('partner:errors.generic')
}
