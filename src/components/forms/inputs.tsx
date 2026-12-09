import type { ComponentProps, InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from 'react'
import { cn } from '@/lib/cn'
import { Field, inputClass } from './Field'

type Base = { label: string; hint?: ReactNode; error?: string; labelAction?: ReactNode }

// ComponentProps inclut `ref` (React 19) : utile pour insérer du texte au curseur
export function TextField({ label, hint, error, labelAction, className, ...props }: Base & ComponentProps<'input'>) {
  return (
    <Field label={label} hint={hint} error={error} required={props.required} labelAction={labelAction}>
      {(a11y) => <input {...a11y} {...props} className={cn(inputClass, 'h-11', className)} />}
    </Field>
  )
}

export function TextArea({ label, hint, error, className, ...props }: Base & ComponentProps<'textarea'>) {
  return (
    <Field label={label} hint={hint} error={error} required={props.required}>
      {(a11y) => <textarea rows={4} {...a11y} {...props} className={cn(inputClass, 'py-3', className)} />}
    </Field>
  )
}

export function SelectField({
  label,
  hint,
  error,
  options,
  placeholder,
  className,
  ...props
}: Base & SelectHTMLAttributes<HTMLSelectElement> & { options: { value: string; label: string }[]; placeholder?: string }) {
  return (
    <Field label={label} hint={hint} error={error} required={props.required}>
      {(a11y) => (
        <select {...a11y} {...props} className={cn(inputClass, 'select-chevron h-11 pr-10', className)}>
          {placeholder && <option value="">{placeholder}</option>}
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      )}
    </Field>
  )
}

/** Select compact sans libellé visible (filtres de liste) ; `placeholder` = option vide « Tous » */
export function FilterSelect({
  label,
  options,
  placeholder,
  className,
  ...props
}: { label: string; options: { value: string; label: string }[]; placeholder?: string } & SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select aria-label={label} {...props} className={cn(inputClass, 'select-chevron h-11 w-auto rounded-full pr-11 pl-4.5 text-[0.9375rem] font-semibold', className)}>
      {placeholder !== undefined && <option value="">{placeholder}</option>}
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  )
}

export function Checkbox({ label, description, className, ...props }: { label: ReactNode; description?: ReactNode } & Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>) {
  return (
    <label className={cn('flex cursor-pointer items-start gap-3', className)}>
      <input type="checkbox" {...props} className="mt-0.5 size-4.5 shrink-0 cursor-pointer rounded accent-navy-700" />
      <span className="text-sm">
        <span className="font-medium text-navy-700">{label}</span>
        {description && <span className="mt-0.5 block text-navy-400">{description}</span>}
      </span>
    </label>
  )
}
