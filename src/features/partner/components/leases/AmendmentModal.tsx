import { faFileSignature } from '@fortawesome/free-solid-svg-icons'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { SelectField, TextArea, TextField } from '@/components/forms/inputs'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'
import { useToast } from '@/components/ui/Toast'
import { formatAmount } from '@/lib/format'
import { usePartnerAccess } from '../../hooks/usePartnerAccess'
import { dayKey, toDateInput } from '../../lib/dates'
import { errorCode, errorFields, errorMessage } from '../../lib/errors'
import { createAmendment } from '../../services/rentals'
import type { AmendmentInput, AmendmentKind, LeaseWithSchedule } from '../../types'

const KINDS: AmendmentKind[] = ['rentChange', 'extension', 'other']

type Form = { kind: AmendmentKind; description: string; effectiveDate: string; rent: string; charges: string; endDate: string }

// Création d'un avenant (POST /partner/leases/:id/amendments) : type, description, date d'effet, changements (loyer / charges / fin de bail)
export function AmendmentModal({ lease, open, onClose }: { lease: LeaseWithSchedule; open: boolean; onClose: () => void }) {
  const { t } = useTranslation('partner')
  return (
    <Modal open={open} onClose={onClose} title={t('leases.amendments.create')} description={`${lease.number} · ${lease.tenantName}`}>
      {open && <AmendmentForm lease={lease} onClose={onClose} />}
    </Modal>
  )
}

function AmendmentForm({ lease, onClose }: { lease: LeaseWithSchedule; onClose: () => void }) {
  const { t } = useTranslation('partner')
  const toast = useToast()
  const queryClient = useQueryClient()
  const { user } = usePartnerAccess()
  const [form, setForm] = useState<Form>({ kind: 'rentChange', description: '', effectiveDate: dayKey(new Date()), rent: '', charges: '', endDate: '' })
  const [showErrors, setShowErrors] = useState(false)
  const [apiErrors, setApiErrors] = useState<Record<string, string>>({})
  const set = <K extends keyof Form>(key: K, value: Form[K]) => {
    setForm((f) => ({ ...f, [key]: value }))
    setApiErrors({})
  }

  const showRent = form.kind !== 'extension'
  const showEnd = form.kind !== 'rentChange'
  const changes: AmendmentInput['changes'] = {
    ...(showRent && form.rent ? { rent: Number(form.rent) } : {}),
    ...(showRent && form.charges ? { charges: Number(form.charges) } : {}),
    ...(showEnd && form.endDate ? { endDate: form.endDate } : {}),
  }
  const hasChanges = Object.keys(changes).length > 0
  const minDate = toDateInput(lease.startDate)

  const errors = {
    description: form.description.trim().length < 3 ? t('form.required') : undefined,
    effectiveDate: !form.effectiveDate ? t('form.required') : form.effectiveDate < minDate ? t('leases.amendments.errors.effectiveDateBeforeStart') : undefined,
    changes: form.kind !== 'other' && !hasChanges ? t('leases.amendments.errors.changesRequired') : undefined,
    rent: form.rent && Number(form.rent) <= 0 ? t('form.positive') : undefined,
    charges: form.charges && Number(form.charges) < 0 ? t('form.positive') : undefined,
    endDate: form.endDate && form.endDate < form.effectiveDate ? t('leases.amendments.errors.endDateBeforeEffective') : undefined,
  }
  const valid = Object.values(errors).every((e) => !e)
  const err = (key: keyof typeof errors) => (showErrors ? errors[key] : undefined)
  /** Erreurs renvoyées par l'API (422 `fields`) : effectiveDate, changes, changes.endDate */
  const apiErr = (field: string) => {
    const code = apiErrors[field]
    if (!code) return undefined
    if (field === 'effectiveDate' && code === 'beforeStart') return t('leases.amendments.errors.effectiveDateBeforeStart')
    if (field === 'changes.endDate') return t('leases.amendments.errors.endDateBeforeEffective')
    if (field === 'changes') return t('leases.amendments.errors.changesRequired')
    return t('form.required')
  }

  const create = useMutation({
    mutationFn: () => createAmendment(user.id, lease.id, { kind: form.kind, description: form.description.trim(), effectiveDate: form.effectiveDate, changes }),
    onSuccess: async (a) => {
      await queryClient.invalidateQueries({ queryKey: ['partner', 'leases'] })
      toast.success(t('leases.amendments.created', { number: a.number }))
      onClose()
    },
    onError: (e) => {
      if (errorCode(e) === 'validation') setApiErrors(errorFields(e))
      else toast.error(errorMessage(t, e))
    },
  })

  const submit = (e: FormEvent) => {
    e.preventDefault()
    setShowErrors(true)
    if (valid) create.mutate()
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <p className="text-sm text-navy-500">{t('leases.amendments.intro', { rent: formatAmount(lease.rent), charges: formatAmount(lease.charges) })}</p>
      <SelectField
        label={t('leases.amendments.kind')}
        value={form.kind}
        onChange={(e) => set('kind', e.target.value as AmendmentKind)}
        options={KINDS.map((k) => ({ value: k, label: t(`leases.amendments.kinds.${k}`) }))}
      />
      <TextArea label={t('leases.amendments.description')} required rows={3} maxLength={2000} value={form.description} onChange={(e) => set('description', e.target.value)} error={err('description')} hint={t('leases.amendments.descriptionHint')} />
      <TextField label={t('leases.amendments.effectiveDate')} type="date" required min={minDate} value={form.effectiveDate} onChange={(e) => set('effectiveDate', e.target.value)} error={apiErr('effectiveDate') ?? err('effectiveDate')} />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {showRent && (
          <>
            <TextField label={t('leases.amendments.changes.rent')} type="number" inputMode="numeric" min={1} step={5000} placeholder={String(lease.rent)} value={form.rent} onChange={(e) => set('rent', e.target.value)} error={err('rent')} />
            <TextField label={t('leases.amendments.changes.charges')} type="number" inputMode="numeric" min={0} step={1000} placeholder={String(lease.charges)} value={form.charges} onChange={(e) => set('charges', e.target.value)} error={err('charges')} />
          </>
        )}
        {showEnd && (
          <TextField label={t('leases.amendments.changes.endDate')} type="date" min={form.effectiveDate || minDate} value={form.endDate} onChange={(e) => set('endDate', e.target.value)} hint={t('leases.amendments.currentEnd', { date: toDateInput(lease.endDate) })} error={apiErr('changes.endDate') ?? err('endDate')} />
        )}
      </div>
      {(apiErr('changes') ?? err('changes')) && <Alert tone="warning">{apiErr('changes') ?? err('changes')}</Alert>}
      <Alert tone="info">{t('leases.amendments.signatureNotice')}</Alert>
      <div className="flex flex-col-reverse gap-2 border-t border-navy-50 pt-4 sm:flex-row sm:justify-end">
        <Button variant="outline" onClick={onClose} disabled={create.isPending}>
          {t('common:actions.cancel')}
        </Button>
        <Button type="submit" icon={faFileSignature} loading={create.isPending}>
          {t('leases.amendments.submit')}
        </Button>
      </div>
    </form>
  )
}
