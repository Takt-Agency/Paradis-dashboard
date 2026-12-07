import { faBan, faCheck, faPenToSquare, faXmark } from '@fortawesome/free-solid-svg-icons'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Establishment } from '@/domain/types'
import { Button } from '@/components/ui/Button'
import { useAdminMutation, useCan, useDialog } from '../../hooks'
import { reviewEstablishment, type EstablishmentDecision } from '../../services/catalog'
import { AdminConfirm, ReasonDialog } from '../Dialogs'

// Boutons de décision sur un établissement (file de validation et fiche) selon le statut et le rôle
export function EstablishmentReviewActions({ establishment, size = 'md' }: { establishment: Establishment; size?: 'sm' | 'md' }) {
  const { t } = useTranslation('admin')
  const can = useCan()
  const dialog = useDialog<EstablishmentDecision>()
  const mutation = useAdminMutation(reviewEstablishment, {
    success: (_, v) => t(`establishments.done.${v.decision}`, { name: establishment.name }),
    onSuccess: dialog.close,
  })

  const canValidate = can('catalog', 'validate')
  const canManage = can('catalog', 'manage')
  const { status } = establishment
  const run = (decision: EstablishmentDecision, reason?: string) => mutation.mutate({ id: establishment.id, decision, reason })

  const buttons = (
    <>
      {canValidate && (status === 'pending' || status === 'disabled') && (
        <Button size={size} icon={faCheck} onClick={() => dialog.open('validate')}>
          {status === 'disabled' ? t('establishments.actions.reactivate') : t('common:actions.approve')}
        </Button>
      )}
      {canValidate && status === 'pending' && (
        <>
          <Button size={size} variant="outline" icon={faPenToSquare} onClick={() => dialog.open('requestChanges')}>
            {t('establishments.actions.requestChanges')}
          </Button>
          <Button size={size} variant="outline" icon={faXmark} onClick={() => dialog.open('reject')}>
            {t('common:actions.reject')}
          </Button>
        </>
      )}
      {canManage && status === 'approved' && (
        <Button size={size} variant="outline" icon={faBan} onClick={() => dialog.open('disable')}>
          {t('establishments.actions.disable')}
        </Button>
      )}
    </>
  )

  const reasonDecision = dialog.value && dialog.value !== 'validate' ? dialog.value : null
  // Dernière décision à motif : garde le texte du dialogue pendant l'animation de fermeture
  const [shown, setShown] = useState<Exclude<EstablishmentDecision, 'validate'>>('reject')
  if (reasonDecision && reasonDecision !== shown) setShown(reasonDecision)

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">{buttons}</div>
      <AdminConfirm
        open={dialog.value === 'validate'}
        onClose={dialog.close}
        onConfirm={() => run('validate')}
        title={t('establishments.dialogs.validateTitle', { name: establishment.name })}
        confirmLabel={t('common:actions.approve')}
        loading={mutation.isPending}
      >
        <p className="text-sm text-navy-500">{t('establishments.dialogs.validateBody')}</p>
      </AdminConfirm>
      <ReasonDialog
        open={reasonDecision !== null}
        onClose={dialog.close}
        onConfirm={(reason) => run(shown, reason)}
        title={t(`establishments.dialogs.${shown}Title`, { name: establishment.name })}
        confirmLabel={t(`establishments.dialogs.${shown}Confirm`)}
        tone={shown === 'requestChanges' ? 'primary' : 'danger'}
        loading={mutation.isPending}
      >
        {t(`establishments.dialogs.${shown}Body`)}
      </ReasonDialog>
    </>
  )
}
