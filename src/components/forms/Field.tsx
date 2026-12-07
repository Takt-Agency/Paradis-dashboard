import { faCircleExclamation } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useId, type ReactNode } from 'react'

export const inputClass =
  'w-full rounded-xl bg-white px-4 text-[0.9375rem] text-navy-700 ring-1 ring-inset ring-navy-100 outline-none transition-shadow placeholder:text-navy-300 focus:ring-2 focus:ring-turquoise-500 disabled:bg-surface disabled:text-navy-400 aria-[invalid=true]:ring-red-400'

// Habillage commun d'un champ : libellé, aide, erreur reliée (aria-describedby)
export function Field({
  label,
  hint,
  error,
  required,
  children,
  labelAction,
}: {
  label: string
  hint?: ReactNode
  error?: string
  required?: boolean
  labelAction?: ReactNode
  children: (props: { id: string; 'aria-invalid': boolean; 'aria-describedby'?: string }) => ReactNode
}) {
  const id = useId()
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between gap-3">
        <label htmlFor={id} className="text-sm font-semibold text-navy-700">
          {label}
          {required && <span className="ml-0.5 text-brand-500">*</span>}
        </label>
        {labelAction}
      </div>
      {children({ id, 'aria-invalid': Boolean(error), 'aria-describedby': describedBy })}
      {error ? (
        <p id={`${id}-error`} className="mt-1.5 flex items-center gap-1.5 text-sm text-red-600">
          <FontAwesomeIcon icon={faCircleExclamation} className="text-xs" />
          {error}
        </p>
      ) : (
        hint && (
          <p id={`${id}-hint`} className="mt-1.5 text-xs text-navy-400">
            {hint}
          </p>
        )
      )}
    </div>
  )
}
