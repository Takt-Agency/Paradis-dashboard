import { useTranslation } from 'react-i18next'
import { useCurrentUser } from '@/auth/AuthProvider'
import { isPartnerPending, isPartnerReadOnly } from '@/auth/permissions'

// Droits d'action du partenaire connecté (CDC §10.5, §15.1) :
// bloqué → consultation seule ; en attente → brouillons autorisés, soumission et publication désactivées.
export function usePartnerAccess() {
  const { t } = useTranslation('partner')
  const user = useCurrentUser()
  const readOnly = isPartnerReadOnly(user)
  const pending = isPartnerPending(user)
  return {
    user,
    readOnly,
    pending,
    /** Créer, modifier, annuler, scanner… */
    canEdit: !readOnly,
    /** Soumettre pour validation, publier */
    canSubmit: !readOnly && !pending,
    /** Raison affichée sous un bouton désactivé */
    editHint: readOnly ? t('access.blockedHint') : undefined,
    submitHint: readOnly ? t('access.blockedHint') : pending ? t('access.pendingHint') : undefined,
  }
}
