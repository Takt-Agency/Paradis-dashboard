import { faPlus, faXmark } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Checkbox, TextField } from '@/components/forms/inputs'
import { Button } from '@/components/ui/Button'
import { formatDate } from '@/lib/format'
import type { Settings } from '../../services/settings'

// Horaires du support : jours ouvrés (ISO 1 = lundi … 7 = dimanche), heures d'ouverture, jours fériés (base des délais en heures ouvrées)

type Support = Settings['support']
const DAYS = [1, 2, 3, 4, 5, 6, 7] as const

export function SupportHoursField({ value, onChange, disabled }: { value: Support; onChange: (v: Support) => void; disabled?: boolean }) {
  const { t } = useTranslation('admin')
  const [holiday, setHoliday] = useState('')
  const set = <K extends keyof Support>(key: K, v: Support[K]) => onChange({ ...value, [key]: v })
  const toggleDay = (d: number, on: boolean) => set('days', DAYS.filter((x) => (x === d ? on : value.days.includes(x))))
  const addHoliday = () => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(holiday) || value.holidays.includes(holiday)) return
    set('holidays', [...value.holidays, holiday].sort())
    setHoliday('')
  }
  const timeError = value.open >= value.close ? t('settings.support.closeAfterOpen') : undefined

  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-3">
        <TextField label={t('settings.support.timezone')} value={value.timezone} disabled={disabled} onChange={(e) => set('timezone', e.target.value)} hint={t('settings.support.timezoneHint')} />
        <TextField label={t('settings.support.open')} type="time" value={value.open} disabled={disabled} onChange={(e) => set('open', e.target.value)} />
        <TextField label={t('settings.support.close')} type="time" value={value.close} disabled={disabled} onChange={(e) => set('close', e.target.value)} error={timeError} />
      </div>

      <div>
        <p className="mb-2 text-sm font-semibold text-navy-700">{t('settings.support.days')}</p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {DAYS.map((d) => (
            <Checkbox key={d} label={t(`settings.weekdays.${d}`)} checked={value.days.includes(d)} disabled={disabled} onChange={(e) => toggleDay(d, e.target.checked)} className="rounded-xl bg-surface px-3 py-2" />
          ))}
        </div>
        {value.days.length === 0 && <p className="mt-1.5 text-xs text-red-600">{t('settings.support.daysMin')}</p>}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label={t('settings.support.email')} type="email" value={value.email ?? ''} disabled={disabled} onChange={(e) => set('email', e.target.value || undefined)} />
        <TextField label={t('settings.support.phone')} type="tel" value={value.phone ?? ''} disabled={disabled} onChange={(e) => set('phone', e.target.value || undefined)} />
      </div>

      <div>
        <p className="mb-2 text-sm font-semibold text-navy-700">{t('settings.support.holidays')}</p>
        {value.holidays.length === 0 ? (
          <p className="text-sm text-navy-400">{t('settings.support.noHolidays')}</p>
        ) : (
          <ul className="flex flex-wrap gap-2">
            {value.holidays.map((h) => (
              <li key={h} className="inline-flex items-center gap-1.5 rounded-full bg-surface py-1 pr-1 pl-3 text-sm text-navy-700 ring-1 ring-navy-100 ring-inset">
                {formatDate(h)}
                {!disabled && (
                  <button type="button" aria-label={t('settings.support.removeHoliday', { date: formatDate(h) })} onClick={() => set('holidays', value.holidays.filter((x) => x !== h))} className="grid size-6 place-items-center rounded-full text-navy-400 hover:bg-white hover:text-red-600">
                    <FontAwesomeIcon icon={faXmark} className="text-xs" />
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
        {!disabled && (
          <div className="mt-3 flex flex-wrap items-end gap-2">
            <div className="w-48">
              <TextField label={t('settings.support.addHoliday')} type="date" value={holiday} onChange={(e) => setHoliday(e.target.value)} />
            </div>
            <Button type="button" variant="outline" icon={faPlus} onClick={addHoliday} disabled={!holiday || value.holidays.length >= 60}>
              {t('common:actions.add')}
            </Button>
          </div>
        )}
      </div>
    </div>
  )
}
