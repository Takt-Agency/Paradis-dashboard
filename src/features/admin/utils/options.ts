import type { TFunction } from 'i18next'
import { STATUS_TONES, type StatusFamily } from '@/domain/statuses'

type Option = { value: string; label: string }

/** Options d'un FilterSelect de statut, précédées de « Tous les statuts » (valeur vide) */
export function statusOptions(t: TFunction, family: StatusFamily, only?: string[]): Option[] {
  const keys = only ?? Object.keys(STATUS_TONES[family])
  return [{ value: '', label: t('admin:common.allStatuses') }, ...keys.map((k) => ({ value: k, label: t(`common:status.${family}.${k}`) }))]
}

/** Options à partir d'une liste de clés et d'un préfixe i18n, précédées d'une option « toutes » */
export function keyOptions(t: TFunction, keys: readonly string[], prefix: string, allLabel?: string): Option[] {
  const list = keys.map((k) => ({ value: k, label: t(`${prefix}.${k}`) }))
  return allLabel ? [{ value: '', label: allLabel }, ...list] : list
}

/** Heures écoulées depuis une date ISO */
export const hoursSince = (iso: string, now = Date.now()) => (now - new Date(iso).getTime()) / 3_600_000
