import type { TFunction } from 'i18next'

const KNOWN = ['notFound', 'readOnly', 'tooLate', 'notEnoughPhotos', 'invalidPassword'] as const

/** Message lisible d'une erreur de service (code métier de l'API ou du mock) */
export function errorMessage(t: TFunction, error: unknown) {
  const code = (error as { code?: string })?.code
  return code && (KNOWN as readonly string[]).includes(code) ? t(`partner:errors.${code}`) : t('partner:errors.generic')
}
