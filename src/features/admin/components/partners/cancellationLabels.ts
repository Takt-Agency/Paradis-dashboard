import type { TFunction } from 'i18next'
import type { CancellationRow } from '../../services/partners'

// Une annulation partenaire porte sur une réservation (séjour) ou sur un événement (organisateur).
// Les écrans et le tableau partagé affichent `bookingReference` : pour un événement, on y place le titre,
// sans lien vers une réservation.

/** Annulation d'événement : `eventTitle`/`eventId` présents, aucune référence de réservation */
export const isEventCancellation = (c: Pick<CancellationRow, 'bookingReference' | 'eventId' | 'eventTitle'>) => !c.bookingReference && Boolean(c.eventId || c.eventTitle)

/** Libellé de l'objet annulé : référence de réservation, ou « Événement · titre » */
export function cancellationObjectLabel(c: CancellationRow, t: TFunction): string {
  if (isEventCancellation(c)) return t('admin:penalties.eventObject', { title: c.eventTitle ?? c.eventId })
  return c.bookingReference
}

/** Lignes prêtes pour CancellationsTable : les annulations d'événement n'ont pas de fiche réservation */
export const withEventLabels = (rows: CancellationRow[] | undefined, t: TFunction): CancellationRow[] | undefined =>
  rows?.map((c) => (isEventCancellation(c) ? { ...c, bookingReference: cancellationObjectLabel(c, t), bookingExists: false } : c))
