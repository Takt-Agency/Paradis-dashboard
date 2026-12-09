import { faFileExcel } from '@fortawesome/free-solid-svg-icons'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { TextField } from '@/components/forms/inputs'
import { Button } from '@/components/ui/Button'
import { useToast } from '@/components/ui/Toast'
import { currentMonthRange, exportAccounting } from '../../services/payments'
import { AdminModal } from '../Dialogs'

/** Bouton « Export comptable (Excel) » ouvrant le choix de la période */
export function AccountingExportButton() {
  const { t } = useTranslation('admin')
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button variant="outline" icon={faFileExcel} onClick={() => setOpen(true)}>
        {t('payments.exportXlsx')}
      </Button>
      {open && <AccountingExportDialog onClose={() => setOpen(false)} />}
    </>
  )
}

// Export comptable Excel d'une période (paiements, remboursements, reversements, pénalités) — CDC §17
export function AccountingExportDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation('admin')
  const toast = useToast()
  const [range, setRange] = useState(currentMonthRange)
  const [busy, setBusy] = useState(false)
  const valid = /^\d{4}-\d{2}-\d{2}$/.test(range.from) && /^\d{4}-\d{2}-\d{2}$/.test(range.to) && range.from <= range.to

  const run = async () => {
    setBusy(true)
    try {
      await exportAccounting(range)
      onClose()
    } catch (error) {
      const code = (error as { code?: string }).code
      toast.error(code ? t(`errors.${code}`, { defaultValue: t('common.actionError') }) : t('common.actionError'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <AdminModal
      open
      onClose={onClose}
      title={t('payments.exportXlsx')}
      description={t('payments.exportDialog.subtitle')}
      size="sm"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            {t('common:actions.cancel')}
          </Button>
          <Button icon={faFileExcel} onClick={run} disabled={!valid} loading={busy}>
            {t('common:actions.download')}
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label={t('payments.exportDialog.from')} type="date" value={range.from} max={range.to || undefined} onChange={(e) => setRange({ ...range, from: e.target.value })} error={valid ? undefined : t('payments.exportDialog.invalid')} />
        <TextField label={t('payments.exportDialog.to')} type="date" value={range.to} min={range.from || undefined} onChange={(e) => setRange({ ...range, to: e.target.value })} />
      </div>
      <p className="mt-4 text-xs text-navy-400">{t('payments.exportDialog.sheets')}</p>
    </AdminModal>
  )
}
