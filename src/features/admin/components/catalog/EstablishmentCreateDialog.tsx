import { faCheck, faPlus, faTrash } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { SearchInput } from '@/components/forms/SearchInput'
import { Alert } from '@/components/ui/Alert'
import { StatusBadge } from '@/components/ui/Badge'
import { Button, IconButton } from '@/components/ui/Button'
import { Spinner } from '@/components/ui/Spinner'
import type { RoomTypeInput } from '@/domain/types'
import { useDebouncedValue } from '@/hooks/useDebouncedValue'
import { cn } from '@/lib/cn'
import { formatAmount } from '@/lib/format'
import { ADMIN_QK, useAdminMutation } from '../../hooks'
import { ADMIN_PATHS } from '../../nav'
import { createEstablishment } from '../../services/catalog'
import { fetchPartnersPage, partnerName, type PartnerSummary } from '../../services/partners'
import { AdminModal } from '../Dialogs'
import { Toggle } from '../Toggle'
import { cleanFields, EMPTY_FIELDS, EstablishmentFieldsForm, validateFields } from './EstablishmentFieldsForm'
import { cleanRoomType, EMPTY_ROOM, RoomTypeFields, roomTypeValid } from './RoomTypeFields'

type Step = 'partner' | 'fields' | 'rooms'
const STEPS: Step[] = ['partner', 'fields', 'rooms']

// Création d'un établissement au nom d'un partenaire hébergeur (CDC §6) : partenaire → fiche → types de chambre → publication
export function EstablishmentCreateDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation('admin')
  const navigate = useNavigate()
  const [step, setStep] = useState<Step>('partner')
  const [partner, setPartner] = useState<PartnerSummary | null>(null)
  const [fields, setFields] = useState(EMPTY_FIELDS)
  const [rooms, setRooms] = useState<RoomTypeInput[]>([{ ...EMPTY_ROOM, name: 'Standard' }])
  const [publish, setPublish] = useState(true)
  const [touched, setTouched] = useState(false)

  const errors = touched ? validateFields(fields, t) : {}
  const roomsOk = rooms.length > 0 && rooms.every(roomTypeValid)

  const create = useAdminMutation(createEstablishment, {
    success: (e) => t(publish ? 'establishments.create.donePublished' : 'establishments.create.doneDraft', { name: e.name }),
    onSuccess: (e) => {
      onClose()
      navigate(ADMIN_PATHS.establishment(e.id))
    },
  })

  const next = () => {
    if (step === 'partner' && partner) setStep('fields')
    else if (step === 'fields') {
      setTouched(true)
      if (Object.keys(validateFields(fields, t)).length === 0) setStep('rooms')
    }
  }
  const submit = () => {
    if (!partner || !roomsOk) return
    create.mutate({ ...cleanFields(fields), partnerId: partner.user.id, roomTypes: rooms.map(cleanRoomType), publish })
  }

  return (
    <AdminModal
      open={open}
      onClose={onClose}
      title={t('establishments.create.title')}
      description={partner ? t('establishments.create.forPartner', { name: partnerName(partner.user) }) : t('establishments.create.subtitle')}
      size="lg"
      footer={
        <>
          {step !== 'partner' && (
            <Button variant="ghost" onClick={() => setStep(STEPS[STEPS.indexOf(step) - 1])}>
              {t('common:actions.previous')}
            </Button>
          )}
          <Button variant="outline" onClick={onClose}>
            {t('common:actions.cancel')}
          </Button>
          {step !== 'rooms' ? (
            <Button onClick={next} disabled={step === 'partner' && !partner}>
              {t('common:actions.next')}
            </Button>
          ) : (
            <Button icon={faCheck} onClick={submit} disabled={!roomsOk} loading={create.isPending}>
              {t(publish ? 'establishments.create.confirmPublish' : 'establishments.create.confirmDraft')}
            </Button>
          )}
        </>
      }
    >
      <ol className="mb-5 flex flex-wrap gap-2 text-xs font-semibold">
        {STEPS.map((s, i) => (
          <li key={s} className={cn('flex items-center gap-1.5 rounded-full px-3 py-1 ring-1 ring-inset', s === step ? 'bg-navy-700 text-white ring-navy-700' : 'bg-white text-navy-500 ring-navy-100')}>
            <span>{i + 1}.</span> {t(`establishments.create.steps.${s}`)}
          </li>
        ))}
      </ol>

      {step === 'partner' && <PartnerPicker value={partner} onChange={setPartner} />}
      {step === 'fields' && <EstablishmentFieldsForm value={fields} onChange={setFields} errors={errors} />}
      {step === 'rooms' && (
        <div className="space-y-5">
          <p className="text-sm text-navy-500">{t('establishments.create.roomsHint')}</p>
          <ul className="space-y-3">
            {rooms.map((room, i) => (
              <li key={i} className="flex items-start gap-2 rounded-2xl bg-surface p-3">
                <div className="flex-1">
                  <RoomTypeFields compact value={room} onChange={(r) => setRooms(rooms.map((x, j) => (j === i ? r : x)))} />
                </div>
                <IconButton icon={faTrash} label={t('common:actions.delete')} disabled={rooms.length === 1} onClick={() => setRooms(rooms.filter((_, j) => j !== i))} className="mt-6" />
              </li>
            ))}
          </ul>
          <Button variant="outline" size="sm" icon={faPlus} onClick={() => setRooms([...rooms, { ...EMPTY_ROOM }])}>
            {t('establishments.rooms.add')}
          </Button>
          <div className="rounded-2xl bg-white p-4 ring-1 ring-navy-100">
            <Toggle checked={publish} onChange={setPublish} label={t('establishments.create.publish')} description={t(publish ? 'establishments.create.publishOn' : 'establishments.create.publishOff')} />
          </div>
          {!roomsOk && <Alert tone="warning">{t('establishments.rooms.invalid')}</Alert>}
        </div>
      )}
    </AdminModal>
  )
}

/** Recherche d'un partenaire hébergeur actif (nom, société, e-mail) */
function PartnerPicker({ value, onChange }: { value: PartnerSummary | null; onChange: (p: PartnerSummary) => void }) {
  const { t } = useTranslation('admin')
  const [q, setQ] = useState('')
  const debounced = useDebouncedValue(q.trim(), 300)
  const query = useQuery({
    queryKey: [ADMIN_QK, 'partners', 'picker', debounced],
    queryFn: () => fetchPartnersPage({ q: debounced || undefined, activity: 'host', status: 'active', pageSize: 8 }),
    placeholderData: keepPreviousData,
  })
  const items = (query.data?.items ?? []).filter((p) => !p.user.partner || p.user.partner.activities.includes('host'))

  return (
    <div className="space-y-3">
      <SearchInput value={q} onChange={setQ} placeholder={t('establishments.create.searchPartner')} />
      {query.isPending ? (
        <div className="flex justify-center py-6">
          <Spinner />
        </div>
      ) : items.length === 0 ? (
        <p className="py-6 text-center text-sm text-navy-400">{t('establishments.create.noPartner')}</p>
      ) : (
        <ul role="listbox" aria-label={t('common.partner')} className="divide-y divide-navy-50 overflow-hidden rounded-2xl ring-1 ring-navy-100">
          {items.map((p) => {
            const selected = value?.user.id === p.user.id
            return (
              <li key={p.user.id}>
                <button
                  type="button"
                  role="option"
                  aria-selected={selected}
                  onClick={() => onChange(p)}
                  className={cn('flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-navy-50', selected && 'bg-turquoise-50')}
                >
                  <span className="min-w-0">
                    <span className="block truncate font-semibold text-navy-700">{partnerName(p.user)}</span>
                    <span className="block truncate text-xs text-navy-400">
                      {p.user.email}
                      {p.penaltiesDue > 0 && ` · ${t('partners.stats.penaltiesDue')} ${formatAmount(p.penaltiesDue)}`}
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-2">
                    <StatusBadge family="account" status={p.user.status} />
                    {selected && <FontAwesomeIcon icon={faCheck} className="text-turquoise-600" />}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
