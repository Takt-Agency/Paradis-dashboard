import { faCheck, faChevronDown } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useTranslation } from 'react-i18next'
import { Menu, MenuItem } from '@/components/ui/Menu'
import { LANGUAGES } from '@/i18n'

// Drapeaux ronds dessinés en SVG (aucune image externe)
function Flag({ lang }: { lang: string }) {
  return (
    <svg viewBox="0 0 20 20" aria-hidden className="size-5 shrink-0 overflow-hidden rounded-full ring-1 ring-navy-100">
      <clipPath id={`flag-${lang}`}>
        <circle cx="10" cy="10" r="10" />
      </clipPath>
      <g clipPath={`url(#flag-${lang})`}>
        {lang === 'fr' ? (
          <>
            <rect width="7" height="20" fill="#0055a4" />
            <rect x="7" width="6" height="20" fill="#fff" />
            <rect x="13" width="7" height="20" fill="#ef4135" />
          </>
        ) : (
          <>
            <rect width="20" height="20" fill="#012169" />
            <path d="M0 0L20 20M20 0L0 20" stroke="#fff" strokeWidth="4" />
            <path d="M0 0L20 20M20 0L0 20" stroke="#c8102e" strokeWidth="1.6" />
            <path d="M10 0V20M0 10H20" stroke="#fff" strokeWidth="6" />
            <path d="M10 0V20M0 10H20" stroke="#c8102e" strokeWidth="3.2" />
          </>
        )}
      </g>
    </svg>
  )
}

// Sélecteur de langue de l'en-tête (FR / EN)
export function LanguageMenu() {
  const { t, i18n } = useTranslation()
  const current = i18n.resolvedLanguage ?? 'fr'
  return (
    <Menu
      className="min-w-44"
      trigger={({ toggle, open }) => (
        <button
          type="button"
          onClick={toggle}
          aria-expanded={open}
          aria-label={`${t('app.language')} : ${t(`app.languages.${current}`)}`}
          className="flex h-11 items-center gap-2 rounded-full bg-white px-3 text-sm sm:px-3.5 font-semibold text-navy-700 shadow-card ring-1 ring-navy-100/50 hover:ring-navy-200"
        >
          <Flag lang={current} />
          <span className="hidden uppercase sm:inline">{current}</span>
          <FontAwesomeIcon icon={faChevronDown} className="text-[0.6rem] text-navy-400" />
        </button>
      )}
    >
      {(close) =>
        LANGUAGES.map((lng) => (
          <MenuItem key={lng} onClick={() => (close(), i18n.changeLanguage(lng))}>
            <Flag lang={lng} />
            <span className="flex-1">{t(`app.languages.${lng}`)}</span>
            {lng === current && <FontAwesomeIcon icon={faCheck} className="text-xs text-brand-500" />}
          </MenuItem>
        ))
      }
    </Menu>
  )
}
