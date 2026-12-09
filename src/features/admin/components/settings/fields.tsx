import { createContext, useContext, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { SelectField, TextField } from '@/components/forms/inputs'
import { Toggle } from '../Toggle'

// Champs du formulaire des paramètres : nombres (avec unité et facteur d'affichage), listes, interrupteurs.
// Chaque champ signale au formulaire s'il contient une saisie invalide (ValidityContext) : l'enregistrement est alors bloqué.

export const ValidityContext = createContext<(id: string, invalid: boolean) => void>(() => {})

function useReportValidity(invalid: boolean) {
  const id = useId()
  const report = useContext(ValidityContext)
  useEffect(() => {
    report(id, invalid)
    return () => report(id, false)
  }, [id, invalid, report])
}

const trimZeros = (n: number) => String(Math.round(n * 1_000_000) / 1_000_000)

type NumberFieldProps = {
  label: string
  hint?: ReactNode
  value: number
  onChange: (value: number) => void
  /** Valeur affichée = valeur / scale (ex. octets affichés en Mo : scale = 1 Mo) */
  scale?: number
  unit?: string
  min?: number
  max?: number
  integer?: boolean
  step?: number | 'any'
  disabled?: boolean
  required?: boolean
}

/** Nombre saisi librement ; la valeur n'est propagée que si elle est valide */
export function NumberField({ label, hint, value, onChange, scale = 1, unit, min = 0, max, integer, step, disabled, required = true }: NumberFieldProps) {
  const { t } = useTranslation('admin')
  const shown = trimZeros(value / scale)
  const [text, setText] = useState(shown)
  const last = useRef(value)
  if (value !== last.current) {
    // Valeur modifiée hors du champ (réinitialisation, valeurs par défaut) : on réaffiche la nouvelle valeur
    last.current = value
    if (text !== shown) setText(shown)
  }

  const error = validate(text)
  useReportValidity(Boolean(error))

  function validate(s: string): string | undefined {
    if (s.trim() === '') return required ? t('settings.errors.invalid') : undefined
    const n = Number(s.replace(',', '.'))
    if (Number.isNaN(n) || n < min) return t('settings.errors.invalid')
    if (max !== undefined && n > max) return t('settings.errors.max', { max })
    if (integer && !Number.isInteger(n * scale)) return t('settings.errors.integer')
    return undefined
  }

  const change = (s: string) => {
    setText(s)
    if (validate(s)) return
    const n = Math.round(Number(s.replace(',', '.')) * scale * 1_000_000) / 1_000_000
    last.current = n
    onChange(n)
  }

  return (
    <TextField
      label={label}
      hint={unit ? (hint ? `${hint} (${unit})` : unit) : hint}
      error={error}
      type="number"
      inputMode="decimal"
      min={min / scale}
      max={max !== undefined ? max / scale : undefined}
      step={step ?? (integer && scale === 1 ? 1 : 'any')}
      value={text}
      disabled={disabled}
      onChange={(e) => change(e.target.value)}
    />
  )
}

/** Liste de textes (types MIME…) saisie séparée par des virgules */
export function ListField({ label, hint, value, onChange, disabled, minItems = 0 }: { label: string; hint?: ReactNode; value: string[]; onChange: (v: string[]) => void; disabled?: boolean; minItems?: number }) {
  const { t } = useTranslation('admin')
  const shown = value.join(', ')
  const [text, setText] = useState(shown)
  const last = useRef(shown)
  if (shown !== last.current) {
    last.current = shown
    if (parse(text).join(', ') !== shown) setText(shown)
  }
  function parse(s: string) {
    return s
      .split(/[,\n;]/)
      .map((x) => x.trim())
      .filter(Boolean)
  }
  const error = parse(text).length < minItems ? t('settings.errors.listMin', { count: minItems }) : undefined
  useReportValidity(Boolean(error))
  return (
    <TextField
      label={label}
      hint={hint}
      error={error}
      value={text}
      disabled={disabled}
      onChange={(e) => {
        setText(e.target.value)
        const list = parse(e.target.value)
        if (list.length >= minItems) {
          last.current = list.join(', ')
          onChange(list)
        }
      }}
    />
  )
}

/** Liste de nombres entiers (ex. jours de rappel : « 3, 7 ») */
export function NumberListField({ label, hint, value, onChange, disabled, max }: { label: string; hint?: ReactNode; value: number[]; onChange: (v: number[]) => void; disabled?: boolean; max?: number }) {
  const { t } = useTranslation('admin')
  const shown = value.join(', ')
  const [text, setText] = useState(shown)
  const last = useRef(shown)
  if (shown !== last.current) {
    last.current = shown
    setText(shown)
  }
  const parts = text
    .split(/[,\s;]+/)
    .map((x) => x.trim())
    .filter(Boolean)
  const nums = parts.map(Number)
  const error = nums.some((n) => !Number.isInteger(n) || n < 1)
    ? t('settings.errors.integerList')
    : max !== undefined && nums.length > max
      ? t('settings.errors.listMax', { count: max })
      : undefined
  useReportValidity(Boolean(error))
  return (
    <TextField
      label={label}
      hint={hint}
      error={error}
      value={text}
      disabled={disabled}
      onChange={(e) => {
        setText(e.target.value)
        const list = e.target.value
          .split(/[,\s;]+/)
          .map((x) => x.trim())
          .filter(Boolean)
          .map(Number)
        if (list.every((n) => Number.isInteger(n) && n >= 1) && (max === undefined || list.length <= max)) {
          const sorted = [...new Set(list)].sort((a, b) => a - b)
          last.current = sorted.join(', ')
          onChange(sorted)
        }
      }}
    />
  )
}

export function BoolField({ label, hint, value, onChange, disabled }: { label: string; hint?: ReactNode; value: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return <Toggle label={label} description={hint} checked={value} onChange={onChange} disabled={disabled} className="rounded-xl bg-surface px-4 py-3" />
}

export function EnumField<T extends string>({
  label,
  hint,
  value,
  onChange,
  options,
  disabled,
}: {
  label: string
  hint?: ReactNode
  value: T
  onChange: (v: T) => void
  options: { value: T; label: string }[]
  disabled?: boolean
}) {
  return <SelectField label={label} hint={hint} value={value} options={options} disabled={disabled} onChange={(e) => onChange(e.target.value as T)} />
}
