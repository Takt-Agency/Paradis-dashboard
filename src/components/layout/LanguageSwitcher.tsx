import { useTranslation } from 'react-i18next'
import { LANGUAGES } from '@/i18n'
import { cn } from '@/lib/cn'

export function LanguageSwitcher({ className }: { className?: string }) {
  const { i18n, t } = useTranslation()
  return (
    <div role="group" aria-label={t('app.language')} className={cn('inline-flex rounded-full border border-navy-100 p-0.5 text-xs font-semibold', className)}>
      {LANGUAGES.map((lng) => (
        <button
          key={lng}
          type="button"
          onClick={() => i18n.changeLanguage(lng)}
          aria-pressed={i18n.resolvedLanguage === lng}
          className={cn('rounded-full px-2.5 py-1 uppercase transition-colors', i18n.resolvedLanguage === lng ? 'bg-navy-700 text-white' : 'text-navy-500 hover:text-navy-700')}
        >
          {lng}
        </button>
      ))}
    </div>
  )
}
