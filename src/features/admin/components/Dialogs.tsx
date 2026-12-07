import { useState, type ComponentProps, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { inputClass } from '@/components/forms/Field'
import { SelectField, TextArea } from '@/components/forms/inputs'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { Modal } from '@/components/ui/Modal'
import { cn } from '@/lib/cn'
import { useStableCallback } from '../hooks'

// La Modal partagée relance son effet (focus, Échap) à chaque nouvelle identité de `onClose` :
// ces enveloppes stabilisent `onClose` pour que la saisie dans un formulaire ne perde pas le focus.

export function AdminModal({ onClose, ...props }: ComponentProps<typeof Modal>) {
  const stableClose = useStableCallback(onClose)
  return <Modal {...props} onClose={stableClose} />
}

export function AdminConfirm({ onClose, ...props }: ComponentProps<typeof ConfirmDialog>) {
  const stableClose = useStableCallback(onClose)
  return <ConfirmDialog {...props} onClose={stableClose} />
}

type ReasonDialogProps = {
  open: boolean
  onClose: () => void
  /** `reason` : texte final enregistré (motif type + précisions) ; `preset` : valeur du motif type choisi */
  onConfirm: (reason: string, preset?: string) => void
  title: string
  /** Effet de l'action, affiché au-dessus du motif */
  children?: ReactNode
  confirmLabel?: string
  tone?: 'primary' | 'danger'
  loading?: boolean
  /** Motifs types proposés (liste déroulante) ; le texte libre devient alors « précisions » */
  presets?: { value: string; label: string }[]
  reasonLabel?: string
  placeholder?: string
  /** Motif obligatoire (défaut : oui) */
  required?: boolean
  /** Contenu supplémentaire sous le motif (montant, case à cocher…) */
  extra?: ReactNode
  /** Bloque la confirmation (validation d'un champ de `extra`) */
  disabled?: boolean
}

/** Confirmation d'une action sensible avec saisie du motif (journalisé dans l'audit) */
export function ReasonDialog({
  open,
  onClose,
  onConfirm,
  title,
  children,
  confirmLabel,
  tone = 'primary',
  loading,
  presets,
  reasonLabel,
  placeholder,
  required = true,
  extra,
  disabled,
}: ReasonDialogProps) {
  const { t } = useTranslation('admin')
  const [preset, setPreset] = useState('')
  const [text, setText] = useState('')
  const [wasOpen, setWasOpen] = useState(open)

  // Formulaire vierge à chaque ouverture
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) {
      setPreset('')
      setText('')
    }
  }

  const presetLabel = presets?.find((p) => p.value === preset)?.label
  const reason = [presetLabel, text.trim()].filter(Boolean).join(' — ')
  const missing = required && (presets ? !preset : !text.trim())

  return (
    <AdminConfirm
      open={open}
      onClose={onClose}
      onConfirm={() => onConfirm(reason, preset || undefined)}
      title={title}
      confirmLabel={confirmLabel}
      tone={tone}
      loading={loading}
      disabled={missing || disabled}
    >
      <div className="space-y-4">
        {children && <div className="text-sm text-navy-500">{children}</div>}
        {presets && (
          <SelectField
            label={reasonLabel ?? t('common.reason')}
            required={required}
            value={preset}
            onChange={(e) => setPreset(e.target.value)}
            placeholder={t('common.choose')}
            options={presets}
          />
        )}
        <TextArea
          label={presets ? t('common.reasonDetails') : (reasonLabel ?? t('common.reason'))}
          required={required && !presets}
          rows={3}
          value={text}
          placeholder={placeholder ?? t('common.reasonPlaceholder')}
          onChange={(e) => setText(e.target.value)}
        />
        {extra}
        <p className="text-xs text-navy-400">{t('common.auditNotice')}</p>
      </div>
    </AdminConfirm>
  )
}

/** Champ numérique compact (montant, quota…) réutilisé dans les dialogues */
export function NumberInput({ className, ...props }: ComponentProps<'input'>) {
  return <input type="number" inputMode="decimal" {...props} className={cn(inputClass, 'h-11', className)} />
}
