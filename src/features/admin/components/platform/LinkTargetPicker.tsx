import { faCheck, faXmark } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Field, inputClass } from '@/components/forms/Field'
import { IconButton } from '@/components/ui/Button'
import { Spinner } from '@/components/ui/Spinner'
import type { HighlightLinkType } from '@/domain/types'
import { useDebouncedValue } from '@/hooks/useDebouncedValue'
import { cn } from '@/lib/cn'
import { ADMIN_QK } from '../../hooks'
import { searchLinkTargets, type LinkTarget } from '../../services/referential'

type Props = {
  type: Exclude<HighlightLinkType, 'url'>
  value?: LinkTarget
  onChange: (target: LinkTarget | undefined) => void
  error?: string
}

// Choix d'une fiche existante (établissement, événement, bien) par recherche dans les listes de l'administration
export function LinkTargetPicker({ type, value, onChange, error }: Props) {
  const { t } = useTranslation('admin')
  const [q, setQ] = useState('')
  const debounced = useDebouncedValue(q, 300)
  const results = useQuery({
    queryKey: [ADMIN_QK, 'link-targets', type, debounced],
    queryFn: () => searchLinkTargets(type, debounced),
    enabled: !value,
    placeholderData: keepPreviousData,
  })

  return (
    <Field label={t(`contents.highlights.targets.${type}`)} required error={error} hint={value ? undefined : t('contents.highlights.targetHint')}>
      {(a11y) =>
        value ? (
          <div className="flex items-center gap-3 rounded-xl bg-mist-blue px-4 py-2.5 ring-1 ring-navy-100">
            <FontAwesomeIcon icon={faCheck} className="text-turquoise-600" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-navy-700">{value.label}</p>
              {value.subtitle && <p className="truncate text-xs text-navy-400">{value.subtitle}</p>}
            </div>
            <IconButton icon={faXmark} label={t('contents.highlights.changeTarget')} onClick={() => onChange(undefined)} className="size-8" />
          </div>
        ) : (
          <div>
            <div className="relative">
              <input {...a11y} value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('contents.highlights.searchTarget')} className={cn(inputClass, 'h-11')} autoComplete="off" />
              {results.isFetching && <Spinner className="absolute top-3.5 right-4 size-4" />}
            </div>
            <ul className="mt-2 max-h-56 divide-y divide-navy-50 overflow-y-auto rounded-xl ring-1 ring-navy-100">
              {results.data?.length === 0 && <li className="px-4 py-3 text-sm text-navy-400">{t('common:states.noResults')}</li>}
              {results.data?.map((r) => (
                <li key={r.id}>
                  <button type="button" onClick={() => onChange(r)} className="flex w-full flex-col px-4 py-2.5 text-left transition-colors hover:bg-mist-blue">
                    <span className="truncate text-sm font-semibold text-navy-700">{r.label}</span>
                    {r.subtitle && <span className="truncate text-xs text-navy-400">{r.subtitle}</span>}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )
      }
    </Field>
  )
}
