import { faCalendarCheck, faCheckDouble, faFilePdf, faFloppyDisk, faPlus, faTrashCan } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { SelectField, TextArea, TextField } from '@/components/forms/inputs'
import { Alert } from '@/components/ui/Alert'
import { Badge } from '@/components/ui/Badge'
import { Button, IconButton } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { useToast } from '@/components/ui/Toast'
import { formatDateTime } from '@/lib/format'
import { usePartnerAccess } from '../../hooks/usePartnerAccess'
import { fromInput, toDateTimeInput } from '../../lib/dates'
import { errorMessage } from '../../lib/errors'
import { completeInspection, updateInspection } from '../../services/rentals'
import type { InspectionItem, InventoryStatus, LeaseInspection } from '../../types'

export const INVENTORY_TONE: Record<InventoryStatus, 'success' | 'info' | 'warning' | 'danger'> = { done: 'success', scheduled: 'info', toSchedule: 'warning', disputed: 'danger' }

/** États proposés pour une ligne de la grille (texte libre côté API : la valeur enregistrée est le libellé) */
const CONDITIONS = ['new', 'good', 'fair', 'worn', 'damaged'] as const

const blankItem = (): InspectionItem & { key: string } => ({ key: crypto.randomUUID().slice(0, 8), room: '', item: '', condition: '', comment: '' })

// État des lieux d'entrée / de sortie : planification, grille (pièce, élément, état, commentaire), clôture, rapport et accord du locataire
export function InspectionCard({ inspection: i, canEdit }: { inspection: LeaseInspection; canEdit: boolean }) {
  const { t } = useTranslation('partner')
  const toast = useToast()
  const queryClient = useQueryClient()
  const { user } = usePartnerAccess()
  const closed = i.status === 'done' || i.status === 'disputed'
  const [scheduledAt, setScheduledAt] = useState(toDateTimeInput(i.scheduledAt))
  const [items, setItems] = useState(() => i.items.map((it) => ({ ...blankItem(), ...it })))
  const [notes, setNotes] = useState(i.notes ?? '')
  const [confirmComplete, setConfirmComplete] = useState(false)
  const conditionOptions = CONDITIONS.map((c) => ({ value: t(`leases.inspections.conditions.${c}`), label: t(`leases.inspections.conditions.${c}`) }))

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['partner'] })
  const cleanItems = () => items.filter((it) => it.room.trim() || it.item.trim()).map(({ key: _key, ...it }) => ({ ...it, room: it.room.trim(), item: it.item.trim(), condition: it.condition.trim(), comment: it.comment?.trim() || undefined }))
  const itemsValid = cleanItems().every((it) => it.room && it.item && it.condition)

  const schedule = useMutation({
    mutationFn: () => updateInspection(user.id, i.leaseId, i.kind, { scheduledAt: fromInput(scheduledAt) }),
    onSuccess: async () => {
      await refresh()
      toast.success(t('leases.inspections.scheduledToast', { date: formatDateTime(fromInput(scheduledAt)) }))
    },
    onError: (e) => toast.error(errorMessage(t, e)),
  })
  const save = useMutation({
    mutationFn: () => updateInspection(user.id, i.leaseId, i.kind, { items: cleanItems(), notes: notes.trim() }),
    onSuccess: async () => {
      await refresh()
      toast.success(t('leases.inspections.saved'))
    },
    onError: (e) => toast.error(errorMessage(t, e)),
  })
  const complete = useMutation({
    mutationFn: () => completeInspection(user.id, i.leaseId, i.kind, { items: cleanItems(), notes: notes.trim() }),
    onSuccess: async () => {
      await refresh()
      setConfirmComplete(false)
      toast.success(t('leases.inspections.completed'))
    },
    onError: (e) => {
      setConfirmComplete(false)
      toast.error(errorMessage(t, e))
    },
  })

  const setItem = (key: string, patch: Partial<InspectionItem>) => setItems((list) => list.map((it) => (it.key === key ? { ...it, ...patch } : it)))
  const scheduleValid = Boolean(scheduledAt) && !Number.isNaN(Date.parse(scheduledAt))

  return (
    <div className="rounded-2xl bg-surface p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h4 className="font-semibold text-navy-700">{t(`leases.inventory.${i.kind}`)}</h4>
          <p className="mt-0.5 text-xs text-navy-400">
            {i.doneAt ? t('leases.inspections.doneAt', { date: formatDateTime(i.doneAt) }) : i.scheduledAt ? t('leases.inspections.scheduledAt', { date: formatDateTime(i.scheduledAt) }) : t('leases.inspections.notScheduled')}
          </p>
        </div>
        <Badge tone={INVENTORY_TONE[i.status]}>{t(`leases.inventory.status.${i.status}`)}</Badge>
      </div>

      {closed ? (
        <div className="mt-4 space-y-3">
          {i.status === 'disputed' ? (
            <Alert tone="danger" title={t('leases.inspections.tenantDisputed')}>
              {i.tenantNote}
            </Alert>
          ) : i.tenantAgreed ? (
            <Alert tone="success" title={t('leases.inspections.tenantAgreed')}>
              {i.tenantNote}
            </Alert>
          ) : (
            <Alert tone="info">{t('leases.inspections.tenantPending')}</Alert>
          )}
          {i.items.length > 0 && (
            <div className="overflow-x-auto rounded-xl bg-white ring-1 ring-navy-100">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-navy-100 text-left text-xs tracking-wide text-navy-400 uppercase">
                    <th scope="col" className="px-3 py-2 font-semibold">{t('leases.inspections.room')}</th>
                    <th scope="col" className="px-3 py-2 font-semibold">{t('leases.inspections.item')}</th>
                    <th scope="col" className="px-3 py-2 font-semibold">{t('leases.inspections.condition')}</th>
                    <th scope="col" className="hidden px-3 py-2 font-semibold sm:table-cell">{t('leases.inspections.comment')}</th>
                  </tr>
                </thead>
                <tbody>
                  {i.items.map((it, idx) => (
                    <tr key={idx} className="border-b border-navy-50 last:border-0">
                      <td className="px-3 py-2 font-medium text-navy-700">{it.room}</td>
                      <td className="px-3 py-2">{it.item}</td>
                      <td className="px-3 py-2">{it.condition}</td>
                      <td className="hidden px-3 py-2 text-navy-500 sm:table-cell">{it.comment ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {i.notes && <p className="text-sm text-navy-600">{i.notes}</p>}
          {i.documentUrl && (
            <a href={i.documentUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 text-sm font-semibold text-turquoise-600 hover:underline">
              <FontAwesomeIcon icon={faFilePdf} />
              {t('leases.inspections.report')}
            </a>
          )}
        </div>
      ) : (
        <fieldset disabled={!canEdit} className="mt-4 space-y-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
            <div className="flex-1">
              <TextField label={t('leases.inspections.scheduledAtLabel')} type="datetime-local" value={scheduledAt} onChange={(e) => setScheduledAt(e.target.value)} />
            </div>
            <Button variant="outline" icon={faCalendarCheck} onClick={() => schedule.mutate()} loading={schedule.isPending} disabled={!canEdit || !scheduleValid}>
              {i.scheduledAt ? t('leases.inspections.reschedule') : t('leases.inspections.schedule')}
            </Button>
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between">
              <p className="text-sm font-semibold text-navy-700">{t('leases.inspections.checklist')}</p>
              <Button size="sm" variant="ghost" icon={faPlus} onClick={() => setItems((l) => [...l, blankItem()])} disabled={!canEdit}>
                {t('leases.inspections.addItem')}
              </Button>
            </div>
            {items.length === 0 ? (
              <p className="text-sm text-navy-400">{t('leases.inspections.noItems')}</p>
            ) : (
              <ul className="space-y-2">
                {items.map((it) => (
                  <li key={it.key} className="grid grid-cols-1 gap-2 rounded-xl bg-white p-3 ring-1 ring-navy-100 sm:grid-cols-[1fr_1fr_1fr_1.5fr_auto] sm:items-end">
                    <TextField label={t('leases.inspections.room')} value={it.room} maxLength={80} onChange={(e) => setItem(it.key, { room: e.target.value })} />
                    <TextField label={t('leases.inspections.item')} value={it.item} maxLength={120} onChange={(e) => setItem(it.key, { item: e.target.value })} />
                    <SelectField label={t('leases.inspections.condition')} value={it.condition} placeholder="—" options={conditionOptions} onChange={(e) => setItem(it.key, { condition: e.target.value })} />
                    <TextField label={t('leases.inspections.comment')} value={it.comment ?? ''} maxLength={500} onChange={(e) => setItem(it.key, { comment: e.target.value })} />
                    <IconButton icon={faTrashCan} label={t('leases.inspections.removeItem')} onClick={() => setItems((l) => l.filter((x) => x.key !== it.key))} className="mb-0.5 size-9 hover:text-red-600" />
                  </li>
                ))}
              </ul>
            )}
            {!itemsValid && <p className="mt-2 text-sm text-red-600">{t('leases.inspections.itemsIncomplete')}</p>}
          </div>

          <TextArea label={t('leases.inspections.notes')} rows={2} maxLength={5000} value={notes} onChange={(e) => setNotes(e.target.value)} />

          <div className="flex flex-wrap justify-end gap-2 border-t border-navy-100 pt-3">
            <Button variant="outline" icon={faFloppyDisk} onClick={() => save.mutate()} loading={save.isPending} disabled={!canEdit || !itemsValid}>
              {t('common:actions.save')}
            </Button>
            <Button icon={faCheckDouble} onClick={() => setConfirmComplete(true)} disabled={!canEdit || !itemsValid}>
              {t('leases.inspections.complete')}
            </Button>
          </div>
        </fieldset>
      )}

      <ConfirmDialog
        open={confirmComplete}
        onClose={() => setConfirmComplete(false)}
        onConfirm={() => complete.mutate()}
        loading={complete.isPending}
        title={t('leases.inspections.completeTitle', { kind: t(`leases.inventory.${i.kind}`) })}
        confirmLabel={t('leases.inspections.complete')}
      >
        <p className="text-sm text-navy-600">{t('leases.inspections.completeBody', { count: cleanItems().length })}</p>
      </ConfirmDialog>
    </div>
  )
}
