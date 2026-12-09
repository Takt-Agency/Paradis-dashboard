import { useTranslation } from 'react-i18next'
import { SelectField } from '@/components/forms/inputs'
import { formatAmount, formatNumber } from '@/lib/format'
import type { Amount, AmountType } from '../../services/settings'
import { NumberField } from './fields'

// Règle de montant paramétrable : type + champs pertinents. Les taux sont stockés en points de base et saisis en %.

const TYPES: AmountType[] = ['percentOfStay', 'percentOfTotal', 'fixed', 'serviceFee', 'none']

/** Conversion d'une règle vers un autre type en gardant ce qui a un sens (taux, bornes) */
function convert(a: Amount, type: AmountType): Amount {
  const rate = 'rate' in a ? a.rate : 500
  const bounds = 'min' in a || 'max' in a ? { min: (a as { min?: number }).min, max: (a as { max?: number }).max } : {}
  switch (type) {
    case 'percentOfStay':
    case 'percentOfTotal':
      return { type, rate, ...bounds }
    case 'fixed':
      return { type, amount: 'amount' in a ? a.amount : 0 }
    case 'serviceFee':
      return { type, ...bounds }
    default:
      return { type: 'none' }
  }
}

/** Libellé lisible d'une règle (« 5 % du séjour, min. 1 000 FCFA ») */
export function useAmountLabel() {
  const { t } = useTranslation('admin')
  return (a: Amount): string => {
    const bounds = (b: { min?: number; max?: number }) =>
      [b.min !== undefined ? t('settings.amount.minShort', { amount: formatAmount(b.min) }) : '', b.max !== undefined ? t('settings.amount.maxShort', { amount: formatAmount(b.max) }) : '']
        .filter(Boolean)
        .join(', ')
    switch (a.type) {
      case 'percentOfStay':
      case 'percentOfTotal': {
        const base = t(`settings.amount.labels.${a.type}`, { rate: formatNumber(a.rate / 100) })
        const b = bounds(a)
        return b ? `${base} (${b})` : base
      }
      case 'fixed':
        return t('settings.amount.labels.fixed', { amount: formatAmount(a.amount) })
      case 'serviceFee': {
        const b = bounds(a)
        return b ? `${t('settings.amount.labels.serviceFee')} (${b})` : t('settings.amount.labels.serviceFee')
      }
      default:
        return t('settings.amount.labels.none')
    }
  }
}

type Props = {
  label: string
  hint?: string
  value: Amount
  onChange: (value: Amount) => void
  disabled?: boolean
  /** Types proposés (ex. une pénalité ne peut pas être « frais de service » si le contexte n'en a pas) */
  types?: AmountType[]
  compact?: boolean
}

export function AmountField({ label, hint, value, onChange, disabled, types = TYPES, compact }: Props) {
  const { t } = useTranslation('admin')
  const amountLabel = useAmountLabel()
  const setBound = (key: 'min' | 'max', n: number | undefined) => {
    if (value.type === 'fixed' || value.type === 'none') return
    const next = { ...value }
    if (n === undefined) delete next[key]
    else next[key] = n
    onChange(next)
  }
  const hasBounds = value.type === 'percentOfStay' || value.type === 'percentOfTotal' || value.type === 'serviceFee'

  return (
    <fieldset className="min-w-0 rounded-2xl bg-surface p-4">
      <legend className="sr-only">{label}</legend>
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <p className="text-sm font-semibold text-navy-700">{label}</p>
        <p className="text-xs text-navy-400">{amountLabel(value)}</p>
      </div>
      {hint && <p className="-mt-2 mb-3 text-xs text-navy-400">{hint}</p>}
      <div className={compact ? 'grid gap-3' : 'grid gap-3 sm:grid-cols-2'}>
        <SelectField
          label={t('settings.amount.type')}
          value={value.type}
          disabled={disabled}
          options={types.map((ty) => ({ value: ty, label: t(`settings.amount.types.${ty}`) }))}
          onChange={(e) => onChange(convert(value, e.target.value as AmountType))}
        />
        {(value.type === 'percentOfStay' || value.type === 'percentOfTotal') && (
          <NumberField label={t('settings.amount.rate')} unit="%" value={value.rate} scale={100} min={0} max={10_000} disabled={disabled} onChange={(rate) => onChange({ ...value, rate: Math.round(rate) })} />
        )}
        {value.type === 'fixed' && (
          <NumberField label={t('settings.amount.amount')} unit="FCFA" value={value.amount} integer step={1000} disabled={disabled} onChange={(amount) => onChange({ ...value, amount })} />
        )}
        {hasBounds && (
          <>
            <OptionalAmount label={t('settings.amount.min')} value={value.min} disabled={disabled} onChange={(n) => setBound('min', n)} />
            <OptionalAmount label={t('settings.amount.max')} value={value.max} disabled={disabled} onChange={(n) => setBound('max', n)} />
          </>
        )}
      </div>
    </fieldset>
  )
}

/** Borne facultative : case « aucune » ou montant en FCFA */
function OptionalAmount({ label, value, onChange, disabled }: { label: string; value: number | undefined; onChange: (n: number | undefined) => void; disabled?: boolean }) {
  const { t } = useTranslation('admin')
  return (
    <div className="flex items-end gap-2">
      <div className="min-w-0 flex-1">
        {value === undefined ? (
          <SelectField label={label} value="" disabled={disabled} options={[{ value: '', label: t('settings.amount.noBound') }]} onChange={() => onChange(0)} />
        ) : (
          <NumberField label={label} unit="FCFA" value={value} integer step={1000} disabled={disabled} onChange={onChange} />
        )}
      </div>
      <button
        type="button"
        disabled={disabled}
        onClick={() => onChange(value === undefined ? 0 : undefined)}
        className="h-11 shrink-0 rounded-xl px-3 text-xs font-semibold text-turquoise-600 ring-1 ring-navy-100 ring-inset hover:bg-white disabled:opacity-50"
      >
        {value === undefined ? t('settings.amount.setBound') : t('settings.amount.clearBound')}
      </button>
    </div>
  )
}
