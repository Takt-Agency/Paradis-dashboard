import { faPlus, faTrashCan } from '@fortawesome/free-solid-svg-icons'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/Button'
import { sortTiers, type CancellationTier } from '../../services/settings'
import { AmountField } from './AmountField'
import { NumberField } from './fields'

// Paliers d'annulation client : « tant que l'arrivée est à au moins N h, la pénalité est … ». Affichés du plus lointain au plus proche ;
// en dessous du dernier palier, l'annulation est verrouillée.

type Props = { value: CancellationTier[]; onChange: (tiers: CancellationTier[]) => void; disabled?: boolean }

export function TiersField({ value, onChange, disabled }: Props) {
  const { t } = useTranslation('admin')
  const tiers = sortTiers(value)
  const update = (index: number, patch: Partial<CancellationTier>) => onChange(sortTiers(tiers.map((tier, i) => (i === index ? { ...tier, ...patch } : tier))))
  const remove = (index: number) => onChange(tiers.filter((_, i) => i !== index))
  const add = () => {
    const last = tiers.at(-1)?.hoursBefore ?? 72
    onChange(sortTiers([...tiers, { hoursBefore: Math.max(0, last - 24), penalty: { type: 'percentOfStay', rate: 5000 } }]))
  }
  const duplicates = new Set(tiers.map((x) => x.hoursBefore).filter((h, i, arr) => arr.indexOf(h) !== i))

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <p className="text-sm font-semibold text-navy-700">{t('settings.tiers.title')}</p>
          <p className="text-xs text-navy-400">{t('settings.tiers.hint')}</p>
        </div>
        {!disabled && (
          <Button type="button" variant="outline" size="sm" icon={faPlus} onClick={add} disabled={tiers.length >= 10}>
            {t('settings.tiers.add')}
          </Button>
        )}
      </div>
      {tiers.length === 0 && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{t('settings.tiers.empty')}</p>}
      <ol className="space-y-3">
        {tiers.map((tier, i) => (
          <li key={i} className="grid gap-3 rounded-2xl p-3 ring-1 ring-navy-100/70 ring-inset sm:grid-cols-[10rem_1fr_auto]">
            <div>
              <NumberField
                label={t('settings.tiers.hoursBefore')}
                unit={t('settings.units.hours')}
                value={tier.hoursBefore}
                integer
                max={24 * 365}
                disabled={disabled}
                onChange={(hoursBefore) => update(i, { hoursBefore })}
              />
              {duplicates.has(tier.hoursBefore) && <p className="mt-1 text-xs text-red-600">{t('settings.tiers.duplicate')}</p>}
              <p className="mt-2 text-xs text-navy-400">
                {i === 0 ? t('settings.tiers.appliesFirst', { hours: tier.hoursBefore }) : t('settings.tiers.appliesBetween', { from: tiers[i - 1].hoursBefore, to: tier.hoursBefore })}
              </p>
            </div>
            <AmountField label={t('settings.tiers.penalty')} value={tier.penalty} disabled={disabled} compact onChange={(penalty) => update(i, { penalty })} />
            {!disabled && (
              <Button type="button" variant="ghost" size="sm" icon={faTrashCan} onClick={() => remove(i)} aria-label={t('settings.tiers.remove')} className="self-start text-red-600" disabled={tiers.length <= 1}>
                <span className="sm:sr-only">{t('settings.tiers.remove')}</span>
              </Button>
            )}
          </li>
        ))}
      </ol>
      {tiers.length > 0 && <p className="text-xs text-navy-500">{t('settings.tiers.lockedAfter', { hours: tiers.at(-1)!.hoursBefore })}</p>}
    </div>
  )
}
