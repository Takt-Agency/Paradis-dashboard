import { useTranslation } from 'react-i18next'
import type { Language } from '@/domain/types'
import { cn } from '@/lib/cn'
import type { Localized } from '../../types'

const LANGS: Language[] = ['fr', 'en']

/** Langue d'affichage des données bilingues (suit la langue de l'interface) */
export function useDataLang(): Language {
  const { i18n } = useTranslation()
  return i18n.resolvedLanguage === 'en' ? 'en' : 'fr'
}

/** Texte bilingue dans la langue courante, avec repli sur l'autre langue */
export const pick = (value: Localized, lang: Language) => value[lang] || value[lang === 'fr' ? 'en' : 'fr']

// Sélecteur FR / EN des éditeurs de contenus ; signale une langue non renseignée
export function LangSwitch({ value, onChange, missing, className }: { value: Language; onChange: (lang: Language) => void; missing?: Language[]; className?: string }) {
  const { t } = useTranslation('admin')
  return (
    <div role="radiogroup" aria-label={t('common.editLanguage')} className={cn('inline-flex rounded-xl bg-navy-50 p-1', className)}>
      {LANGS.map((lang) => (
        <button
          key={lang}
          type="button"
          role="radio"
          aria-checked={value === lang}
          onClick={() => onChange(lang)}
          className={cn(
            'flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold transition-colors',
            value === lang ? 'bg-white text-navy-700 shadow-sm' : 'text-navy-400 hover:text-navy-700',
          )}
        >
          {lang.toUpperCase()}
          {missing?.includes(lang) && <span className="size-1.5 rounded-full bg-amber-500" title={t('common.missingTranslation')} />}
        </button>
      ))}
    </div>
  )
}

/** Langues dont le texte est vide */
export const missingLangs = (...values: Localized[]) => LANGS.filter((l) => values.some((v) => !v[l].trim()))

/** Aperçu d'un texte en paragraphes (lignes vides = nouveau paragraphe) */
export function Paragraphs({ text, className }: { text: string; className?: string }) {
  return (
    <div className={cn('space-y-3 text-[0.9375rem] leading-relaxed text-navy-600', className)}>
      {text
        .split(/\n{2,}/)
        .filter((p) => p.trim())
        .map((p, i) => (
          <p key={i} className="whitespace-pre-line">
            {p}
          </p>
        ))}
    </div>
  )
}
