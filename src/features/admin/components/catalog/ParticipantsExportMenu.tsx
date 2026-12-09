import { faDownload, faFileCsv, faFileExcel } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/Button'
import { Menu, MenuItem } from '@/components/ui/Menu'
import { useToast } from '@/components/ui/Toast'
import type { PdEvent } from '@/domain/types'
import { downloadParticipants, type ParticipantsFormat } from '../../services/events'

// Export de la liste des participants d'un événement (CSV ou Excel)
export function ParticipantsExportMenu({ event, size = 'sm' }: { event: Pick<PdEvent, 'id' | 'title'>; size?: 'sm' | 'md' }) {
  const { t } = useTranslation('admin')
  const toast = useToast()
  const [busy, setBusy] = useState(false)

  const run = async (format: ParticipantsFormat) => {
    setBusy(true)
    try {
      await downloadParticipants(event.id, format)
    } catch (error) {
      const code = (error as { code?: string }).code
      toast.error(code ? t(`errors.${code}`, { defaultValue: t('common.actionError') }) : t('common.actionError'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Menu
      trigger={({ toggle, open }) => (
        <Button size={size} variant="ghost" icon={faDownload} loading={busy} onClick={toggle} aria-expanded={open} aria-label={t('events.participants.label', { name: event.title })}>
          {t('events.participants.action')}
        </Button>
      )}
    >
      {(close) => (
        <>
          <MenuItem
            onClick={() => {
              close()
              void run('csv')
            }}
          >
            <FontAwesomeIcon icon={faFileCsv} className="text-navy-400" /> {t('events.participants.csv')}
          </MenuItem>
          <MenuItem
            onClick={() => {
              close()
              void run('xlsx')
            }}
          >
            <FontAwesomeIcon icon={faFileExcel} className="text-navy-400" /> {t('events.participants.xlsx')}
          </MenuItem>
        </>
      )}
    </Menu>
  )
}
