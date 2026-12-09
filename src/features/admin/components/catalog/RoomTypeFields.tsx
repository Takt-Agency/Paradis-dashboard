import type { ChangeEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Checkbox, TextField } from '@/components/forms/inputs'
import type { RoomTypeInput } from '@/domain/types'

export const EMPTY_ROOM: RoomTypeInput = { name: '', capacity: 2, units: 1, basePrice: 0, active: true }

/** Nom renseigné, capacité et unités ≥ 1, prix ≥ 0 (mêmes bornes que l'API) */
export function roomTypeValid(r: RoomTypeInput) {
  return r.name.trim().length > 0 && r.capacity >= 1 && r.capacity <= 50 && r.units >= 1 && r.units <= 500 && r.basePrice >= 0
}

export const cleanRoomType = (r: RoomTypeInput): RoomTypeInput => ({ ...r, name: r.name.trim(), capacity: Math.round(r.capacity), units: Math.round(r.units), basePrice: Math.round(r.basePrice) })

// Champs d'un type de chambre (nom, capacité, unités, prix de base, actif)
export function RoomTypeFields({ value, onChange, compact }: { value: RoomTypeInput; onChange: (next: RoomTypeInput) => void; compact?: boolean }) {
  const { t } = useTranslation('admin')
  const num = (key: 'capacity' | 'units' | 'basePrice') => (e: ChangeEvent<HTMLInputElement>) => onChange({ ...value, [key]: Number(e.target.value) })

  return (
    <div className={compact ? 'grid gap-3 sm:grid-cols-[1fr_6rem_6rem_8rem]' : 'grid gap-4 sm:grid-cols-2'}>
      <div className={compact ? '' : 'sm:col-span-2'}>
        <TextField label={t('establishments.rooms.name')} required value={value.name} onChange={(e) => onChange({ ...value, name: e.target.value })} maxLength={80} placeholder={t('establishments.rooms.namePlaceholder')} />
      </div>
      <TextField label={t('establishments.rooms.capacity')} type="number" min={1} max={50} required value={value.capacity} onChange={num('capacity')} />
      <TextField label={t('establishments.rooms.units')} type="number" min={1} max={500} required value={value.units} onChange={num('units')} hint={compact ? undefined : t('establishments.rooms.unitsHint')} />
      <TextField label={t('establishments.rooms.basePrice')} type="number" min={0} step={500} required value={value.basePrice} onChange={num('basePrice')} />
      {!compact && <Checkbox className="sm:col-span-2" label={t('establishments.rooms.active')} description={t('establishments.rooms.activeHint')} checked={value.active} onChange={(e) => onChange({ ...value, active: e.target.checked })} />}
    </div>
  )
}
