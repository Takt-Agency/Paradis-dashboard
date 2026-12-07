import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from './Button'
import { Modal } from './Modal'

type Props = {
  open: boolean
  onClose: () => void
  onConfirm: () => void
  title: string
  /** Effet de l'action, affiché avant confirmation (montant remboursé, pénalité, blocage…) — CDC §10.1 */
  children?: ReactNode
  confirmLabel?: string
  tone?: 'primary' | 'danger'
  loading?: boolean
  /** Désactive la confirmation (ex. motif obligatoire non saisi) */
  disabled?: boolean
}

// Confirmation explicite d'une action sensible
export function ConfirmDialog({ open, onClose, onConfirm, title, children, confirmLabel, tone = 'primary', loading, disabled }: Props) {
  const { t } = useTranslation()
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      size="sm"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={loading}>
            {t('actions.cancel')}
          </Button>
          <Button variant={tone === 'danger' ? 'danger' : 'primary'} onClick={onConfirm} loading={loading} disabled={disabled}>
            {confirmLabel ?? t('actions.confirm')}
          </Button>
        </>
      }
    >
      {children}
    </Modal>
  )
}
