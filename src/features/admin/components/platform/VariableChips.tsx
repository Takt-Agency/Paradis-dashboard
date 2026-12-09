import { useRef } from 'react'
import { useTranslation } from 'react-i18next'
import type { Language, LocalizedText } from '@/domain/types'
import { cn } from '@/lib/cn'

type Editable = HTMLInputElement | HTMLTextAreaElement

/**
 * Insertion d'un jeton `{{variable}}` à la position du curseur du dernier champ utilisé.
 * `bind(name)` s'étale sur l'input / textarea ; `insert` renvoie la nouvelle valeur via `apply`.
 */
export function useInsertAtCursor<N extends string>(initial: N) {
  const refs = useRef<Partial<Record<N, Editable | null>>>({})
  const last = useRef<N>(initial)
  const bind = (name: N) => ({
    ref: (el: Editable | null) => {
      refs.current[name] = el
    },
    onFocus: () => {
      last.current = name
    },
  })
  const insert = (token: string, values: Partial<Record<N, string>>, apply: (name: N, next: string) => void) => {
    const name = last.current
    const el = refs.current[name]
    const current = values[name] ?? ''
    const start = el?.selectionStart ?? current.length
    const end = el?.selectionEnd ?? current.length
    apply(name, current.slice(0, start) + token + current.slice(end))
    requestAnimationFrame(() => {
      el?.focus()
      el?.setSelectionRange(start + token.length, start + token.length)
    })
  }
  return { bind, insert }
}

export type Variable = { name: string; description?: LocalizedText }

/** Liste des variables disponibles, chaque pastille insère `{{nom}}` au curseur */
export function VariableChips({
  variables,
  onInsert,
  disabled,
  lang,
  title,
  hint,
  className,
}: {
  variables: (Variable | string)[]
  onInsert: (name: string) => void
  disabled?: boolean
  lang?: Language
  title?: string
  hint?: string
  className?: string
}) {
  const { t } = useTranslation('admin')
  return (
    <div className={className}>
      <p className="text-sm font-semibold text-navy-700">{title ?? t('emails.editor.variables')}</p>
      <p className="mt-0.5 text-xs text-navy-400">{hint ?? t('emails.editor.variablesHint')}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {variables.map((v) => {
          const variable = typeof v === 'string' ? { name: v } : v
          const description = variable.description?.[lang ?? 'fr']
          return (
            <button
              key={variable.name}
              type="button"
              disabled={disabled}
              title={description}
              onClick={() => onInsert(variable.name)}
              className={cn(
                'rounded-lg bg-turquoise-50 px-2.5 py-1 font-mono text-xs font-semibold text-turquoise-600 transition-colors hover:bg-turquoise-100 disabled:opacity-50',
              )}
            >
              {`{{${variable.name}}}`}
            </button>
          )
        })}
      </div>
    </div>
  )
}
