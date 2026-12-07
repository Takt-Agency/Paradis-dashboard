import { faStar as faStarEmpty } from '@fortawesome/free-regular-svg-icons'
import { faStar } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/cn'

// Note de satisfaction de 1 à 5 (boutons radio accessibles au clavier)
export function StarRating({ value, onChange, disabled, label }: { value: number; onChange?: (v: number) => void; disabled?: boolean; label: string }) {
  const { t } = useTranslation('client')
  const [hover, setHover] = useState(0)
  const shown = hover || value
  return (
    <fieldset disabled={disabled || !onChange}>
      <legend className="sr-only">{label}</legend>
      <div className="flex gap-1" onMouseLeave={() => setHover(0)}>
        {[1, 2, 3, 4, 5].map((n) => (
          <label
            key={n}
            onMouseEnter={() => onChange && setHover(n)}
            className={cn(
              'grid size-11 place-items-center rounded-xl text-2xl transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-turquoise-500',
              onChange && !disabled && 'cursor-pointer hover:bg-amber-50',
              n <= shown ? 'text-amber-400' : 'text-navy-200',
            )}
          >
            <input type="radio" name="satisfaction" value={n} checked={value === n} onChange={() => onChange?.(n)} className="sr-only" />
            <FontAwesomeIcon icon={n <= shown ? faStar : faStarEmpty} />
            <span className="sr-only">{t('claims.rating.star', { count: n })}</span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}
