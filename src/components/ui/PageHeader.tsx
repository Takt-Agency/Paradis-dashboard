import type { IconDefinition } from '@fortawesome/fontawesome-svg-core'
import { faCalendar } from '@fortawesome/free-regular-svg-icons'
import { faChevronRight } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useEffect, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'react-router-dom'
import { useNavSections } from '@/components/layout/NavContext'
import { cn } from '@/lib/cn'

export type Crumb = { label: string; to?: string }

type Props = {
  title: string
  subtitle?: ReactNode
  breadcrumb?: Crumb[]
  actions?: ReactNode
  /** Grand pictogramme corail à gauche du titre (par défaut : icône de l'entrée de menu) */
  icon?: IconDefinition
  /** Ligne d'information sous le titre, précédée d'un calendrier (ex. période affichée) */
  meta?: ReactNode
  className?: string
}

// En-tête de page en bandeau dégradé : fil d'Ariane, titre, sous-titre, actions. Met aussi à jour le titre de l'onglet.
export function PageHeader({ title, subtitle, breadcrumb, actions, icon, meta, className }: Props) {
  const { t } = useTranslation()
  const { pathname } = useLocation()
  const nav = useNavSections()
  // Page principale (sans fil d'Ariane) : reprend l'icône de son entrée de menu
  const navIcon = breadcrumb?.length ? undefined : nav.flatMap((s) => s.items).find((item) => item.to === pathname.replace(/\/$/, ''))?.icon
  const shownIcon = icon ?? navIcon
  useEffect(() => {
    document.title = `${title} · Paradis Direct`
  }, [title])

  return (
    <header
      className={cn(
        'relative mb-6 overflow-hidden rounded-3xl bg-gradient-to-r from-white/90 via-mist-blue to-brand-50 px-5 py-6 shadow-card ring-1 ring-navy-100/40 sm:mb-8 sm:px-8 sm:py-7',
        className,
      )}
    >
      {/* Halo et traits lumineux décoratifs à droite du bandeau */}
      <div aria-hidden className="pointer-events-none absolute inset-y-0 right-0 w-2/3 bg-[radial-gradient(ellipse_at_100%_50%,rgb(236_97_92/0.22),transparent_65%)]" />
      <svg aria-hidden viewBox="0 0 400 160" preserveAspectRatio="none" className="pointer-events-none absolute inset-y-0 right-0 h-full w-1/2">
        <path d="M120 160 L330 0" className="stroke-white/70" strokeWidth="26" />
        <path d="M200 160 L400 8" className="stroke-white/50" strokeWidth="14" />
        <path d="M270 160 L400 62" className="stroke-brand-200/40" strokeWidth="30" />
      </svg>

      <div className="relative flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          {breadcrumb && breadcrumb.length > 0 && (
            <nav aria-label={t('app.breadcrumb')} className="mb-3">
              <ol className="flex flex-wrap items-center gap-2 text-sm text-navy-400">
                {breadcrumb.map((c, i) => (
                  <li key={`${c.label}-${i}`} className="flex items-center gap-2">
                    {i > 0 && <FontAwesomeIcon icon={faChevronRight} className="text-[0.6rem] text-navy-300" />}
                    {c.to ? (
                      <Link to={c.to} className="font-medium hover:text-navy-700">
                        {c.label}
                      </Link>
                    ) : (
                      <span aria-current="page" className="text-navy-600">
                        {c.label}
                      </span>
                    )}
                  </li>
                ))}
              </ol>
            </nav>
          )}
          <div className="flex items-center gap-4 sm:gap-6">
            {shownIcon && (
              <span aria-hidden className="grid size-14 shrink-0 place-items-center text-[2.1rem] text-brand-500 drop-shadow-[0_6px_10px_rgb(236_97_92/0.35)] sm:size-16 sm:text-[2.6rem]">
                <FontAwesomeIcon icon={shownIcon} />
              </span>
            )}
            <div className="min-w-0">
              <h1 className="font-display text-[1.75rem] leading-tight font-extrabold tracking-[-0.02em] text-navy-700 sm:text-[2.375rem]">{title}</h1>
              {subtitle && <p className="mt-1.5 text-base font-medium text-navy-500">{subtitle}</p>}
            </div>
          </div>
        </div>
        {actions && <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">{actions}</div>}
      </div>
      {meta && (
        <p className="relative mt-4 flex items-center gap-2 text-sm text-navy-500">
          <FontAwesomeIcon icon={faCalendar} className="text-navy-400" />
          {meta}
        </p>
      )}
    </header>
  )
}
